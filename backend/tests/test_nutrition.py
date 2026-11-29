import pytest

from app.modules.nutrition.service import aggregate, recipe_per_serving, scale_nutrients
from tests.conftest import as_user


def test_scale_keeps_unknown_as_none():
    r = scale_nutrients({"kcal": 130, "vitD": None}, 200)
    assert r["kcal"] == pytest.approx(260)
    assert r["vitD"] is None


def test_aggregate_counts_unknowns():
    t = aggregate([{"kcal": 100, "vitC": 10}, {"kcal": 50}])
    assert t["kcal"]["value"] == 150
    assert t["vitC"]["known_count"] == 1 and t["vitC"]["unknown_count"] == 1


def test_recipe_per_serving():
    r = recipe_per_serving([({"kcal": 100, "protein": 10}, 200), ({"kcal": 50}, 100)], 2)
    assert r["kcal"] == 125 and r["protein"] == 10 and r["selenium"] is None
    with pytest.raises(ValueError):
        recipe_per_serving([], 0)


def test_food_search_has_source_attribution(client):
    r = client.get("/api/foods", params={"q": "bangus"})
    assert r.status_code == 200
    foods = r.json()
    assert foods and foods[0]["id"] == "bangus"
    assert "Illustrative" in foods[0]["source_label"]
    assert foods[0]["last_verified_at"] is None


def test_food_log_snapshot_and_daily_totals(client):
    u = as_user("alice")
    r = client.post("/api/food-logs", json={"food_id": "rice-white", "grams": 158, "meal": "lunch", "log_date": "2026-11-29"}, headers=u)
    assert r.status_code == 201
    assert r.json()["nutrients"]["kcal"] == pytest.approx(205.4)
    d = client.get("/api/nutrition/daily", params={"log_date": "2026-11-29"}, headers=u).json()
    assert d["totals"]["kcal"]["value"] == pytest.approx(205.4)
    assert d["totals"]["vitD"]["unknown_count"] == 1  # rice record has no vitamin D value


def test_food_logs_are_isolated_per_user(client):
    client.post("/api/food-logs", json={"food_id": "egg-boiled", "grams": 100, "meal": "breakfast", "log_date": "2026-11-29"}, headers=as_user("alice"))
    assert client.get("/api/food-logs", params={"log_date": "2026-11-29"}, headers=as_user("bob")).json() == []
    alice_logs = client.get("/api/food-logs", params={"log_date": "2026-11-29"}, headers=as_user("alice")).json()
    assert client.delete(f"/api/food-logs/{alice_logs[0]['id']}", headers=as_user("bob")).status_code == 404


def test_requires_identity(client):
    assert client.get("/api/food-logs", params={"log_date": "2026-11-29"}).status_code == 401


def test_rejects_bad_portion(client):
    r = client.post("/api/food-logs", json={"food_id": "rice-white", "grams": 0, "meal": "lunch", "log_date": "2026-11-29"}, headers=as_user("a"))
    assert r.status_code == 422
