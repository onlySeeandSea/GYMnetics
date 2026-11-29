"""USDA FoodData Central adapter (https://fdc.nal.usda.gov/api-guide).

Needs a free api.data.gov key in GYMNETICS_USDA_API_KEY. Search results for every data type report nutrients per
100 g. Foods are matched on USDA nutrient numbers, which are stable across data types, instead of on names.
"""

from datetime import datetime, timezone

import httpx

from .common import (
    ALLERGENS_NOT_PROVIDED, DIET_UNKNOWN, INCOMPLETE_NUTRITION, TARGET_UNIT, ExternalFood, SourceNotConfigured, SourceUnavailable,
    clean, convert_mass, guess_category,
)

# GYMnetics key -> USDA nutrient numbers, in order of preference.
NUTRIENT_NUMBERS: dict[str, tuple[str, ...]] = {
    "protein": ("203",),
    "carbs": ("205", "205.2"),  # by difference, then by summation
    "fat": ("204", "298"),
    "satFat": ("606",),
    "fiber": ("291",),
    "sugar": ("269", "269.3"),
    "vitA": ("320",),  # RAE, µg. IU (318) is not converted.
    "vitB1": ("404",),
    "vitB2": ("405",),
    "vitB3": ("406",),
    "vitB6": ("415",),
    "vitB12": ("418",),
    "vitC": ("401",),
    "vitD": ("328",),  # D2 + D3, µg. IU (324) is not converted.
    "vitE": ("323",),  # alpha-tocopherol
    "vitK": ("430",),  # phylloquinone
    "calcium": ("301",),
    "iron": ("303",),
    "magnesium": ("304",),
    "potassium": ("306",),
    "zinc": ("309",),
    "sodium": ("307",),
    "phosphorus": ("305",),
    "selenium": ("317",),
    "choline": ("421",),
}
ENERGY_NUMBERS = ("208", "958", "957")  # kcal; Foundation foods often only report Atwater energy (958/957)
DEFAULT_DATA_TYPES = ("Foundation", "SR Legacy", "Survey (FNDDS)")
SOURCE_LABEL = "USDA FoodData Central"


def _rows(food: dict) -> dict[str, tuple[float, str]]:
    """Nutrient number -> (amount, unit). Handles both the search format and the /food/{id} format."""
    out: dict[str, tuple[float, str]] = {}
    for n in food.get("foodNutrients") or []:
        if "nutrient" in n:  # /food/{fdcId}
            meta, amount = n["nutrient"], n.get("amount")
            number, unit = str(meta.get("number", "")), str(meta.get("unitName", ""))
        else:  # /foods/search
            number, unit, amount = str(n.get("nutrientNumber", "")), str(n.get("unitName", "")), n.get("value")
        if number and amount is not None and number not in out:
            out[number] = (float(amount), unit)
    return out


def map_nutrients(food: dict) -> dict[str, float | None]:
    rows = _rows(food)
    out: dict[str, float | None] = {}
    kcal = None
    for num in ENERGY_NUMBERS:
        if num in rows and rows[num][1].upper() == "KCAL":
            kcal = rows[num][0]
            break
    out["kcal"] = clean(kcal, 1)
    for key, numbers in NUTRIENT_NUMBERS.items():
        val = None
        for num in numbers:
            if num in rows:
                val = convert_mass(rows[num][0], rows[num][1], TARGET_UNIT[key])
                if val is not None:
                    break
        out[key] = clean(val)
    # Unsaturated fat = MUFA + PUFA, only when both are known.
    mufa, pufa = rows.get("645"), rows.get("646")
    if mufa and pufa:
        m, p = convert_mass(*mufa, "G"), convert_mass(*pufa, "G")
        out["unsatFat"] = clean(m + p) if m is not None and p is not None else None
    else:
        out["unsatFat"] = None
    # Folate as dietary folate equivalents: DFE (435), else food folate + 1.7 x folic acid (432 + 431).
    folate = None
    if "435" in rows:
        folate = convert_mass(*rows["435"], "UG")
    elif "432" in rows and "431" in rows:
        food_folate, folic = convert_mass(*rows["432"], "UG"), convert_mass(*rows["431"], "UG")
        if food_folate is not None and folic is not None:
            folate = food_folate + 1.7 * folic
    out["folate"] = clean(folate)
    return out


