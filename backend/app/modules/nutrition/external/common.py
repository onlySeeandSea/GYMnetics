"""Shared types and helpers for external food databases.

Every adapter returns `ExternalFood` records: nutrients per 100 g in GYMnetics units, with None for anything the
source does not report. A missing value is never turned into zero, and units are converted, never guessed.
"""

from dataclasses import dataclass, field
from datetime import datetime

CATEGORIES = ("grain", "protein", "vegetable", "fruit", "legume", "dairy", "dish", "snack", "fat", "beverage")

# Tag added when the source gives no allergen information. Clients must warn the user to check the label.
ALLERGENS_NOT_PROVIDED = "allergens_not_provided"
# External sources don't classify foods as vegetarian, pork-free and so on. Clients treat these foods as not
# matching any diet restriction the user has set, instead of assuming they do.
DIET_UNKNOWN = "diet_unknown"
# Tag added when the source has no energy value for the food.
INCOMPLETE_NUTRITION = "incomplete_nutrition"


class SourceNotConfigured(RuntimeError):
    """The source needs configuration (for example an API key) that this server does not have."""


class SourceUnavailable(RuntimeError):
    """The source could not be reached or returned an unusable response."""


@dataclass
class ExternalFood:
    id: str  # GYMnetics id, e.g. "usda-171705" or "off-4800016644108"
    name: str
    category: str
    nutrients_per_100g: dict[str, float | None]
    servings: list[dict]
    source: str  # usda_fdc | open_food_facts | fnri
    source_ref: str
    source_label: str
    retrieved_at: datetime
    barcode: str | None = None
    allergens: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)


# Conversion factors into the unit GYMnetics stores for each nutrient (see NUTRIENT_KEYS in nutrition.service).
_EXP10 = {"G": 0, "MG": -3, "UG": -6, "µG": -6}  # power of ten relative to grams
TARGET_UNIT = {
    "protein": "G", "carbs": "G", "fat": "G", "satFat": "G", "unsatFat": "G", "fiber": "G", "sugar": "G",
    "vitA": "UG", "vitB1": "MG", "vitB2": "MG", "vitB3": "MG", "vitB6": "MG", "vitB12": "UG", "vitC": "MG", "vitD": "UG",
    "vitE": "MG", "vitK": "UG", "calcium": "MG", "iron": "MG", "magnesium": "MG", "potassium": "MG", "zinc": "MG",
    "sodium": "MG", "phosphorus": "MG", "selenium": "UG", "folate": "UG", "choline": "MG",
}


def convert_mass(value: float, from_unit: str, to_unit: str) -> float | None:
    """Convert between g, mg and µg. Returns None for units that are not masses (IU, kJ), so they are never mixed in."""
    f, t = _EXP10.get(from_unit.upper()), _EXP10.get(to_unit.upper())
    if f is None or t is None:
        return None
    shift = f - t
    return value * 10**shift if shift >= 0 else value / 10**-shift


def clean(value: float | None, digits: int = 4) -> float | None:
    if value is None:
        return None
    if value < 0:
        return None  # negative amounts are data errors in the source
    return round(value, digits)


def guess_category(*texts: str | None) -> str:
    """Map a source's own category text onto the GYMnetics categories. Falls back to 'dish'."""
    t = " ".join(x for x in texts if x).lower()
    rules = [
        ("beverage", ("beverage", "drink", "juice", "coffee", "tea", "soda", "water")),
        ("dairy", ("dairy", "milk", "cheese", "yogurt", "yoghurt")),
        ("fat", ("fats and oils", "oil", "butter", "margarine")),
        ("legume", ("legume", "bean", "lentil", "chickpea", "tofu", "soy")),
        ("fruit", ("fruit",)),
        ("vegetable", ("vegetable",)),
        ("grain", ("cereal", "grain", "pasta", "bread", "rice", "noodle", "baked")),
        ("protein", ("poultry", "chicken", "beef", "pork", "lamb", "fish", "seafood", "shellfish", "egg", "meat", "sausage")),
        ("snack", ("snack", "sweet", "candy", "confection", "chocolate", "biscuit", "cookie", "chip")),
    ]
    for cat, words in rules:
        if any(w in t for w in words):
            return cat
    return "dish"
