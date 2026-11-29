"""External food database adapters, catalogue cache, barcode lookup and the FNRI importer.

All HTTP traffic is mocked with httpx.MockTransport. The payloads below follow the documented response shapes of
USDA FoodData Central and Open Food Facts, but every name and number is a made-up TEST FIXTURE, not real food data.
"""

import json
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from app.main import app
from app.modules.nutrition.barcode import gtin_variants, normalize_gtin
from app.modules.nutrition.external import FoodSources, OpenFoodFacts, SourceNotConfigured, SourceUnavailable, USDAFoodDataCentral, get_food_sources
from app.modules.nutrition.external.common import ALLERGENS_NOT_PROVIDED, INCOMPLETE_NUTRITION, convert_mass, guess_category
from app.modules.nutrition.external.off import map_nutriments
from app.modules.nutrition.external.usda import map_nutrients
from app.modules.nutrition.fct_import import read_csv, validate_row, write
from app.modules.nutrition.models import FoodItem

USDA_SEARCH = {
    "totalHits": 1,
    "foods": [{
        "fdcId": 900001, "description": "TEST FIXTURE grain, cooked", "dataType": "SR Legacy", "foodCategory": "Cereal Grains and Pasta",
        "foodMeasures": [{"disseminationText": "1 cup", "gramWeight": 150}, {"disseminationText": "Quantity not specified", "gramWeight": 1}],
        "foodNutrients": [
            {"nutrientNumber": "208", "unitName": "KCAL", "value": 120},
            {"nutrientNumber": "268", "unitName": "kJ", "value": 502},
            {"nutrientNumber": "203", "unitName": "G", "value": 3},
            {"nutrientNumber": "205", "unitName": "G", "value": 25},
            {"nutrientNumber": "204", "unitName": "G", "value": 1},
            {"nutrientNumber": "645", "unitName": "G", "value": 0.2},
            {"nutrientNumber": "646", "unitName": "G", "value": 0.3},
            {"nutrientNumber": "307", "unitName": "MG", "value": 5},
            {"nutrientNumber": "320", "unitName": "UG", "value": 2},
            {"nutrientNumber": "318", "unitName": "IU", "value": 7},
            {"nutrientNumber": "432", "unitName": "UG", "value": 10},
            {"nutrientNumber": "431", "unitName": "UG", "value": 20},
            {"nutrientNumber": "317", "unitName": "MG", "value": 0.01},
        ],
    }],
}

OFF_PRODUCT = {
    "status": 1,
    "product": {
        "code": "4006381333931", "product_name": "TEST FIXTURE crackers", "brands": "Fixture Brand,Other",
        "categories_tags": ["en:snacks", "en:biscuits"], "serving_size": "3 pieces (30 g)", "serving_quantity": 30,
        "allergens_tags": ["en:gluten", "en:milk"], "traces_tags": ["en:sesame-seeds"], "ingredients_text": "wheat flour, milk",
        "nutriments": {"energy-kcal_100g": 450, "proteins_100g": 9, "carbohydrates_100g": 65, "fat_100g": 17, "saturated-fat_100g": 8,
                       "salt_100g": 1.25, "calcium_100g": 0.12, "vitamin-c_100g": "", "vitamin-b12_100g": 0.0000005},
    },
}


def make_sources(handler, usda_key: str | None = "test-key") -> FoodSources:
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return FoodSources(USDAFoodDataCentral(client, usda_key), OpenFoodFacts(client))


def router_handler(calls: list):
    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req)
        if req.url.host == "api.nal.usda.gov":
            return httpx.Response(200, json=USDA_SEARCH)
        if req.url.path == "/api/v2/product/4006381333931.json":
            return httpx.Response(200, json=OFF_PRODUCT)
        if req.url.path.startswith("/api/v2/product/"):
            return httpx.Response(404, json={"status": 0, "status_verbose": "product not found"})
        if req.url.path == "/cgi/search.pl":
            return httpx.Response(200, json={"count": 1, "products": [OFF_PRODUCT["product"]]})
        return httpx.Response(500)
    return handler


@pytest.fixture()
def calls():
    return []


