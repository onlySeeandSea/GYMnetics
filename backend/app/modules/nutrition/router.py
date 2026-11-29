import uuid
from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.modules.nutrition import catalog
from app.modules.nutrition.barcode import normalize_gtin
from app.modules.nutrition.external import FoodSources, get_food_sources
from app.modules.nutrition.models import FoodItem, FoodLog
from app.modules.nutrition.service import aggregate, scale_nutrients
from app.modules.personalization.service import record_event
from app.modules.users.deps import current_user
from app.modules.users.models import User

router = APIRouter(tags=["nutrition"])


class FoodOut(BaseModel):
    id: str
    name: str
    local_name: str | None
    category: str
    nutrients_per_100g: dict[str, float | None]
    servings: list[dict]
    allergens: list[str]
    tags: list[str]
    cost_tier: str
    source: str
    source_ref: str | None = None
    source_label: str
    barcode: str | None = None
    last_verified_at: str | None
    retrieved_at: str | None = None

    @classmethod
    def of(cls, f: FoodItem) -> "FoodOut":
        return cls(
            id=f.id, name=f.name, local_name=f.local_name, category=f.category, nutrients_per_100g=f.nutrients_per_100g,
            servings=f.servings, allergens=f.allergens, tags=f.tags, cost_tier=f.cost_tier, source=f.source, source_ref=f.source_ref,
            source_label=f.source_label, barcode=f.barcode,
            last_verified_at=f.last_verified_at.isoformat() if f.last_verified_at else None,
            retrieved_at=f.retrieved_at.isoformat() if f.retrieved_at else None,
        )


class SourceStatusOut(BaseModel):
    source: str
    status: str
    count: int
    message: str | None


class FoodSearchOut(BaseModel):
    query: str
    results: list[FoodOut]
    sources: list[SourceStatusOut]


class BarcodeOut(BaseModel):
    barcode: str
    food: FoodOut
    cached: bool
    stale: bool
    source_status: SourceStatusOut


@router.get("/foods", response_model=list[FoodOut], summary="Search the food catalogue")
def search_foods(q: str = Query("", max_length=100), limit: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    stmt = select(FoodItem).where(FoodItem.owner_user_id.is_(None))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(FoodItem.name.ilike(like), FoodItem.local_name.ilike(like)))
    return [FoodOut.of(f) for f in db.scalars(stmt.order_by(FoodItem.name).limit(limit))]


@router.get("/foods/search", response_model=FoodSearchOut, summary="Search the local catalogue and external food databases")
def search_all(
    q: str = Query(..., min_length=1, max_length=100),
    sources: str = Query("local,usda_fdc,open_food_facts", description="Comma-separated: local, usda_fdc, open_food_facts"),
    limit: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    food_sources: FoodSources = Depends(get_food_sources),
):
    wanted = {x.strip() for x in sources.split(",") if x.strip()}
    unknown = wanted - set(catalog.ALL_SOURCES)
    if unknown or not wanted:
        raise HTTPException(422, f"Unknown source(s): {', '.join(sorted(unknown)) or 'none given'}. Use {', '.join(catalog.ALL_SOURCES)}.")
    rows, statuses = catalog.search(db, food_sources, q, wanted, limit)
    return FoodSearchOut(query=q.strip(), results=[FoodOut.of(r) for r in rows], sources=[SourceStatusOut(**vars(st)) for st in statuses])


@router.get("/foods/barcode/{code}", response_model=BarcodeOut, summary="Look up a packaged food by barcode (EAN/UPC)",
            responses={400: {"description": "Not a valid barcode"}, 404: {"description": "No product found"},
                       503: {"description": "Barcode database unavailable and nothing cached"}})
def barcode_lookup(code: str, db: Session = Depends(get_db), food_sources: FoodSources = Depends(get_food_sources)):
    gtin = normalize_gtin(code)
    if gtin is None:
        raise HTTPException(400, "That isn't a valid barcode. Enter the 8, 12, 13 or 14 digits under the bars.")
    res = catalog.lookup_barcode(db, food_sources, gtin, get_settings().external_cache_days)
    if res.food is None:
        if res.status.status in ("unavailable", "disabled"):
            raise HTTPException(503, res.status.message or "The barcode database is unavailable.")
        raise HTTPException(404, "No product found for this barcode. You can add it as a custom food from the label.")
    return BarcodeOut(barcode=gtin, food=FoodOut.of(res.food), cached=res.cached, stale=res.stale, source_status=SourceStatusOut(**vars(res.status)))


@router.get("/foods/{food_id}", response_model=FoodOut)
def get_food(food_id: str, db: Session = Depends(get_db)):
    f = db.get(FoodItem, food_id)
    if not f:
        raise HTTPException(404, "Food not found")
    return FoodOut.of(f)


class FoodLogIn(BaseModel):
    food_id: str
    grams: float = Field(gt=0, le=3000)
    meal: str = Field(pattern="^(breakfast|lunch|dinner|snack)$")
    log_date: date


class FoodLogOut(BaseModel):
    id: str
    log_date: date
    meal: str
    food_id: str
    food_name: str
    grams: float
    nutrients: dict[str, float | None]
    source_label: str


@router.post("/food-logs", response_model=FoodLogOut, status_code=201, summary="Log a food (nutrient snapshot stored)")
def create_log(body: FoodLogIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    f = db.get(FoodItem, body.food_id)
    if not f or (f.owner_user_id not in (None, user.id)):
        raise HTTPException(404, "Food not found")
    now = datetime.now(timezone.utc)
    nutrients = scale_nutrients(f.nutrients_per_100g, body.grams)
    log = FoodLog(user_id=user.id, id=uuid.uuid4().hex, log_date=body.log_date, meal=body.meal, food_id=f.id, food_name=f.name, grams=body.grams,
                  nutrients=nutrients, source_label=f.source_label, client_updated_at=now, synced_at=now)
    # Client-shaped copy so the entry syncs to the user's devices.
    log.payload = {"id": log.id, "date": body.log_date.isoformat(), "at": now.isoformat(), "meal": body.meal, "foodId": f.id, "foodName": f.name,
                   "servingLabel": f"{body.grams:g} g", "grams": body.grams, "nutrients": nutrients, "sourceLabel": f.source_label, "updatedAt": now.isoformat()}
    db.add(log)
    record_event(db, user.id, "food_logged", {"food_id": f.id, "meal": body.meal})
    db.commit()
    db.refresh(log)
    return FoodLogOut.model_validate(log, from_attributes=True)


@router.get("/food-logs", response_model=list[FoodLogOut])
def list_logs(log_date: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(FoodLog).where(FoodLog.user_id == user.id, FoodLog.log_date == log_date, FoodLog.deleted.is_(False)).order_by(FoodLog.synced_at))
    return [FoodLogOut.model_validate(r, from_attributes=True) for r in rows]


@router.delete("/food-logs/{log_id}", status_code=204)
def delete_log(log_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    log = db.get(FoodLog, {"user_id": user.id, "id": log_id})
    if not log or log.deleted:
        raise HTTPException(404, "Log not found")
    now = datetime.now(timezone.utc)
    log.deleted, log.client_updated_at, log.synced_at = True, now, now  # tombstone so other devices remove it too
    db.commit()


@router.get("/nutrition/daily", summary="Daily totals with unknown-value counts")
def daily(log_date: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(FoodLog).where(FoodLog.user_id == user.id, FoodLog.log_date == log_date, FoodLog.deleted.is_(False)))
    return {"date": log_date.isoformat(), "totals": aggregate(r.nutrients for r in rows)}
