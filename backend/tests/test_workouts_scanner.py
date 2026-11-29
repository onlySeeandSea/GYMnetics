import pytest

from app.modules.workouts.service import effective_load, estimate_1rm, session_volume
from tests.conftest import as_user


def test_volume_and_loads():
    ex = [{"exercise_id": "bench-press", "load_type": "weighted", "sets": [{"reps": 10, "weight_kg": 60}, {"reps": 5, "weight_kg": 40, "warmup": True}]},
          {"exercise_id": "pull-up", "load_type": "assisted", "sets": [{"reps": 5, "weight_kg": 20}]}]
    assert session_volume(ex, 80) == pytest.approx(600 + 60 * 5)
    assert effective_load("pull-up", "weighted_bodyweight", 10, 80) == 90
    assert estimate_1rm(100, 10) == pytest.approx(133.333, rel=1e-3)


def test_workout_api_roundtrip(client):
    body = {"performed_at": "2026-11-29T18:00:00Z", "name": "Push", "mode": "hypertrophy", "duration_min": 60, "bodyweight_kg": 80,
            "exercises": [{"exercise_id": "bench-press", "load_type": "weighted", "sets": [{"reps": 10, "weight_kg": 60}]}]}
    r = client.post("/api/workouts", json=body, headers=as_user("alice"))
    assert r.status_code == 201 and r.json()["volume_kg"] == 600
    assert client.get("/api/workouts", headers=as_user("bob")).json() == []


def test_scanner_does_not_fabricate_results(client):
    r = client.post("/api/scanner/recognize", files={"image": ("meal.jpg", b"\xff\xd8\xff fake", "image/jpeg")})
    assert r.status_code == 200
    j = r.json()
    assert j["model_connected"] is False and j["candidates"] == []


def test_scanner_rejects_non_images(client):
    assert client.post("/api/scanner/recognize", files={"image": ("x.txt", b"hello", "text/plain")}).status_code == 415


def test_health(client):
    assert client.get("/api/health").json()["status"] == "ok"