@pytest.fixture()
def sources(calls):
    s = make_sources(router_handler(calls))
    app.dependency_overrides[get_food_sources] = lambda: s
    yield s
    app.dependency_overrides.pop(get_food_sources, None)


# ---------- unit conversion and mapping ----------

def test_convert_mass_never_mixes_non_mass_units():
    assert convert_mass(1, "MG", "UG") == 1000
    assert convert_mass(2500, "UG", "MG") == 2.5
    assert convert_mass(10, "IU", "UG") is None
    assert convert_mass(500, "kJ", "G") is None


def test_usda_mapping_units_unknowns_and_derived_values():
    n = map_nutrients(USDA_SEARCH["foods"][0])
    assert n["kcal"] == 120  # kcal row, not the kJ row
    assert n["protein"] == 3 and n["carbs"] == 25 and n["fat"] == 1
    assert n["unsatFat"] == pytest.approx(0.5)  # MUFA + PUFA
    assert n["vitA"] == 2  # RAE µg kept; IU row ignored
    assert n["folate"] == pytest.approx(10 + 1.7 * 20)  # DFE from food folate + folic acid
    assert n["selenium"] == pytest.approx(10)  # 0.01 mg -> 10 µg
    assert n["fiber"] is None and n["vitC"] is None  # not reported -> unknown, not zero


def test_usda_energy_falls_back_to_atwater_and_unsat_needs_both():
    n = map_nutrients({"foodNutrients": [{"nutrientNumber": "958", "unitName": "KCAL", "value": 61}, {"nutrientNumber": "645", "unitName": "G", "value": 1}]})
    assert n["kcal"] == 61
    assert n["unsatFat"] is None


def test_usda_detail_format_is_supported():
    n = map_nutrients({"foodNutrients": [{"nutrient": {"number": "203", "unitName": "g"}, "amount": 20.5}]})
    assert n["protein"] == 20.5


def test_off_mapping_converts_grams_and_derives_sodium_from_salt():
    n = map_nutriments(OFF_PRODUCT["product"]["nutriments"])
    assert n["kcal"] == 450
    assert n["sodium"] == pytest.approx(500)  # 1.25 g salt / 2.5 = 0.5 g = 500 mg
    assert n["calcium"] == pytest.approx(120)  # 0.12 g -> 120 mg
    assert n["vitB12"] == pytest.approx(0.5)  # 0.0000005 g -> 0.5 µg
    assert n["vitC"] is None  # empty string -> unknown
    assert n["folate"] is None  # never mapped from labels
    assert map_nutriments({"energy-kj_100g": 418.4})["kcal"] == 100


def test_guess_category():
    assert guess_category("Cereal Grains and Pasta") == "grain"
    assert guess_category("Poultry Products") == "protein"
    assert guess_category(None, "mystery item") == "dish"


# ---------- adapters ----------

def test_usda_adapter_requires_key_and_reports_failures(calls):
    with pytest.raises(SourceNotConfigured):
        make_sources(router_handler(calls), usda_key=None).usda.search("rice")
    assert calls == []  # no request without a key
    with pytest.raises(SourceNotConfigured):
        make_sources(lambda r: httpx.Response(403)).usda.search("rice")
    with pytest.raises(SourceUnavailable):
        make_sources(lambda r: httpx.Response(429)).usda.search("rice")

    def boom(req):
        raise httpx.ConnectError("down")
    with pytest.raises(SourceUnavailable):
        make_sources(boom).usda.search("rice")


def test_usda_search_result_shape(calls):
    foods = make_sources(router_handler(calls)).usda.search("grain", 5)
    f = foods[0]
    assert f.id == "usda-900001" and f.source == "usda_fdc" and f.category == "grain"
    assert "FDC ID 900001" in f.source_label and "SR Legacy" in f.source_label
    assert ALLERGENS_NOT_PROVIDED in f.tags and "diet_unknown" in f.tags
    assert [s["grams"] for s in f.servings] == [150, 100]  # "Quantity not specified" dropped
    q = calls[0].url.params
    assert q["api_key"] == "test-key" and q["pageSize"] == "5" and "Foundation" in q["dataType"]


