"""Outbound AI clients. Endpoints, credentials and model names are server-owned."""
import asyncio
from dataclasses import dataclass, field
import ipaddress
import json
import ssl
import time
from urllib.parse import urlsplit
from uuid import uuid4

import httpx

OAUTH = 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth'
DIRECTIVE = (
    'Ты сочиняешь добрые истории для детей 4–8 лет. Пиши только по-русски, '
    'простыми короткими фразами. Никаких ссылок, личных данных, рекламы, '
    'страшных или опасных действий. Только простой текст, до 500 знаков.'
)


class ProviderError(Exception):
    pass


@dataclass(frozen=True)
class Provider:
    label: str
    endpoint: str
    model: str
    key: str = field(repr=False)
    mode: str = 'chat'
    scope: str = ''


def configured(env):
    providers = {}
    if env.get('OPENAI_API_KEY') and env.get('OPENAI_MODEL'):
        providers['openai'] = Provider('OpenAI', 'https://api.openai.com/v1/responses',
                                       env['OPENAI_MODEL'], env['OPENAI_API_KEY'], 'responses')
    if env.get('YANDEX_API_KEY') and env.get('YANDEX_FOLDER_ID'):
        model = env.get('YANDEX_MODEL', 'yandexgpt/latest')
        providers['yandex'] = Provider('YandexGPT', 'https://ai.api.cloud.yandex.net/v1/chat/completions',
                                       f"gpt://{env['YANDEX_FOLDER_ID']}/{model}", env['YANDEX_API_KEY'], 'yandex')
    if env.get('GIGACHAT_AUTH_KEY'):
        scope = env.get('GIGACHAT_SCOPE', 'GIGACHAT_API_PERS')
        if scope not in {'GIGACHAT_API_PERS', 'GIGACHAT_API_CORP', 'GIGACHAT_API_B2B'}:
            raise ValueError('Invalid GIGACHAT_SCOPE')
        providers['gigachat'] = Provider('GigaChat', 'https://api.giga.chat/v1/chat/completions',
                                         env.get('GIGACHAT_MODEL', 'GigaChat'), env['GIGACHAT_AUTH_KEY'],
                                         'gigachat', scope)
    if env.get('CLOUDRU_API_KEY') and env.get('CLOUDRU_MODEL'):
        providers['cloudru'] = Provider('Cloud.ru', 'https://foundation-models.api.cloud.ru/v1/chat/completions',
                                        env['CLOUDRU_MODEL'], env['CLOUDRU_API_KEY'])
    if env.get('COMPAT_BASE_URL') and env.get('COMPAT_MODEL'):
        base = env['COMPAT_BASE_URL'].rstrip('/')
        parsed = urlsplit(base)
        try:
            local = ipaddress.ip_address(parsed.hostname or '').is_loopback
        except ValueError:
            local = parsed.hostname == 'localhost'
        if (not parsed.hostname or parsed.query or parsed.fragment or parsed.username is not None
                or parsed.scheme != 'https' and not (parsed.scheme == 'http' and local)):
            raise ValueError('COMPAT_BASE_URL must use HTTPS or loopback HTTP')
        providers['compatible'] = Provider(env.get('COMPAT_LABEL', 'Совместимая модель')[:48],
                                           base+'/chat/completions', env['COMPAT_MODEL'],
                                           env.get('COMPAT_API_KEY', ''))
    return providers


async def post(client, url, headers, **options):
    async with client.stream('POST', url, headers=headers, follow_redirects=False, **options) as response:
        response.raise_for_status()
        body = bytearray()
        async for part in response.aiter_bytes():
            if len(body)+len(part) > 131072:
                raise ProviderError()
            body.extend(part)
        obj = json.loads(body)
        if not isinstance(obj, dict):
            raise ProviderError()
        return obj


class Connector:
    def __init__(self, env, transport=None):
        self.providers = configured(env)
        self.token, self.expires = '', 0
        self.lock = asyncio.Lock()
        self.client = httpx.AsyncClient(timeout=12, trust_env=False, transport=transport)
        self.giga = self.client
        if 'gigachat' in self.providers and env.get('GIGACHAT_CA_FILE'):
            trust = ssl.create_default_context()
            trust.load_verify_locations(cafile=env['GIGACHAT_CA_FILE'])
            self.giga = httpx.AsyncClient(verify=trust, timeout=12, trust_env=False, transport=transport)

    async def close(self):
        if self.giga is not self.client:
            await self.giga.aclose()
        await self.client.aclose()

    async def oauth(self, provider, invalid=None):
        async with self.lock:
            if self.token and self.token != invalid and self.expires > time.time()+60:
                return self.token
            self.token = ''
            data = await post(self.giga, OAUTH, {
                'Authorization':'Basic '+provider.key, 'RqUID':str(uuid4()), 'Accept':'application/json'
            }, data={'scope':provider.scope})
            token = data['access_token']
            ends = float(data['expires_at'])
            ends = ends/1000 if ends > 10**11 else ends
            if not isinstance(token, str) or not token or not time.time() < ends < time.time()+86400:
                raise ProviderError()
            self.token, self.expires = token, ends
            return token

    async def generate(self, name, prompt):
        provider = self.providers[name]
        try:
            async with asyncio.timeout(19):
                text = await self.complete(provider, prompt)
                if (not isinstance(text, str) or not text.strip() or len(text) > 900
                        or any(ord(c) < 32 and c not in '\n\r\t' for c in text)):
                    raise ProviderError()
                return text.strip()
        except (ValueError, KeyError, TypeError, IndexError, AttributeError, OverflowError,
                RecursionError, TimeoutError, StopIteration, httpx.HTTPError):
            raise ProviderError() from None

    async def complete(self, p, prompt):
        if p.mode == 'responses':
            data = await post(self.client, p.endpoint, {'Authorization':'Bearer '+p.key},
                              json={'model':p.model, 'instructions':DIRECTIVE, 'input':prompt,
                                    'store':False, 'max_output_tokens':512})
            if data.get('status') not in (None, 'completed'):
                raise ProviderError()
            return '\n'.join(part['text'] for item in data['output'] if item.get('type')=='message'
                             for part in item['content'] if part.get('type')=='output_text')
        body = {'model':p.model, 'stream':False, 'max_tokens':512, 'messages':[
            {'role':'system', 'content':DIRECTIVE}, {'role':'user', 'content':prompt}]}
        if p.mode == 'gigachat':
            token = await self.oauth(p)
            try:
                data = await post(self.giga, p.endpoint, {'Authorization':'Bearer '+token}, json=body)
            except httpx.HTTPStatusError as failure:
                if failure.response.status_code != 401:
                    raise
                token = await self.oauth(p, invalid=token)
                data = await post(self.giga, p.endpoint, {'Authorization':'Bearer '+token}, json=body)
        else:
            prefix = 'Api-Key ' if p.mode == 'yandex' else 'Bearer '
            headers = {'Authorization':prefix+p.key} if p.key else {}
            data = await post(self.client, p.endpoint, headers, json=body)
        choice = data['choices'][0]
        if choice.get('finish_reason') not in (None, 'stop'):
            raise ProviderError()
        return choice['message']['content']
