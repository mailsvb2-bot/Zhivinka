import asyncio
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import threading
import time
import unittest
from uuid import UUID

import httpx

from server.app import ROLES, WORLDS, create_app
from server.providers import configured, OAUTH

TOKEN = 'local-test-access-only'
AUTH = {'Authorization': 'Bearer '+TOKEN}
ENV = dict(ZHIVINKA_ACCESS_TOKEN=TOKEN, OPENAI_MODEL='model-1', OPENAI_API_KEY='open-key',
           GIGACHAT_AUTH_KEY='giga-credential', YANDEX_FOLDER_ID='folder', YANDEX_API_KEY='ya-key',
           CLOUDRU_MODEL='ru-model', CLOUDRU_API_KEY='ru-key',
           COMPAT_BASE_URL='http://127.0.0.1:11434/v1', COMPAT_MODEL='local-model')
PATH = '/api/ai/generate'
SCENE = dict(provider='yandex', task='story', role='fish', world='sea')
TEXT = 'Рыбка нашла в океане волшебную кисточку!'
ANSWER = {'choices':[{'message':{'content':TEXT}, 'finish_reason':'stop'}]}


class TestConnector(unittest.IsolatedAsyncioTestCase):
    async def api(self, env=ENV, mock=True):
        app = create_app(env, httpx.MockTransport(self.outgoing) if mock else None)
        await self.enterAsyncContext(app.router.lifespan_context(app))
        return await self.enterAsyncContext(httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url='http://local'))

    def setUp(self):
        self.requests = []
        self.tokens = 0
        self.fail_once = False
        self.reply = None

    def outgoing(self, request):
        self.requests.append(request)
        if self.reply:
            return self.reply()
        if str(request.url) == OAUTH:
            self.tokens += 1
            self.assertEqual(request.headers['authorization'], 'Basic giga-credential')
            self.assertEqual(UUID(request.headers['RqUID']).version, 4)
            self.assertEqual(request.content, b'scope=GIGACHAT_API_PERS')
            return httpx.Response(200, json=dict(access_token='tok-'+str(self.tokens),
                                                  expires_at=int((time.time()+1700)*1000)))
        if self.fail_once:
            self.fail_once = False
            return httpx.Response(401)
        if request.url.host == 'api.openai.com':
            return httpx.Response(200, json={'output':[{'type':'reasoning'},
                {'type':'message','content':[{'type':'output_text','text':TEXT}]}]})
        return httpx.Response(200, json=ANSWER)

    async def test_unconfigured_has_working_game_no_upstream(self):
        for env in ({}, {**ENV,'ZHIVINKA_ACCESS_TOKEN':'short'}):
            api = await self.api(env)
            self.assertEqual((await api.get('/api/ai/providers')).json(), {'providers':[]})
            self.assertEqual((await api.post(PATH, json=SCENE, headers=AUTH)).status_code, 503)
            self.assertIn('Оживить', (await api.get('/')).text)
            self.assertEqual((await api.get('/server/app.py')).status_code, 404)
        self.assertFalse(self.requests)

    async def test_protocols_and_privacy(self):
        api = await self.api()
        public = await api.get('/api/ai/providers')
        self.assertEqual(public.headers['cache-control'], 'no-store')
        self.assertEqual(len(public.json()['providers']), 5)
        for key in ENV.values():
            self.assertNotIn(key,public.text)
        for name, prefix, model, url in [
            ('openai', 'Bearer open-key', 'model-1', 'https://api.openai.com/v1/responses'),
            ('gigachat', 'Bearer tok-1', 'GigaChat', 'https://api.giga.chat/v1/chat/completions'),
            ('yandex', 'Api-Key ya-key', 'gpt://folder/yandexgpt/latest', 'https://ai.api.cloud.yandex.net/v1/chat/completions'),
            ('cloudru', 'Bearer ru-key', 'ru-model', 'https://foundation-models.api.cloud.ru/v1/chat/completions'),
            ('compatible', None, 'local-model', 'http://127.0.0.1:11434/v1/chat/completions')]:
            result = await api.post(PATH, json={**SCENE,'provider':name}, headers=AUTH)
            self.assertEqual(result.json(), {'text':TEXT})
            self.assertEqual(result.headers['cache-control'],'no-store')
            req = self.requests[-1]
            self.assertEqual(str(req.url), url)
            self.assertEqual(req.headers.get('authorization'),prefix)
            payload = json.loads(req.content)
            self.assertEqual(payload['model'],model)
            self.assertNotIn(TOKEN,req.content.decode())
            if name == 'openai':
                self.assertIs(payload['store'], False)
                prompt = payload['input']
            else:
                prompt = payload['messages'][1]['content']
            self.assertIn('рыбка',prompt)
            self.assertIn('океан',prompt)

    async def test_single_refresh_and_cached_giga_token(self):
        api = await self.api()
        self.fail_once = True
        async def send():
            return await api.post(PATH, headers=AUTH,json={**SCENE,'provider':'gigachat','task':'idea'})
        for response in await asyncio.gather(send(),send()):
            self.assertEqual(response.status_code,200)
        self.assertEqual(self.tokens,2)
        self.assertEqual(self.requests[-1].headers['authorization'],'Bearer tok-2')
        self.assertIn('рисунка',self.requests[-1].content.decode())

    async def test_invalid_input_rejected_locally(self):
        api = await self.api()
        for change in (dict(image='secret'),dict(name='Ира'),dict(audio='recording'),dict(prompt='untrusted'),
                       dict(world='private'),dict(role=None),dict(task='draw'),dict(provider='http://test.host')):
            r = await api.post(PATH,json={**SCENE,**change},headers=AUTH)
            self.assertEqual(r.status_code,422)
            self.assertNotIn('secret',r.text)
        self.assertEqual((await api.post(PATH, json=SCENE)).status_code,401)
        self.assertEqual((await api.post(PATH, content=b'a', headers=AUTH)).status_code,415)
        self.assertEqual((await api.post(PATH, json=dict(name='x'*1200),headers=AUTH)).status_code,413)
        self.assertFalse(self.requests)

    async def test_errors_are_redacted_no_redirect_or_fallback(self):
        api = await self.api()
        def timeout():
            raise httpx.ReadTimeout('private upstream details')
        for reply in (lambda:httpx.Response(401,text='private'),lambda:httpx.Response(307,headers={'Location':'https://other.invalid'}),
                      lambda:httpx.Response(200,text='private'),lambda:httpx.Response(200,json={'choices':[]}),
                      lambda:httpx.Response(200,json={'choices':[{'message':{'content':'a'*901}}]}),
                      lambda:httpx.Response(200,content=b'a'*140000),timeout):
            self.reply = reply
            before = len(self.requests)
            r = await api.post(PATH,headers=AUTH,json=SCENE)
            self.assertEqual(r.status_code,502)
            self.assertNotIn('private',r.text)
            self.assertEqual(before+1,len(self.requests))
            self.assertEqual(self.requests[-1].url.host,'ai.api.cloud.yandex.net')

    async def test_budget_is_bounded(self):
        api = await self.api()
        for _ in range(12):
            self.assertEqual((await api.post(PATH,headers=AUTH,json=SCENE)).status_code,200)
        self.assertEqual((await api.post(PATH,headers=AUTH,json=SCENE)).status_code,429)
        self.assertEqual(len(self.requests),12)

    def test_server_endpoint_configuration(self):
        for value in ('http://public.org','file:///tmp','https://user:pw@example.org',
                      'https://example.org/?api_key=private','http://127.0.0.1.evil.example'):
            with self.assertRaises(ValueError):
                configured({**ENV,'COMPAT_BASE_URL':value})
        with self.assertRaises(ValueError):
            configured({**ENV,'GIGACHAT_SCOPE':'bad'})

    def test_vocabulary_matches_web(self):
        dist = Path(__file__).resolve().parents[2]/'dist'
        model = json.loads((dist/'model.js').read_text().split('export const model=')[1].strip().rstrip(';'))
        self.assertEqual(set(ROLES),set(model['roles']))
        worlds = re.findall(r"^ (\w+):\[", (dist/'worlds.js').read_text(), re.M)
        self.assertEqual(set(WORLDS),set(worlds))

    async def test_compatible_real_loopback(self):
        calls = []
        class Stub(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass
            def do_POST(self):
                calls.append((self.path,json.loads(self.rfile.read(int(self.headers['content-length'])))))
                self.send_response(200)
                self.send_header('Content-type','application/json')
                self.end_headers()
                self.wfile.write(json.dumps(ANSWER).encode())
        with ThreadingHTTPServer(('127.0.0.1',0),Stub) as httpd:
            thread = threading.Thread(target=httpd.serve_forever,args=(.01,),daemon=True)
            thread.start()
            try:
                api = await self.api({**ENV,'COMPAT_BASE_URL':f'http://127.0.0.1:{httpd.server_port}/v1'},mock=False)
                result = await api.post(PATH,headers=AUTH,json={**SCENE,'provider':'compatible'})
                self.assertEqual(result.json(),{'text':TEXT})
                self.assertEqual(calls[0][0],'/v1/chat/completions')
                self.assertEqual(calls[0][1]['model'],'local-model')
            finally:
                httpd.shutdown()
                thread.join()
