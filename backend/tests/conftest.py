import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.core.database import Base, get_db
from app.main import app
from app.modules.nutrition.seed import seed_foods


@pytest.fixture(autouse=True)
def _no_real_ai_keys(monkeypatch):
    """Tests never call a real AI service, even when the machine's backend/.env has a key."""
    from app.core.config import get_settings
    s = get_settings()
    for name, value in (("gemini_api_key", None), ("anthropic_api_key", None), ("ai_provider", "auto"), ("assistant_enabled", True)):
        monkeypatch.setattr(s, name, value)


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    from app.core import ratelimit
    from app.modules.assistant.router import daily
    from app.modules.scanner.router import daily as scans
    ratelimit.reset_all(); daily.reset(); scans.reset()
    yield
    ratelimit.reset_all(); daily.reset(); scans.reset()


@pytest.fixture()
def db_session():
    # Set GYMNETICS_TEST_DATABASE_URL to run the suite on PostgreSQL (its tables are dropped and recreated per test).
    url = os.environ.get("GYMNETICS_TEST_DATABASE_URL")
    if url:
        from app.core.config import Settings
        engine = create_engine(Settings(database_url=url).database_url)
        Base.metadata.drop_all(engine)
    else:
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with Session() as s:
        seed_foods(s)
    yield Session
    engine.dispose()


@pytest.fixture()
def client(db_session):
    def override():
        db = db_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def as_user(uid: str) -> dict:
    return {"X-User-Id": uid}
