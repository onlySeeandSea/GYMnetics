from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration. Values come from environment variables or a local .env file."""

    model_config = SettingsConfigDict(env_file=".env", env_prefix="GYMNETICS_", extra="ignore")

    app_name: str = "GYMnetics API"
    version: str = "0.13.1"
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
    # Trust X-Forwarded-For for rate limiting. Enable only behind your own reverse proxy.
    trust_proxy_headers: bool = False
    # Sign-in and registration rate limits. Only turn off for automated local testing.
    rate_limits_enabled: bool = True
    # Largest sync push accepted in one request.
    sync_max_records: int = 5000
    # External food databases (both free). USDA FoodData Central needs a free key from https://api.data.gov/signup/.
    external_foods_enabled: bool = True
    usda_api_key: str | None = None
    usda_base_url: str = "https://api.nal.usda.gov/fdc/v1"
    off_base_url: str = "https://world.openfoodfacts.org"
    # Open Food Facts asks clients to identify themselves. Add a contact URL for your deployment if you have one.
    off_user_agent: str = "GYMnetics/0.3 (self-hosted nutrition tracker)"
    external_timeout_seconds: float = 8.0
    # Cached database foods older than this are fetched again on barcode lookup.
    external_cache_days: int = 30

    # AI features (assistant and food photos). Off until a key is set; never uses other credentials on the machine.
    # ai_provider: auto (Gemini if its key is set, else Claude) | gemini | claude | none
    ai_provider: str = "auto"
    assistant_enabled: bool = True
    # Google Gemini: free tier available from https://aistudio.google.com/apikey (Google may use free-tier data).
    gemini_api_key: str | None = None
    # Flash Lite: the free tier's daily request limit is per model and per project (shared by all users), and
    # gemini-3.5-flash allows only 20 a day. Lite passed the same safety and grounding evals (evals/README.md).
    gemini_model: str = "gemini-3.5-flash-lite"
    # Claude: paid per use.
    anthropic_api_key: str | None = None
    assistant_model: str = "claude-opus-5-5"
    assistant_effort: str = "medium"  # low | medium | high: lower is cheaper and faster
    assistant_timeout_seconds: float = 60.0
    # Messages per user per day (UTC), to keep the bill predictable. 0 = no limit.
    assistant_daily_limit: int = 30
    # Food photo recognition uses the same provider and model. Photos per user per day; 0 = no limit.
    scanner_daily_limit: int = 20
    scanner_effort: str = "low"

    @field_validator("database_url")
    @classmethod
    def _use_psycopg3(cls, url: str) -> str:
        """Hosts such as Neon and Render hand out postgres:// or postgresql:// URLs, which SQLAlchemy would open
        with psycopg2 (not installed). Point them at psycopg 3, which requirements.txt installs."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix):]
        return url

    @property
    def dev_header_enabled(self) -> bool:
        return self.allow_dev_user_header and self.environment != "production"

    def validate_for_production(self) -> None:
        if self.environment == "production" and (self.jwt_secret.startswith("dev-only") or len(self.jwt_secret) < 32):
            raise RuntimeError("Set GYMNETICS_JWT_SECRET to a random value of at least 32 characters in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