def test_off_barcode_allergens_traces_and_label(calls):
    f = make_sources(router_handler(calls)).off.by_barcode("4006381333931")
    assert f.name == "TEST FIXTURE crackers (Fixture Brand)"
    assert f.allergens == ["dairy", "gluten", "sesame"]  # traces are enforced too
    assert "may_contain_traces" in f.tags and ALLERGENS_NOT_PROVIDED not in f.tags
    assert "unverified" in f.source_label
    assert f.servings[0] == {"label": "3 pieces (30 g)", "grams": 30} and f.servings[-1]["grams"] == 100
    assert make_sources(router_handler(calls)).off.by_barcode("0000000000000") is None


def test_off_product_without_data_is_flagged():
    def handler(req):
        return httpx.Response(200, json={"status": 1, "product": {"code": "96385074", "product_name": "TEST FIXTURE bare"}})
    f = make_sources(handler).off.by_barcode("96385074")
    assert ALLERGENS_NOT_PROVIDED in f.tags and INCOMPLETE_NUTRITION in f.tags
    assert all(v is None for v in f.nutrients_per_100g.values())


# ---------- barcodes ----------

def test_gtin_validation():
    assert normalize_gtin("4006381333931") == "4006381333931"  # EAN-13
    assert normalize_gtin("036000291452") == "036000291452"  # UPC-A
    assert normalize_gtin("96385074") == "96385074"  # EAN-8
    assert normalize_gtin(" 4006381333931 ") == "4006381333931"
    assert normalize_gtin("4006381333932") is None  # bad check digit
    assert normalize_gtin("12345") is None and normalize_gtin("abc") is None
    assert gtin_variants("036000291452") == ["036000291452", "0036000291452"]


# ---------- API ----------

def test_search_combines_sources_and_caches(client, sources, db_session):
    r = client.get("/api/foods/search", params={"q": "fixture"})
    assert r.status_code == 200, r.text
    body = r.json()
    ids = [f["id"] for f in body["results"]]
    assert "usda-900001" in ids and "off-4006381333931" in ids
    st = {s["source"]: s for s in body["sources"]}
    assert st["local"]["status"] == "ok" and st["usda_fdc"]["count"] == 1 and st["open_food_facts"]["status"] == "ok"
    # Cached: now found locally with external sources turned off, and loggable by id.
    r2 = client.get("/api/foods/search", params={"q": "fixture", "sources": "local"})
    assert {f["id"] for f in r2.json()["results"]} >= {"usda-900001", "off-4006381333931"}
    with db_session() as db:
        row = db.get(FoodItem, "usda-900001")
        assert row.retrieved_at is not None and row.source_ref == "fdc:900001"
    log = client.post("/api/food-logs", json={"food_id": "usda-900001", "grams": 200, "meal": "lunch", "log_date": "2026-11-29"},
                      headers={"X-User-Id": "u1"})
    assert log.status_code == 201 and log.json()["nutrients"]["kcal"] == 240
    assert log.json()["nutrients"]["fiber"] is None


def test_search_reports_unconfigured_and_unavailable_without_failing(client, calls):
    def handler(req):
        if req.url.host == "world.openfoodfacts.org":
            raise httpx.ConnectTimeout("slow")
        return httpx.Response(200, json=USDA_SEARCH)
    s = make_sources(handler, usda_key=None)
    app.dependency_overrides[get_food_sources] = lambda: s
    try:
        r = client.get("/api/foods/search", params={"q": "rice"})
    finally:
        app.dependency_overrides.pop(get_food_sources, None)
    assert r.status_code == 200
    st = {x["source"]: x for x in r.json()["sources"]}
    assert st["usda_fdc"]["status"] == "not_configured" and "API key" in st["usda_fdc"]["message"]
    assert st["open_food_facts"]["status"] == "unavailable"
    assert any(f["id"] == "rice-white" for f in r.json()["results"])  # local results still returned


def test_search_validation(client, sources):
    assert client.get("/api/foods/search", params={"q": "x", "sources": "bogus"}).status_code == 422
    r = client.get("/api/foods/search", params={"q": "x", "sources": "usda_fdc"})
    assert r.json()["sources"][0]["status"] == "skipped"


