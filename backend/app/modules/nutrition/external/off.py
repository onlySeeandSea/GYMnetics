"""Open Food Facts adapter (https://openfoodfacts.github.io/openfoodfacts-server/api/).

Open Food Facts is crowd-sourced. Records are labelled as unverified, and allergen data is passed through with a
warning tag when the product has no ingredient or allergen information. `_100g` values are stored by Open Food Facts
in grams (energy-kcal in kcal), so vitamins and minerals are converted to mg / µg here.
"""

import re
from datetime import datetime, timezone

import httpx

from .common import (
    ALLERGENS_NOT_PROVIDED, DIET_UNKNOWN, INCOMPLETE_NUTRITION, TARGET_UNIT, ExternalFood, SourceUnavailable, clean, convert_mass,
    guess_category,
)

FIELDS = ",".join([
    "code", "product_name", "product_name_en", "generic_name", "brands", "categories_tags", "nutriments", "serving_size",
    "serving_quantity", "allergens_tags", "traces_tags", "ingredients_text", "last_modified_t",
])

# GYMnetics key -> Open Food Facts nutriment key (value per 100 g, in grams)
NUTRIMENTS = {
    "protein": "proteins", "carbs": "carbohydrates", "fat": "fat", "satFat": "saturated-fat", "fiber": "fiber",
    "sugar": "sugars", "vitA": "vitamin-a", "vitB1": "vitamin-b1", "vitB2": "vitamin-b2", "vitB3": "vitamin-pp",
    "vitB6": "vitamin-b6", "vitB12": "vitamin-b12", "vitC": "vitamin-c", "vitD": "vitamin-d", "vitE": "vitamin-e",
    "vitK": "vitamin-k", "calcium": "calcium", "iron": "iron", "magnesium": "magnesium", "potassium": "potassium",
    "zinc": "zinc", "sodium": "sodium", "phosphorus": "phosphorus", "selenium": "selenium", "choline": "choline",
}
# Folate is not mapped: labels report folic acid or total folate, which can't be turned into DFE reliably.

ALLERGEN_TAGS = {
    "en:milk": "dairy", "en:eggs": "egg", "en:fish": "fish", "en:crustaceans": "shellfish", "en:molluscs": "shellfish",
    "en:peanuts": "peanut", "en:nuts": "tree_nut", "en:soybeans": "soy", "en:gluten": "gluten", "en:sesame-seeds": "sesame",
}
SOURCE_LABEL = "Open Food Facts (crowd-sourced, unverified)"


def _num(n: dict, key: str) -> float | None:
    v = n.get(key)
    if v is None or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def map_nutriments(n: dict) -> dict[str, float | None]:
    out: dict[str, float | None] = {}
    kcal = _num(n, "energy-kcal_100g")
    if kcal is None:
        kj = _num(n, "energy-kj_100g")
        if kj is None and str(n.get("energy_unit", "kJ")).lower() == "kj":
            kj = _num(n, "energy_100g")
        kcal = kj / 4.184 if kj is not None else None
    out["kcal"] = clean(kcal, 1)
    for key, off_key in NUTRIMENTS.items():
        v = _num(n, f"{off_key}_100g")
        out[key] = clean(convert_mass(v, "G", TARGET_UNIT[key]) if v is not None else None)
    if out["sodium"] is None:
        salt = _num(n, "salt_100g")
        out["sodium"] = clean(salt / 2.5 * 1000) if salt is not None else None
    mufa, pufa = _num(n, "monounsaturated-fat_100g"), _num(n, "polyunsaturated-fat_100g")
    out["unsatFat"] = clean(mufa + pufa) if mufa is not None and pufa is not None else None
    out["folate"] = None
    return out


def to_external(p: dict, retrieved_at: datetime) -> ExternalFood:
    code = str(p.get("code") or "").strip()
    name = str(p.get("product_name") or p.get("product_name_en") or p.get("generic_name") or "Unnamed product").strip()
    brand = str(p.get("brands") or "").split(",")[0].strip()
    if brand and brand.lower() not in name.lower():
        name = f"{name} ({brand})"
    nutrients = map_nutriments(p.get("nutriments") or {})
    allergens = sorted({ALLERGEN_TAGS[t] for t in (p.get("allergens_tags") or []) + (p.get("traces_tags") or []) if t in ALLERGEN_TAGS})
    tags: list[str] = [DIET_UNKNOWN]
    if not p.get("allergens_tags") and not p.get("ingredients_text"):
        tags.append(ALLERGENS_NOT_PROVIDED)
    if p.get("traces_tags"):
        tags.append("may_contain_traces")
    if nutrients["kcal"] is None:
        tags.append(INCOMPLETE_NUTRITION)
    servings: list[dict] = []
    sq = _num(p, "serving_quantity")
    if sq and sq > 0:
        size = str(p.get("serving_size") or "1 serving").strip()
        # Keep the label as printed when it already states grams, e.g. "3 pieces (30 g)".
        label = size if re.search(r"\d\s*g\b", size, re.IGNORECASE) else f"{size} ({sq:g} g)"
        servings.append({"label": label, "grams": sq})
    servings.append({"label": "100 g", "grams": 100.0})
    cats = " ".join(str(c).split(":")[-1].replace("-", " ") for c in (p.get("categories_tags") or []))
    return ExternalFood(
        id=f"off-{code}", name=name[:200], category=guess_category(cats, name), nutrients_per_100g=nutrients, servings=servings,
        source="open_food_facts", source_ref=f"off:{code}", source_label=f"{SOURCE_LABEL}, barcode {code}",
        retrieved_at=retrieved_at, barcode=code or None, allergens=allergens, tags=tags,
    )


class OpenFoodFacts:
    name = "open_food_facts"
    label = "Open Food Facts"

    def __init__(self, client: httpx.Client, base_url: str = "https://world.openfoodfacts.org"):
        self.client, self.base_url = client, base_url.rstrip("/")

    def _get(self, path: str, params: dict) -> tuple[int, dict]:
        try:
            r = self.client.get(f"{self.base_url}{path}", params=params)
        except httpx.HTTPError as e:
            raise SourceUnavailable(f"Open Food Facts could not be reached ({type(e).__name__}).") from e
        if r.status_code == 429:
            raise SourceUnavailable("Open Food Facts rate limit reached. Try again in a minute.")
        if r.status_code >= 500:
            raise SourceUnavailable(f"Open Food Facts returned HTTP {r.status_code}.")
        try:
            return r.status_code, r.json()
        except ValueError as e:
            if r.status_code == 404:
                return 404, {}
            raise SourceUnavailable("Open Food Facts returned a response that is not JSON.") from e

    def by_barcode(self, code: str) -> ExternalFood | None:
        status, data = self._get(f"/api/v2/product/{code}.json", {"fields": FIELDS})
        if status == 404 or data.get("status") != 1 or not data.get("product"):
            return None
        product = {**data["product"], "code": data["product"].get("code") or code}
        return to_external(product, datetime.now(timezone.utc))

    def search(self, query: str, limit: int = 20) -> list[ExternalFood]:
        _, data = self._get("/cgi/search.pl", {"search_terms": query, "search_simple": 1, "action": "process", "json": 1,
                                                "page_size": limit, "fields": FIELDS})
        now = datetime.now(timezone.utc)
        return [to_external(p, now) for p in data.get("products") or [] if p.get("code")]
