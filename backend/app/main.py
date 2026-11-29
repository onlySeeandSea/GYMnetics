from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import get_settings
from app import models  # noqa: F401
from app.core.database import SessionLocal
from app.modules.assistant.router import router as assistant_router
from app.modules.body.router import router as body_router
from app.modules.nutrition.router import router as nutrition_router
from app.modules.nutrition.seed import seed_foods
from app.modules.personalization.router import router as personalization_router
from app.modules.scanner.router import router as scanner_router
from app.modules.sync.router import router as sync_router
from app.modules.users.auth_router import router as auth_router
from app.modules.users.router import router as users_router
from app.modules.workouts.router import router as workouts_router

settings = get_settings()
settings.validate_for_production()


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Schema is managed by Alembic (`alembic upgrade head`). Seeding is idempotent.
    with SessionLocal() as db:
        try:
            seed_foods(db)
        except Exception:  # tables not migrated yet
            db.rollback()
    yield


app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan,
              description="GYMnetics modular-monolith API. Genetics set the starting point. Discipline builds the results.")
# Capacitor's Android WebView serves the app from https://localhost (and capacitor://localhost on iOS).
app.add_middleware(CORSMiddleware, allow_origins=[*settings.cors_origins, "https://localhost", "capacitor://localhost"],
                   allow_methods=["*"], allow_headers=["*"])

api = APIRouter(prefix="/api")


@api.get("/health", tags=["system"])
def health():
    db_status = "ok"
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unavailable"
    return {"status": "ok", "database": db_status, "version": settings.version}


@api.get("/features", tags=["system"], summary="Optional features this server offers (the app hides the rest)")
def features():
    from app.modules.assistant.provider import get_ai

    ai = get_ai()
    return {"assistant": ai is not None and settings.assistant_enabled, "food_photo_recognition": ai is not None,
            "ai_provider": ai.vendor if ai else None}


for r in (auth_router, sync_router, body_router, nutrition_router, workouts_router, personalization_router, scanner_router, users_router, assistant_router):
    api.include_router(r)
app.include_router(api)
