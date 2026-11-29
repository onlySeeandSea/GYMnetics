"""Body analysis engine (server-side, authoritative). Mirrors frontend/src/domain/body.ts.

BMR: Mifflin-St Jeor. TDEE: BMR x activity factor. Goal and macro rules are documented defaults.
"""

from dataclasses import dataclass
from typing import Literal

Sex = Literal["male", "female"]
Activity = Literal["sedentary", "light", "moderate", "very", "extra"]
Goal = Literal["muscle_gain", "fat_loss", "recomposition", "maintenance", "strength", "general_fitness"]

ACTIVITY_FACTORS: dict[str, float] = {"sedentary": 1.2, "light": 1.375, "moderate": 1.55, "very": 1.725, "extra": 1.9}


@dataclass(frozen=True)
class GoalRule:
    calorie_adjustment: float
    protein_per_kg: float
    fat_share: float


GOAL_RULES: dict[str, GoalRule] = {
    "muscle_gain": GoalRule(0.10, 2.0, 0.25),
    "fat_loss": GoalRule(-0.20, 2.2, 0.25),
    "recomposition": GoalRule(-0.05, 2.2, 0.25),
    "maintenance": GoalRule(0.0, 1.6, 0.30),
    "strength": GoalRule(0.05, 1.8, 0.30),
    "general_fitness": GoalRule(0.0, 1.4, 0.30),
}
FIBER_G_PER_1000_KCAL = 14
MIN_FAT_G_PER_KG = 0.6


def mifflin_st_jeor(weight_kg: float, height_cm: float, age: int, sex: Sex) -> float:
    base = 10 * weight_kg + 6.25 * height_cm - 5 * age
    return base + 5 if sex == "male" else base - 161


def tdee(bmr: float, activity: Activity) -> float:
    return bmr * ACTIVITY_FACTORS[activity]


def calculate_targets(*, weight_kg: float, height_cm: float, age: int, sex: Sex, activity_level: Activity, goal: Goal) -> dict:
    rule = GOAL_RULES[goal]
    bmr = mifflin_st_jeor(weight_kg, height_cm, age, sex)
    t = tdee(bmr, activity_level)
    target = t * (1 + rule.calorie_adjustment)
    protein = rule.protein_per_kg * weight_kg
    fat = max(target * rule.fat_share / 9, MIN_FAT_G_PER_KG * weight_kg)
    carb_kcal = target - protein * 4 - fat * 9
    carbs = max(carb_kcal / 4, 0)
    fiber = target / 1000 * FIBER_G_PER_1000_KCAL
    warnings: list[str] = []
    if target < bmr:
        warnings.append("Calorie target is below your estimated BMR. Consider a smaller deficit.")
    floor = 1500 if sex == "male" else 1200
    if target < floor:
        warnings.append(f"Calorie target is under {floor} kcal. Very low intakes should be supervised by a professional.")
    return {
        "bmr": round(bmr),
        "tdee": round(t),
        "calorie_target": round(target),
        "calorie_delta": round(target - t),
        "protein_g": round(protein),
        "carbs_g": round(carbs),
        "fat_g": round(fat),
        "fiber_g": round(fiber),
        "equation": "mifflin_st_jeor",
        "warnings": warnings,
    }
