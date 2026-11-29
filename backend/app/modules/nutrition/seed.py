import json
from pathlib import Path

from sqlalchemy.orm import Session

from app.modules.nutrition.models import FoodItem

SEED_FILE = Path(__file__).with_name("seed_foods.json")


def seed_foods(db: Session) -> int:
    """Insert the illustrative prototype catalogue if missing. Idempotent."""
    foods = json.loads(SEED_FILE.read_text(encoding="utf-8"))
    added = 0
    for f in foods:
        if db.get(FoodItem, f["id"]):
            continue
        db.add(FoodItem(
            id=f["id"], name=f["name"], local_name=f.get("localName"), category=f["category"],
            nutrients_per_100g=f["per100g"], servings=f["servings"], allergens=f["allergens"], tags=f["tags"], cost_tier=f.get("costTier", "medium"),
            source="illustrative", source_ref=None, source_label=f["source"]["label"], last_verified_at=None,
        ))
        added += 1
    db.commit()
    return added