def test_barcode_lookup_fetches_then_serves_cache(client, sources, calls):
    r = client.get("/api/foods/barcode/4006381333931")
    assert r.status_code == 200, r.text
    assert r.json()["food"]["id"] == "off-4006381333931" and r.json()["cached"] is False
    n = len(calls)
    r2 = client.get("/api/foods/barcode/4006381333931")
    assert r2.json()["cached"] is True and len(calls) == n  # no second network call


def test_barcode_errors(client, sources):
    assert client.get("/api/foods/barcode/4006381333932").status_code == 400
    r = client.get("/api/foods/barcode/036000291452")
    assert r.status_code == 404  # tried both UPC-A and EAN-13 spellings


def test_barcode_stale_cache_served_when_source_down(client, db_session):
    with db_session() as db:
        db.add(FoodItem(id="off-96385074", name="TEST FIXTURE cached", category="snack", nutrients_per_100g={"kcal": 100}, servings=[],
                        allergens=[], tags=[], barcode="96385074", source="open_food_facts", source_label="Open Food Facts",
                        retrieved_at=datetime.now(timezone.utc) - timedelta(days=90)))
        db.commit()

    def down(req):
        raise httpx.ConnectError("down")
    s = make_sources(down)
    app.dependency_overrides[get_food_sources] = lambda: s
    try:
        r = client.get("/api/foods/barcode/96385074")
        assert r.status_code == 200 and r.json()["stale"] is True
        assert client.get("/api/foods/barcode/4006381333931").status_code == 503
    finally:
        app.dependency_overrides.pop(get_food_sources, None)


def test_external_disabled(client):
    app.dependency_overrides[get_food_sources] = lambda: FoodSources(None, None)
    try:
        r = client.get("/api/foods/search", params={"q": "rice"})
        assert {x["source"]: x["status"] for x in r.json()["sources"]}["usda_fdc"] == "disabled"
        assert client.get("/api/foods/barcode/4006381333931").status_code == 503
    finally:
        app.dependency_overrides.pop(get_food_sources, None)


# ---------- FNRI importer ----------

GOOD_ROW = {"fnri_id": "T-001", "name": "TEST FIXTURE dish", "local_name": "Test ulam", "category": "dish", "fct_edition": "test edition",
            "verified_by": "Test Reviewer", "verified_at": "2026-01-15", "serving_label": "1 cup", "serving_grams": "200",
            "allergens": "fish", "tags": "pescatarian", "cost_tier": "low", "kcal": "100", "protein": "10", "carbs": "10", "fat": "2.2",
            "fiber": ""}


def test_fct_row_validation():
    ok = validate_row(GOOD_ROW, 2)
    assert ok.errors == [] and ok.food["id"] == "fnri-T-001"
    assert ok.food["nutrients_per_100g"]["fiber"] is None  # blank -> unknown
    assert "Transcribed by Test Reviewer" in ok.food["source_label"]
    assert ok.food["servings"][0]["grams"] == 200
    assert validate_row({**GOOD_ROW, "verified_by": ""}, 3).errors
    assert validate_row({**GOOD_ROW, "sodium": "50000"}, 4).errors  # implausible: unit mix-up
    assert validate_row({**GOOD_ROW, "protein": "60", "carbs": "50"}, 5).errors  # > 100 g
    assert validate_row({**GOOD_ROW, "allergens": "nuts"}, 6).errors
    assert validate_row({**GOOD_ROW, "category": "meat"}, 7).errors
    assert validate_row({**GOOD_ROW, "kcal": "300"}, 8).warnings  # Atwater mismatch is a warning


def test_fct_csv_import(tmp_path, db_session):
    p = tmp_path / "fnri.csv"
    cols = list(GOOD_ROW)
    p.write_text(",".join(cols) + "\n" + ",".join(GOOD_ROW[c] for c in cols) + "\n" + ",".join(GOOD_ROW[c] for c in cols) + "\n")
    results = read_csv(p)
    assert results[0].food and "duplicate" in results[1].errors[0]
    with db_session() as db:
        assert write(db, [results[0].food]) == 1
        row = db.get(FoodItem, "fnri-T-001")
        assert row.source == "fnri" and row.last_verified_at is not None and row.owner_user_id is None
    json.dumps(results[0].food, default=str)