def _servings(food: dict) -> list[dict]:
    servings: list[dict] = []
    size, unit = food.get("servingSize"), str(food.get("servingSizeUnit") or "").lower()
    # Only gram servings are used. A serving in ml can't be turned into grams without the food's density.
    if size and unit in ("g", "grm"):
        label = food.get("householdServingFullText") or "1 serving"
        servings.append({"label": f"{label} ({float(size):g} g)", "grams": float(size)})
    for m in food.get("foodMeasures") or []:
        grams, text = m.get("gramWeight"), m.get("disseminationText")
        if grams and text and text.lower() != "quantity not specified" and len(servings) < 6:
            servings.append({"label": f"{text} ({float(grams):g} g)", "grams": float(grams)})
    servings.append({"label": "100 g", "grams": 100.0})
    return servings


def to_external(food: dict, retrieved_at: datetime) -> ExternalFood:
    fdc_id = str(food["fdcId"])
    name = str(food.get("description") or "Unnamed food").strip()
    brand = food.get("brandName") or food.get("brandOwner")
    if brand:
        name = f"{name} ({brand})"
    data_type = food.get("dataType") or "unknown data type"
    category = food.get("foodCategory")
    if isinstance(category, dict):
        category = category.get("description")
    nutrients = map_nutrients(food)
    tags = [ALLERGENS_NOT_PROVIDED, DIET_UNKNOWN]  # USDA records list neither allergens nor diet suitability
    if nutrients["kcal"] is None:
        tags.append(INCOMPLETE_NUTRITION)
    barcode = str(food["gtinUpc"]) if food.get("gtinUpc") else None
    return ExternalFood(
        id=f"usda-{fdc_id}", name=name[:200], category=guess_category(category, name), nutrients_per_100g=nutrients,
        servings=_servings(food), source="usda_fdc", source_ref=f"fdc:{fdc_id}",
        source_label=f"{SOURCE_LABEL}, {data_type}, FDC ID {fdc_id}", retrieved_at=retrieved_at, barcode=barcode, tags=tags,
    )


class USDAFoodDataCentral:
    name = "usda_fdc"
    label = SOURCE_LABEL

    def __init__(self, client: httpx.Client, api_key: str | None, base_url: str = "https://api.nal.usda.gov/fdc/v1",
                 data_types: tuple[str, ...] = DEFAULT_DATA_TYPES):
        self.client, self.api_key, self.base_url, self.data_types = client, api_key, base_url.rstrip("/"), data_types

    def _get(self, path: str, params: dict) -> dict | list:
        if not self.api_key:
            raise SourceNotConfigured("USDA FoodData Central needs a free API key (GYMNETICS_USDA_API_KEY).")
        try:
            r = self.client.get(f"{self.base_url}{path}", params={**params, "api_key": self.api_key})
        except httpx.HTTPError as e:
            raise SourceUnavailable(f"USDA FoodData Central could not be reached ({type(e).__name__}).") from e
        if r.status_code in (401, 403):
            raise SourceNotConfigured("USDA FoodData Central rejected the API key.")
        if r.status_code == 429:
            raise SourceUnavailable("USDA FoodData Central rate limit reached. Try again later.")
        if r.status_code == 404:
            return {}
        if r.status_code >= 400:
            raise SourceUnavailable(f"USDA FoodData Central returned HTTP {r.status_code}.")
        try:
            return r.json()
        except ValueError as e:
            raise SourceUnavailable("USDA FoodData Central returned a response that is not JSON.") from e

    def search(self, query: str, limit: int = 20) -> list[ExternalFood]:
        data = self._get("/foods/search", {"query": query, "pageSize": limit, "dataType": ",".join(self.data_types)})
        now = datetime.now(timezone.utc)
        foods = data.get("foods", []) if isinstance(data, dict) else []
        return [to_external(f, now) for f in foods if f.get("fdcId")]

    def get(self, fdc_id: str) -> ExternalFood | None:
        data = self._get(f"/food/{fdc_id}", {})
        if not isinstance(data, dict) or not data.get("fdcId"):
            return None
        return to_external(data, datetime.now(timezone.utc))
