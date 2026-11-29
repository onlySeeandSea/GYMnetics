from tests.conftest import as_user

T1, T2, T3 = "2026-11-29T01:00:00Z", "2026-11-29T02:00:00Z", "2026-11-29T03:00:00Z"


def weight(id_, kg, updated=T1, date="2026-11-29"):
    return {"id": id_, "date": date, "kg": kg, "updatedAt": updated}


def sync(client, user, since=None, changes=None, deletes=None):
    r = client.post("/api/sync", json={"since": since, "changes": changes or {}, "deletes": deletes or []}, headers=as_user(user))
    assert r.status_code == 200, r.text
    return r.json()


def test_push_then_pull_on_another_device(client):
    first = sync(client, "u", changes={"weights": [weight("w1", 80.2)], "profile": [{"id": "profile", "age": 30, "sex": "male", "heightCm": 175, "weightKg": 80,
              "targetWeightKg": 75, "activityLevel": "moderate", "goal": "fat_loss", "trainingDaysPerWeek": 4, "experience": "beginner", "name": "", "updatedAt": T1}]})
    assert first["rejected"] == []
    fresh = sync(client, "u")  # new device: full pull
    assert fresh["changes"]["weights"][0]["kg"] == 80.2
    assert fresh["changes"]["profile"][0]["goal"] == "fat_loss"
    # Incremental pull returns nothing new
    again = sync(client, "u", since=fresh["server_time"])
    assert again["changes"] == {} and again["deletes"] == []


def test_users_cannot_touch_each_others_records_even_with_same_id(client):
    sync(client, "alice", changes={"weights": [weight("same-id", 60)]})
    sync(client, "bob", changes={"weights": [weight("same-id", 99, updated=T3)]})
    assert sync(client, "alice")["changes"]["weights"][0]["kg"] == 60
    assert sync(client, "bob")["changes"]["weights"][0]["kg"] == 99


def test_last_write_wins_and_stale_writes_get_server_copy(client):
    sync(client, "u", changes={"weights": [weight("w", 80, updated=T2)]})
    r = sync(client, "u", since="2030-01-01T00:00:00Z", changes={"weights": [weight("w", 70, updated=T1)]})  # older edit
    assert r["changes"]["weights"][0]["kg"] == 80  # conflict: server copy returned
    sync(client, "u", changes={"weights": [weight("w", 81, updated=T3)]})
    assert sync(client, "u")["changes"]["weights"][0]["kg"] == 81


def test_deletes_propagate_as_tombstones(client):
    s1 = sync(client, "u", changes={"waterLogs": [{"id": "h1", "date": "2026-11-29", "at": T1, "ml": 500, "updatedAt": T1}]})
    sync(client, "u", deletes=[{"collection": "waterLogs", "id": "h1", "deletedAt": T2}])
    other = sync(client, "u", since=s1["server_time"])
    assert other["deletes"] == [{"collection": "waterLogs", "id": "h1"}]
    assert "waterLogs" not in sync(client, "u")["changes"]  # full pull omits deleted rows


def test_invalid_and_demo_records_rejected(client):
    r = sync(client, "u", changes={
        "weights": [weight("bad", 9000), {"id": "demo1", "date": "2026-11-29", "kg": 80, "demo": True}],
        "profile": [{"id": "not-profile", "age": 30}],
        "nope": [{"id": "x"}],
    })
    reasons = {(x["collection"], x["id"]) for x in r["rejected"]}
    assert ("weights", "bad") in reasons and ("weights", "demo1") in reasons and ("profile", "not-profile") in reasons and ("nope", None) in reasons


def test_synced_food_logs_feed_server_features(client):
    log = {"id": "f1", "date": "2026-11-29", "at": "2026-11-29T00:30:00Z", "meal": "breakfast", "foodId": "egg-boiled", "foodName": "Egg",
           "servingLabel": "100 g", "grams": 100, "nutrients": {"kcal": 155, "protein": 12.6}, "sourceLabel": "Illustrative", "updatedAt": T1}
    sync(client, "u", changes={"foodLogs": [log]})
    assert client.get("/api/food-logs", params={"log_date": "2026-11-29"}, headers=as_user("u")).json()[0]["id"] == "f1"
    events = client.get("/api/me/export", headers=as_user("u")).json()["data"]["user_behavior_events"]
    assert events and events[0]["type"] == "food_logged"
    # Re-pushing the same record doesn't double-count the behaviour event
    sync(client, "u", changes={"foodLogs": [{**log, "updatedAt": T2}]})
    assert len(client.get("/api/me/export", headers=as_user("u")).json()["data"]["user_behavior_events"]) == 1


