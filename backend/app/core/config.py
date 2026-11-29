from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration. Values come from environment variables or a local .env file."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="GYMNETICS_", extra="ignore")

    app_name: str = "GYMnetics API"
    version: str = "0.2.0"
    # SQLite for local prototyping; set GYMNETICS_DATABASE_URL to a PostgreSQL URL in production,
    # e.g. postgresql+psycopg://gymnetics:<password>@localhost:5432/gymnetics
    database_url: str = "sqlite:///./gymnetics.db"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    environment: str = "development"  # development | test | production
    # Dev/test-only identity header for scripts and tests. Always disabled in production.
    allow_dev_user_header: bool = True
    # HS256 signing secret for access tokens. MUST be set (32+ random chars) in production.
    jwt_secret: str = "dev-only-insecure-secret-change-me-0123456789"
    access_token_minutes: int = 60 * 24 * 14
    # Largest sync push accepted in one request.
    sync_max_records: int = 5000

    @property
    def dev_header_enabled(self) -> bool:
        return self.allow_dev_user_header and self.environment != "production"

    def validate_for_production(self) -> None:
        if self.environment == "production" and (self.jwt_secret.startswith("dev-only") or len(self.jwt_secret) < 32):
            raise RuntimeError("Set GYMNETICS_JWT_SECRET to a random value of at least 32 characters in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
