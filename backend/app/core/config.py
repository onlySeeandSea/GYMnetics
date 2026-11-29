from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration. Values come from environment variables or a local .env file."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="GYMNETICS_", extra="ignore")

    app_name: str = "GYMnetics API"
    version: str = "0.1.0"
    # SQLite for local prototyping; set GYMNETICS_DATABASE_URL to a PostgreSQL URL in production,
    # e.g. postgresql+psycopg://gymnetics:<password>@localhost:5432/gymnetics
    database_url: str = "sqlite:///./gymnetics.db"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    # Dev-only identity header until real authentication lands (Milestone 2).
    allow_dev_user_header: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
