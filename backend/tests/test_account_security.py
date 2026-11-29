import jwt

from app.core.config import get_settings
from app.core.ratelimit import RateLimiter
from app.core.security import create_access_token, decode_access_token
from tests.test_auth import bearer, register

PW = "correct-horse-9"


def login(client, email="ana@example.com", pw=PW):
    return client.post("/api/auth/login", json={"email": email, "password": pw})


def test_rate_limiter_window():
    t = [0.0]
    rl = RateLimiter(2, 60, clock=lambda: t[0])
    assert rl.retry_after("k") == 0
    rl.hit("k"); rl.hit("k")
    assert rl.retry_after("k") == 61
    t[0] = 30
    assert 0 < rl.retry_after("k") <= 31
    t[0] = 61
    assert rl.retry_after("k") == 0
    rl.hit("k"); rl.reset("k")
    assert rl.retry_after("k") == 0


def test_login_locks_after_repeated_failures_then_success_resets(client):
    register(client)
    for _ in range(5):
        assert login(client, pw="wrong-password").status_code == 401
    r = login(client)  # right password, but locked
    assert r.status_code == 429 and "Too many attempts" in r.json()["detail"] and int(r.headers["Retry-After"]) > 0
    # Another account from the same address isn't locked by this one's failures.
    register(client, email="ben@example.com")
    assert login(client, email="ben@example.com").status_code == 200


def test_unknown_email_failures_count_too(client):
    for _ in range(5):
        assert login(client, email="ghost@example.com").status_code == 401
    assert login(client, email="ghost@example.com").status_code == 429


def test_success_clears_failure_count(client):
    register(client)
    for _ in range(4):
        login(client, pw="nope-nope")
    assert login(client).status_code == 200
    for _ in range(4):
        assert login(client, pw="nope-nope").status_code == 401  # counter restarted


def test_registration_is_rate_limited_per_address(client):
    codes = [register(client, email=f"u{i}@example.com").status_code for i in range(31)]
    assert codes[:30] == [201] * 30 and codes[30] == 429


def test_limits_can_be_turned_off_for_local_testing(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "rate_limits_enabled", False)
    for _ in range(7):
        assert login(client, email="ghost@example.com").status_code == 401


def test_change_password_signs_out_other_devices(client):
    t1 = register(client).json()["access_token"]
    t2 = login(client).json()["access_token"]
    r = client.post("/api/auth/change-password", json={"current_password": PW, "new_password": "new-horse-staple-1"}, headers=bearer(t1))
    assert r.status_code == 200
    t3 = r.json()["access_token"]
    assert client.get("/api/auth/me", headers=bearer(t3)).status_code == 200
    assert client.get("/api/auth/me", headers=bearer(t1)).status_code == 401
    assert client.get("/api/auth/me", headers=bearer(t2)).status_code == 401
    assert login(client).status_code == 401
    assert login(client, pw="new-horse-staple-1").status_code == 200


def test_change_password_validation(client):
    t = register(client).json()["access_token"]
    r = client.post("/api/auth/change-password", json={"current_password": "wrong", "new_password": "new-horse-staple-1"}, headers=bearer(t))
    assert r.status_code == 400 and "current password" in r.json()["detail"]
    r = client.post("/api/auth/change-password", json={"current_password": PW, "new_password": PW}, headers=bearer(t))
    assert r.status_code == 400
    r = client.post("/api/auth/change-password", json={"current_password": PW, "new_password": "short"}, headers=bearer(t))
    assert r.status_code == 422
    for _ in range(5):
        client.post("/api/auth/change-password", json={"current_password": "wrong", "new_password": "new-horse-staple-1"}, headers=bearer(t))
    r = client.post("/api/auth/change-password", json={"current_password": PW, "new_password": "new-horse-staple-1"}, headers=bearer(t))
    assert r.status_code == 429


def test_sign_out_others(client):
    t1 = register(client).json()["access_token"]
    t2 = login(client).json()["access_token"]
    t3 = client.post("/api/auth/sign-out-others", headers=bearer(t1)).json()["access_token"]
    assert client.get("/api/auth/me", headers=bearer(t3)).status_code == 200
    assert client.get("/api/auth/me", headers=bearer(t1)).status_code == 401
    assert client.get("/api/auth/me", headers=bearer(t2)).status_code == 401
    assert login(client).status_code == 200  # password unchanged


def test_token_version_claims():
    assert decode_access_token(create_access_token("u1", 3)) == ("u1", 3)
    # Tokens issued before versioning (no "ver") are treated as version 0.
    from datetime import datetime, timedelta, timezone
    legacy = jwt.encode({"sub": "u1", "typ": "access", "exp": datetime.now(timezone.utc) + timedelta(minutes=5)}, get_settings().jwt_secret, algorithm="HS256")
    assert decode_access_token(legacy) == ("u1", 0)
