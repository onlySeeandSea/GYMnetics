"""Import Filipino foods transcribed from the FNRI Philippine Food Composition Tables (PhilFCT).

GYMnetics ships no FNRI values: they must be transcribed from the official tables (https://i.fnri.dost.gov.ph/fct/library)
by a person who records who did it and when. This importer validates every row and refuses anything that looks wrong.

    python -m app.modules.nutrition.fct_import data/fnri_foods.csv            # dry run: validate and report
    python -m app.modules.nutrition.fct_import data/fnri_foods.csv --commit   # write to the database

CSV columns (header row required; see data/fnri_template.csv):
    fnri_id, name, local_name, category, fct_edition, verified_by, verified_at (YYYY-MM-DD),
    serving_label, serving_grams, allergens (semicolon list), tags (semicolon list), cost_tier,
    then one column per nutrient key per 100 g edible portion (kcal, protein, carbs, fat, ... see NUTRIENT_KEYS).
A blank nutrient cell means "not in the table" and is stored as unknown, never as zero.
"""

import argparse
import csv
import sys
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from app.modules.nutrition.external.common import CATEGORIES
from app.modules.nutrition.models import FoodItem
from app.modules.nutrition.service import NUTRIENT_KEYS

REQUIRED = ("fnri_id", "name", "category", "fct_edition", "verified_by", "verified_at", "kcal", "protein", "carbs", "fat")
ALLERGENS = {"dairy", "egg", "fish", "shellfish", "peanut", "tree_nut", "soy", "gluten", "sesame"}
COST_TIERS = {"low", "medium", "high"}
# Plausible upper bounds per 100 g, to catch unit mix-ups (e.g. mg typed into a g column).
MAX_PER_100G = {"kcal": 900, "protein": 100, "carbs": 100, "fat": 100, "satFat": 100, "unsatFat": 100, "fiber": 100, "sugar": 100,
                "sodium": 40000, "potassium": 20000, "calcium": 5000, "phosphorus": 5000, "magnesium": 2000}
ATWATER_TOLERANCE = 0.25  # warn when kcal differs from 4/4/9 by more than 25 %


@dataclass
class RowResult:
    line: int
    food: dict | None = None
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


def _number(raw: str, label: str, errors: list[str]) -> float | None:
    raw = (raw or "").strip()
    if raw == "":
        return None
    try:
        v = float(raw)
    except ValueError:
        errors.append(f"{label} is not a number: {raw!r}")
        return None
    if v < 0:
        errors.append(f"{label} is negative")
        return None
    return v


def validate_row(row: dict[str, str], line: int) -> RowResult:
    res = RowResult(line)
    e, w = res.errors, res.warnings
    for col in REQUIRED:
        if not (row.get(col) or "").strip():
            e.append(f"missing required column {col}")
    if e:
        return res
    category = row["category"].strip()
    if category not in CATEGORIES:
        e.append(f"category must be one of {', '.join(CATEGORIES)}")
    try:
        verified_at = date.fromisoformat(row["verified_at"].strip())
        if verified_at > date.today():
            e.append("verified_at is in the future")
    except ValueError:
        e.append("verified_at must be YYYY-MM-DD")
        verified_at = None
    nutrients: dict[str, float | None] = {}
    for k in NUTRIENT_KEYS:
        v = _number(row.get(k, ""), k, e)
        if v is not None and k in MAX_PER_100G and v > MAX_PER_100G[k]:
            e.append(f"{k} = {v:g} per 100 g is not plausible (check the unit)")
        nutrients[k] = v
    p, c, f = nutrients["protein"], nutrients["carbs"], nutrients["fat"]
    if None not in (p, c, f):
        if p + c + f > 100.5:
            e.append("protein + carbs + fat exceed 100 g per 100 g")
        est = 4 * p + 4 * c + 9 * f
        kcal = nutrients["kcal"]
        if kcal and est and abs(kcal - est) / max(kcal, est) > ATWATER_TOLERANCE:
            w.append(f"kcal {kcal:g} differs from the 4/4/9 estimate {est:.0f} by more than {ATWATER_TOLERANCE:.0%}")
    allergens = [a.strip() for a in (row.get("allergens") or "").split(";") if a.strip()]
    bad = [a for a in allergens if a not in ALLERGENS]
    if bad:
        e.append(f"unknown allergen tag(s): {', '.join(bad)}")
    cost = (row.get("cost_tier") or "medium").strip() or "medium"
    if cost not in COST_TIERS:
        e.append("cost_tier must be low, medium or high")
    servings = [{"label": "100 g", "grams": 100.0}]
    sg = _number(row.get("serving_grams", ""), "serving_grams", e)
    if sg:
        servings.insert(0, {"label": f"{(row.get('serving_label') or '1 serving').strip()} ({sg:g} g)", "grams": sg})
    if e:
        return res
    fid = row["fnri_id"].strip()
    edition = row["fct_edition"].strip()
    who = row["verified_by"].strip()
    res.food = {
        "id": f"fnri-{fid}", "name": row["name"].strip()[:200], "local_name": (row.get("local_name") or "").strip() or None,
        "category": category, "nutrients_per_100g": nutrients, "servings": servings, "allergens": allergens,
        "tags": [t.strip() for t in (row.get("tags") or "").split(";") if t.strip()], "cost_tier": cost, "source": "fnri",
        "source_ref": f"fnri:{fid}",
        "source_label": f"FNRI Philippine Food Composition Tables ({edition}), food ID {fid}. Transcribed by {who}.",
        "last_verified_at": datetime(verified_at.year, verified_at.month, verified_at.day, tzinfo=timezone.utc),
    }
    return res


def read_csv(path: Path) -> list[RowResult]:
    with path.open(newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        results = [validate_row(r, i) for i, r in enumerate(reader, start=2)]
    seen: dict[str, int] = {}
    for r in results:
        if r.food:
            if r.food["id"] in seen:
                r.errors.append(f"duplicate fnri_id (also on line {seen[r.food['id']]})")
                r.food = None
            else:
                seen[r.food["id"]] = r.line
    return results


def write(db: Session, foods: list[dict]) -> int:
    for f in foods:
        row = db.get(FoodItem, f["id"]) or FoodItem(id=f["id"])
        for k, v in f.items():
            setattr(row, k, v)
        row.owner_user_id = None
        db.add(row)
    db.commit()
    return len(foods)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv", type=Path)
    ap.add_argument("--commit", action="store_true", help="write valid rows (default is a dry run)")
    args = ap.parse_args(argv)
    results = read_csv(args.csv)
    for r in results:
        for msg in r.errors:
            print(f"line {r.line}: ERROR {msg}")
        for msg in r.warnings:
            print(f"line {r.line}: warning {msg}")
    ok = [r.food for r in results if r.food]
    failed = sum(1 for r in results if r.errors)
    print(f"{len(ok)} valid row(s), {failed} rejected.")
    if failed:
        print("Nothing written: fix the rejected rows first.")
        return 1
    if args.commit:
        from app.core.database import SessionLocal
        from app import models  # noqa: F401
        with SessionLocal() as db:
            print(f"Wrote {write(db, ok)} food(s).")
    else:
        print("Dry run. Re-run with --commit to write.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
