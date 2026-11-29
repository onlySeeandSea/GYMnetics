"""Nutrient engine. Values per 100 g; None = unknown (never treated as zero)."""

from collections.abc import Iterable

NUTRIENT_KEYS = [
    "kcal", "protein", "carbs", "fat", "satFat", "unsatFat", "fiber", "sugar",
    "vitA", "vitB1", "vitB2", "vitB3", "vitB6", "vitB12", "vitC", "vitD", "vitE", "vitK",
    "calcium", "iron", "magnesium", "potassium", "zinc", "sodium", "phosphorus", "selenium", "folate", "choline",
]


def scale_nutrients(per_100g: dict[str, float | None], grams: float) -> dict[str, float | None]:
    if grams < 0:
        raise ValueError("Amount must be a non-negative number of grams.")
    return {k: (None if v is None else v * grams / 100) for k, v in per_100g.items()}


def aggregate(items: Iterable[dict[str, float | None]]) -> dict[str, dict[str, float | int]]:
    totals = {k: {"value": 0.0, "known_count": 0, "unknown_count": 0} for k in NUTRIENT_KEYS}
    for item in items:
        for k in NUTRIENT_KEYS:
            v = item.get(k)
            if v is None:
                totals[k]["unknown_count"] += 1
            else:
                totals[k]["value"] += v
                totals[k]["known_count"] += 1
    return totals


def recipe_per_serving(ingredients: list[tuple[dict[str, float | None], float]], servings: float) -> dict[str, float | None]:
    if servings <= 0:
        raise ValueError("Servings must be greater than zero.")
    totals = aggregate(scale_nutrients(n, g) for n, g in ingredients)
    return {k: (None if t["known_count"] == 0 else t["value"] / servings) for k, t in totals.items()}
