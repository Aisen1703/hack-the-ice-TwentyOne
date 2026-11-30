import sys
from pathlib import Path

import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.auth_adapter import auth_adapter
from app.config import settings
from app.db import get_db, make_engine, run_migrations
from app.main import app
from app.rate_limit import rate_limiter
from app.seed import seed_database


@pytest_asyncio.fixture
async def test_session_factory(tmp_path: Path):
    db_file = tmp_path / "test_golos.db"
    db_url = f"sqlite+aiosqlite:///{db_file.as_posix()}"
    engine = make_engine(db_url)
    # Run real Alembic 0001_initial migration (no Base.metadata.create_all)
    await run_migrations(target_engine=engine, database_url=db_url)

    factory = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)
    async with factory() as session:
        await seed_database(session, force=True)

    old_upload_dir = settings.upload_dir
    settings.upload_dir = str(tmp_path / "uploads")
    rate_limiter.reset()
    auth_adapter.reset()

    yield factory

    settings.upload_dir = old_upload_dir
    rate_limiter.reset()
    auth_adapter.reset()
    await engine.dispose()


@pytest_asyncio.fixture
async def client(test_session_factory):
    async def _override_get_db():
        async with test_session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()
