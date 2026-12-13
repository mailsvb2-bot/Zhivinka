"""Optional, same-origin story service. Offline play never depends on it."""
import hmac
import os
import time
from collections import deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .providers import Connector, ProviderError

ROLES = dict(friend='друг', house='домик', car='машинка', sunny='солнышко', storm='тучка',
             balloon='шарик', food='угощение', fish='рыбка', star='звезда', heart='сердечко',
             tree='дерево', butterfly='бабочка', plane='самолёт', flower='цветок',
             cat='котёнок', rabbit='зайчик', bear='мишка')
WORLDS = dict(plain='поляна', space='космос', sea='океан', snow='зима', garden='джунгли',
              castle='замок', moon='ночь', sunny='солнечный день', storm='дождик')
TASKS = dict(story='Сочини сказку из трёх предложений и задай вопрос о продолжении.',
             idea='Предложи один простой предмет для рисунка и игру с ним в двух предложениях.')


class Scene(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    provider: str = Field(pattern=r'^[a-z]{1,24}$')
    role: str
    world: str
    task: Literal['story', 'idea']

    def prompt(self):
        return f'{TASKS[self.task]} Герой или предмет — {ROLES[self.role]}. Место — {WORLDS[self.world]}.'


async def read_scene(request):
    if request.headers.get('content-type', '').split(';')[0].strip().lower() != 'application/json':
        raise HTTPException(415)
    body = bytearray()
    async for chunk in request.stream():
        if len(body)+len(chunk) > 1024:
            raise HTTPException(413)
        body.extend(chunk)
    try:
        scene = Scene.model_validate_json(body)
        return scene.provider, scene.prompt()
    except (ValidationError, KeyError):
        raise HTTPException(422, 'Invalid scene') from None


def create_app(env=None, transport=None):
    if env is None:
        env = os.environ
    secret = env.get('ZHIVINKA_ACCESS_TOKEN', '')
    enabled = 16 <= len(secret) <= 128 and secret.isascii() and secret.isprintable() and secret == secret.strip()
    connector = Connector(env if enabled else {}, transport)
    recent = deque()
    inflight = 0

    @asynccontextmanager
    async def lifespan(_):
        try:
            yield
        finally:
            await connector.close()

    api = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @api.middleware('http')
    async def privacy(request, call_next):
        response = await call_next(request)
        if request.url.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
        response.headers['Referrer-Policy'] = 'no-referrer'
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        return response

    @api.get('/api/ai/providers')
    async def providers():
        return {'providers':[{'id':k, 'label':p.label} for k,p in connector.providers.items()]}

    @api.post('/api/ai/generate')
    async def generate(request: Request):
        nonlocal inflight
        if not connector.providers:
            raise HTTPException(503, 'Disabled')
        if not hmac.compare_digest(request.headers.get('authorization','').encode(), ('Bearer '+secret).encode()):
            raise HTTPException(401, 'Access denied')
        provider, prompt = await read_scene(request)
        if provider not in connector.providers:
            raise HTTPException(422, 'Unknown provider')
        now = time.monotonic()
        while recent and recent[0] <= now-60:
            recent.popleft()
        if len(recent) >= 12 or inflight >= 2:
            raise HTTPException(429, 'Busy')
        recent.append(now)
        inflight += 1
        try:
            return JSONResponse({'text':await connector.generate(provider, prompt)})
        except ProviderError:
            raise HTTPException(502, 'Service unavailable') from None
        finally:
            inflight -= 1

    api.mount('/', StaticFiles(directory=Path(__file__).resolve().parents[1]/'dist', html=True))
    return api


app = create_app()
