from app.core.config import Settings
from app.core.security import create_access_token, hash_password, verify_password


def register(client, email="ana@example.com", pw="correct-horse-9"):
    return client.post("/api/auth/register", json={"email": email, "password": pw, "display_name": "Ana"})


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_password_hashing_roundtrip():
    h = hash_password("s3cret-pass")
    assert h.startswith("scrypt$") and "s3cret-pass" not in h
    assert verify_password("s3cret-pass", h)
    assert not verify_password("wrong", h)
    assert hash_password("same") != hash_password("same")  # salted


def test_register_login_me(client):
    r = register(client)
    assert r.status_code == 201
    token = r.json()["access_token"]
    assert client.get("/api/auth/me", headers=bearer(token)).json()["email"] == "ana@example.com"
    r = client.post("/api/auth/login", json={"email": "ANA@example.com", "password": "correct-horse-9"})
    assert r.status_code == 200 and r.json()["user"]["display_name"] == "Ana"


def test_duplicate_email_and_bad_credentials(client):
    register(client)
    assert register(client).status_code == 409
    assert client.post("/api/auth/login", json={"email": "ana@example.com", "password": "nope-nope"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "whatever1"}).status_code == 401


def test_password_policy_and_email_validation(client):
    assert client.post("/api/auth/register", json={"email": "x@example.com", "password": "short"}).status_code == 422
    assert client.post("/api/auth/register", json={"email": "not-an-email", "password": "long-enough-1"}).status_code == 422


def test_invalid_tokens_rejected(client):
    assert client.get("/api/auth/me", headers=bearer("garbage")).status_code == 401
    forged = create_access_token("someone")  # signed, but user does not exist
    assert client.get("/api/auth/me", headers=bearer(forged)).status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_token_scopes_data_to_its_user(client):
    a = register(client, "a@example.com").json()["access_token"]
    b = register(client, "b@example.com").json()["access_token"]
    client.post("/api/food-logs", json={"food_id": "egg-boiled", "grams": 100, "meal": "breakfast", "log_date": "2026-11-29"}, headers=bearer(a))
    assert len(client.get("/api/food-logs", params={"log_date": "2026-11-29"}, headers=bearer(a)).json()) == 1
    assert client.get("/api/food-logs", params={"log_date": "2026-11-29"}, headers=bearer(b)).json() == []


def test_production_settings_are_locked_down():
    s = Settings(environment="production", allow_dev_user_header=True)
    assert s.dev_header_enabled is False
    try:
        s.validate_for_production()
        raise AssertionError("default secret must be refused in production")
    except RuntimeError:
        pass
    Settings(environment="production", jwt_secret="x" * 40).validate_for_production()


def test_hosted_postgres_urls_use_psycopg3():
    neon = "postgresql://u:p@ep-x.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    assert Settings(database_url=neon).database_url == neon.replace("postgresql://", "postgresql+psycopg://", 1)
    assert Settings(database_url="postgres://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="postgresql+psycopg://u:p@h/db").database_url == "postgresql+psycopg://u:p@h/db"
    assert Settings(database_url="sqlite:///./x.db").database_url == "sqlite:///./x.db"
    from sqlalchemy.engine import make_url
    assert make_url(Settings(database_url=neon).database_url).get_driver_name() == "psycopg"


def test_export_never_contains_password_hash(client):
    t = register(client).json()["access_token"]
    assert "password_hash" not in str(client.get("/api/me/export", headers=bearer(t)).json())
