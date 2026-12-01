from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.config import resolve_cors_settings, settings
from app.db import SessionLocal, init_db
from app.routers import auth, moderator, public
from app.seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
    await init_db()
    if settings.seed_demo_data:
        async with SessionLocal() as session:
            await seed_database(session)
    yield


app = FastAPI(
    title="Голос горожанина — Якутск API",
    description="Портал городских инициатив и голосований (Трек №3, Якутск, канон v3)",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(ProxyHeadersMiddleware, trusted_hosts="*")

origins, allow_credentials = resolve_cors_settings(settings.cors_origins)
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

upload_path = Path(settings.upload_dir)
upload_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_path)), name="uploads")

app.include_router(auth.router)
app.include_router(public.router)
app.include_router(moderator.router)


@app.get("/health")
async def health():
    return {"status": "ok", "service": "golos-yakutsk-backend", "version": "3.0.0"}
