"""Prompt 4 acceptance tests for the Adaptive Personalization Engine."""

import pytest

from app.modules.body.service import calculate_targets
from app.modules.personalization import service as svc
from tests.conftest import as_user

REM = {"remaining_kcal": 900, "remaining_protein": 70, "remaining_fiber": 15, "limit": 20}


def log(client, user, food_id, n, meal="lunch"):
    for _ in range(n):
        client.post("/api/food-logs", json={"food_id": food_id, "grams": 100, "meal": meal, "log_date": "2026-11-29"}, headers=as_user(user))


def recs(client, user):
    return client.get("/api/personalization/recommendations/foods", params=REM, headers=as_user(user)).json()


def test_preferences_are_stored_separately_per_user(client):
    client.post("/api/personalization/preferences", json={"kind": "favorite_food", "value": "tofu-firm"}, headers=as_user("alice"))
    client.post("/api/personalization/preferences", json={"kind": "allergy", "value": "fish"}, headers=as_user("alice"))
    log(client, "alice", "monggo", 6)
    client.post("/api/personalization/learn", headers=as_user("alice"))
    assert client.get("/api/personalization/preferences", headers=as_user("bob")).json() == []
    bob = recs(client, "bob")
    assert any(r["food_id"] == "bangus" for r in bob)  # alice's fish allergy doesn't leak to bob
    assert not any("favorite" in " ".join(r["reasons"]) for r in bob)
    alice_pref = client.get("/api/personalization/preferences", headers=as_user("alice")).json()[0]
    assert client.delete(f"/api/personalization/preferences/{alice_pref['id']}", headers=as_user("bob")).status_code == 404


def test_explicit_preferences_override_inferred(client):
    client.post("/api/personalization/preferences", json={"kind": "disliked_food", "value": "tilapia"}, headers=as_user("u"))
    log(client, "u", "tilapia", 8)
    client.post("/api/personalization/learn", headers=as_user("u"))
    prefs = client.get("/api/personalization/preferences", headers=as_user("u")).json()
    kinds = {(p["kind"], p["value"]): p["status"] for p in prefs}
    assert kinds[("disliked_food", "tilapia")] == "explicit"
    assert all(r["food_id"] != "tilapia" for r in recs(client, "u"))


def test_inference_never_downgrades_explicit(db_session):
    from app.modules.users.models import User
    with db_session() as db:
        db.add(User(id="x")); db.commit()  # PostgreSQL enforces the foreign key
        svc.set_preference(db, "x", "favorite_food", "kamote", "explicit")
        p = svc.set_preference(db, "x", "favorite_food", "kamote", "inferred", 0.5)
        assert p.status == "explicit"


def test_allergies_are_never_inferred(db_session):
    with db_session() as db:
        with pytest.raises(ValueError):
            svc.set_preference(db, "x", "allergy", "egg", "inferred")


def test_recommendations_respect_allergies_and_restrictions(client):
    u = as_user("v")
    client.post("/api/personalization/preferences", json={"kind": "allergy", "value": "soy"}, headers=u)
    client.post("/api/personalization/preferences", json={"kind": "restriction", "value": "vegetarian"}, headers=u)
    client.post("/api/personalization/preferences", json={"kind": "favorite_food", "value": "chicken-breast"}, headers=u)
    ids = {r["food_id"] for r in recs(client, "v")}
    assert not ids & {"tofu-firm", "chicken-adobo", "chicken-breast", "bangus", "tilapia", "pork-sinigang"}


def test_users_can_edit_and_reset_preferences(client):
    u = as_user("r")
    p = client.post("/api/personalization/preferences", json={"kind": "favorite_food", "value": "kamote"}, headers=u).json()
    log(client, "r", "monggo", 6)
    learned = client.post("/api/personalization/learn", headers=u).json()
    assert learned["suggestions"] and learned["suggestions"][0]["value"] == "monggo"
    client.post("/api/personalization/reset", headers=u)
    prefs = client.get("/api/personalization/preferences", headers=u).json()
    assert [(x["value"], x["status"]) for x in prefs] == [("kamote", "explicit")]  # explicit kept, inferred removed
    assert client.delete(f"/api/personalization/preferences/{p['id']}", headers=u).status_code == 204
    assert client.get("/api/personalization/preferences", headers=u).json() == []


def test_confirming_a_learned_preference(client):
    u = as_user("c")
    log(client, "c", "banana", 6, meal="snack")
    sug = client.post("/api/personalization/learn", headers=u).json()["suggestions"][0]
    r = client.post(f"/api/personalization/preferences/{sug['preference_id']}/confirm", headers=u).json()
    assert r["status"] == "confirmed"


def test_disabling_personalization_stops_adaptation(client):
    u = as_user("d")
    client.post("/api/personalization/preferences", json={"kind": "favorite_food", "value": "kamote"}, headers=u)
    client.put("/api/personalization/settings", json={"enabled": False}, headers=u)
    log(client, "d", "monggo", 8)
    assert client.post("/api/personalization/learn", headers=u).json() == {"learned": 0, "suggestions": []}
    out = recs(client, "d")
    assert all(r["personalized"] is False for r in out)
    assert not any("favorite" in " ".join(r["reasons"]) for r in out)
    assert client.post("/api/personalization/feedback", json={"item_id": "kamote", "feedback": "not_interested"}, headers=u).json() == {"accepted": False}
    export = client.get("/api/me/export", headers=u).json()
    assert export["data"]["user_behavior_events"] == []  # nothing collected while disabled


def test_learning_does_not_modify_nutrition_targets(client):
    before = calculate_targets(weight_kg=80, height_cm=178, age=30, sex="male", activity_level="moderate", goal="fat_loss")
    u = as_user("t")
    log(client, "t", "peanut-butter", 10)
    client.post("/api/personalization/learn", headers=u)
    client.post("/api/personalization/feedback", json={"item_id": "peanut-butter", "feedback": "more_like_this"}, headers=u)
    r = client.post("/api/body/targets", json={"age": 30, "sex": "male", "height_cm": 178, "weight_kg": 80, "activity_level": "moderate", "goal": "fat_loss"})
    assert {k: r.json()[k] for k in before} == before


def test_not_interested_feedback_removes_item(client):
    u = as_user("f")
    client.post("/api/personalization/feedback", json={"item_id": "chicken-breast", "feedback": "not_interested"}, headers=u)
    assert all(r["food_id"] != "chicken-breast" for r in recs(client, "f"))


def test_export_and_delete_account(client):
    u = as_user("del")
    log(client, "del", "rice-white", 2)
    assert len(client.get("/api/me/export", headers=u).json()["data"]["food_logs"]) == 2
    assert client.delete("/api/me", headers=u).status_code == 204
    assert client.get("/api/me/export", headers=u).json()["data"]["food_logs"] == []
