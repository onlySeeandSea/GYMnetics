import pytest

from app.modules.body.service import calculate_targets, mifflin_st_jeor, tdee


def test_mifflin_male():
    assert mifflin_st_jeor(75, 175, 25, "male") == pytest.approx(1723.75)


def test_mifflin_female():
    assert mifflin_st_jeor(60, 165, 30, "female") == pytest.approx(1320.25)


def test_tdee_factor():
    assert tdee(1000, "very") == pytest.approx(1725)


def test_targets_match_frontend_reference_values():
    # Same fixture as frontend/src/domain/__tests__/body.test.ts — the two engines must agree.
    t = calculate_targets(weight_kg=75, height_cm=175, age=25, sex="male", activity_level="moderate", goal="maintenance")
    assert t["bmr"] == 1724
    assert t["tdee"] == round(1723.75 * 1.55)
    assert t["calorie_target"] == t["tdee"]
    assert t["protein_g"] == 120
    fl = calculate_targets(weight_kg=75, height_cm=175, age=25, sex="male", activity_level="moderate", goal="fat_loss")
    assert fl["calorie_target"] == round(1723.75 * 1.55 * 0.8)
    assert fl["protein_g"] == round(2.2 * 75)


def test_macros_sum_to_target():
    t = calculate_targets(weight_kg=82, height_cm=180, age=31, sex="male", activity_level="light", goal="muscle_gain")
    assert abs(t["protein_g"] * 4 + t["carbs_g"] * 4 + t["fat_g"] * 9 - t["calorie_target"]) < 15


def test_api_validates_input(client):
    r = client.post("/api/body/targets", json={"age": 5, "sex": "male", "height_cm": 175, "weight_kg": 75, "activity_level": "moderate", "goal": "maintenance"})
    assert r.status_code == 422
    r = client.post("/api/body/targets", json={"age": 25, "sex": "male", "height_cm": 175, "weight_kg": 75, "activity_level": "moderate", "goal": "maintenance"})
    assert r.status_code == 200
    assert r.json()["bmr"] == 1724