def test_api_created_records_reach_devices_in_client_shape(client):
    client.post("/api/food-logs", json={"food_id": "rice-white", "grams": 158, "meal": "lunch", "log_date": "2026-11-29"}, headers=as_user("u"))
    rec = sync(client, "u")["changes"]["foodLogs"][0]
    assert rec["foodId"] == "rice-white" and rec["grams"] == 158 and rec["date"] == "2026-11-29"


def test_workout_sync_computes_volume(client):
    w = {"id": "s1", "date": "2026-11-29T10:00:00Z", "name": "Push", "mode": "hypertrophy", "durationMin": 50, "bodyweightKg": 80,
         "exercises": [{"exerciseId": "bench-press", "loadType": "weighted", "sets": [{"reps": 10, "weightKg": 60, "completed": True}]}], "updatedAt": T1}
    sync(client, "u", changes={"workouts": [w]})
    assert client.get("/api/workouts", headers=as_user("u")).json()[0]["volume_kg"] == 600


def test_personalization_profile_syncs_into_server_preferences(client):
    p = {"id": "personalization", "enabled": True, "favoriteFoods": ["kamote"], "dislikedFoods": ["tilapia"], "allergies": ["fish"],
         "restrictions": [], "budget": "low", "updatedAt": T1}
    sync(client, "u", changes={"settings": [p]})
    prefs = {(x["kind"], x["value"]): x["status"] for x in client.get("/api/personalization/preferences", headers=as_user("u")).json()}
    assert prefs[("allergy", "fish")] == "explicit" and prefs[("favorite_food", "kamote")] == "explicit" and prefs[("budget", "low")] == "explicit"
    # Removing an allergy on the device removes it on the server
    sync(client, "u", changes={"settings": [{**p, "allergies": [], "enabled": False, "updatedAt": T2}]})
    prefs = {(x["kind"], x["value"]) for x in client.get("/api/personalization/preferences", headers=as_user("u")).json()}
    assert ("allergy", "fish") not in prefs
    assert client.get("/api/personalization/settings", headers=as_user("u")).json()["enabled"] is False


def test_delete_account_removes_synced_data(client):
    sync(client, "gone", changes={"weights": [weight("w", 70)]})
    assert client.delete("/api/me", headers=as_user("gone")).status_code == 204
    assert sync(client, "gone")["changes"] == {}


def test_requires_auth(client):
    assert client.post("/api/sync", json={}).status_code == 401


def test_sleep_logs_sync_with_server_computed_duration(client, db_session):
    from app.modules.tracking.models import SleepLog

    night = {"id": "s1", "date": "2026-11-29", "bedtime": "23:30", "wakeTime": "6:45", "quality": 4, "updatedAt": T1}
    res = sync(client, "sleeper", changes={"sleepLogs": [night]})
    assert res["rejected"] == []
    with db_session() as db:
        row = db.get(SleepLog, {"user_id": "sleeper", "id": "s1"})
        assert row.duration_min == 435 and row.bedtime == "23:30" and row.wake_time == "06:45" and row.quality == 4
    assert sync(client, "sleeper")["changes"]["sleepLogs"][0]["wakeTime"] == "6:45"  # client shape round-trips
    bad = [
        {**night, "id": "s2", "wakeTime": "23:45"},  # 15 minutes
        {**night, "id": "s3", "quality": 9},
        {**night, "id": "s4", "bedtime": "25:00"},
        {**night, "id": "s5", "quality": True},
    ]
    res = sync(client, "sleeper", changes={"sleepLogs": bad})
    assert sorted(r["id"] for r in res["rejected"]) == ["s2", "s3", "s4", "s5"]
