"""Food catalogue service: local search, external database search, barcode lookup, and the local cache.

Every food fetched from an external database is saved in `food_items` (shared catalogue, owner null) with its source,
source reference and retrieval time. That lets `/food-logs` reference it, lets later searches work while the source is
down, and keeps an audit trail of where each value came from.
"""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.modules.nutrition.barcode import gtin_variants
from app.modules.nutrition.external import ExternalFood, FoodSources, SourceNotConfigured, SourceUnavailable
from app.modules.nutrition.models import FoodItem

LOCAL = "local"
EXTERNAL = ("usda_fdc", "open_food_facts")
ALL_SOURCES = (LOCAL, *EXTERNAL)


@dataclass
class SourceStatus:
    source: str
    status: str  # ok | not_configured | unavailable | disabled | skipped
    count: int = 0
    message: str | None = None


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def upsert(db: Session, foods: list[ExternalFood]) -> list[FoodItem]:
    """Save fetched foods to the shared catalogue, replacing older copies of the same record."""
    rows: list[FoodItem] = []
    for f in foods:
        row = db.get(FoodItem, f.id)
        if row is None:
            row = FoodItem(id=f.id)
            db.add(row)
        row.name, row.local_name, row.category = f.name, None, f.category
        row.nutrients_per_100g, row.servings, row.allergens, row.tags = f.nutrients_per_100g, f.servings, f.allergens, f.tags
        row.cost_tier = row.cost_tier or "medium"
        row.barcode, row.source, row.source_ref, row.source_label = f.barcode, f.source, f.source_ref, f.source_label
        row.retrieved_at, row.owner_user_id = f.retrieved_at, None
        rows.append(row)
    db.flush()
    return rows


def search_local(db: Session, q: str, limit: int) -> list[FoodItem]:
    like = f"%{q.lower()}%"
    prefix = f"{q.lower()}%"
    stmt = (
        select(FoodItem)
        .where(FoodItem.owner_user_id.is_(None), or_(FoodItem.name.ilike(like), FoodItem.local_name.ilike(like)))
        # Name-prefix matches first, then curated sources ahead of cached database results.
        .order_by(
            case((or_(func.lower(FoodItem.name).like(prefix), func.lower(FoodItem.local_name).like(prefix)), 0), else_=1),
            case((FoodItem.source == "fnri", 0), (FoodItem.source == "usda_fdc", 1), (FoodItem.source == "illustrative", 2), else_=3),
            FoodItem.name,
        )
        .limit(limit)
    )
    return list(db.scalars(stmt))


def _call(source_name: str, fn) -> tuple[list[ExternalFood], SourceStatus]:
    try:
        foods = fn()
        return foods, SourceStatus(source_name, "ok", len(foods))
    except SourceNotConfigured as e:
        return [], SourceStatus(source_name, "not_configured", 0, str(e))
    except SourceUnavailable as e:
        return [], SourceStatus(source_name, "unavailable", 0, str(e))


def search(db: Session, sources: FoodSources, q: str, wanted: set[str], limit: int) -> tuple[list[FoodItem], list[SourceStatus]]:
    q = q.strip()
    statuses: list[SourceStatus] = []
    results: dict[str, FoodItem] = {}

    if LOCAL in wanted:
        for f in search_local(db, q, limit):
            results[f.id] = f
        statuses.append(SourceStatus(LOCAL, "ok", len(results)))

    calls = []
    for name, adapter in (("usda_fdc", sources.usda), ("open_food_facts", sources.off)):
        if name not in wanted:
            continue
        if adapter is None:
            statuses.append(SourceStatus(name, "disabled", 0, "External food databases are turned off on this server."))
        elif len(q) < 2:
            statuses.append(SourceStatus(name, "skipped", 0, "Type at least 2 characters to search this database."))
        else:
            calls.append((name, adapter))

    if calls:
        with ThreadPoolExecutor(max_workers=len(calls)) as pool:
            futures = [pool.submit(_call, name, lambda a=adapter: a.search(q, limit)) for name, adapter in calls]
            outcomes = [f.result() for f in futures]
        for foods, status in outcomes:
            statuses.append(status)
            for row in upsert(db, foods):
                results.setdefault(row.id, row)
        db.commit()

    return list(results.values()), statuses


@dataclass
class BarcodeResult:
    food: FoodItem | None
    cached: bool
    stale: bool
    status: SourceStatus


def lookup_barcode(db: Session, sources: FoodSources, code: str, cache_days: int) -> BarcodeResult:
    variants = gtin_variants(code)
    cached = db.scalars(select(FoodItem).where(FoodItem.owner_user_id.is_(None), FoodItem.barcode.in_(variants))).first()
    fresh_after = datetime.now(timezone.utc) - timedelta(days=cache_days)
    if cached is not None:
        retrieved = _aware(cached.retrieved_at)
        # Curated records (FNRI, illustrative) and recently fetched records are served from the cache.
        if cached.source not in EXTERNAL or (retrieved is not None and retrieved >= fresh_after):
            return BarcodeResult(cached, True, False, SourceStatus(LOCAL, "ok", 1))

    if sources.off is None:
        status = SourceStatus("open_food_facts", "disabled", 0, "External food databases are turned off on this server.")
        return BarcodeResult(cached, cached is not None, cached is not None, status)

    found: ExternalFood | None = None
    try:
        for v in variants:
            found = sources.off.by_barcode(v)
            if found:
                break
    except SourceUnavailable as e:
        # Serve the old copy rather than nothing, flagged as stale.
        return BarcodeResult(cached, cached is not None, cached is not None, SourceStatus("open_food_facts", "unavailable", 0, str(e)))

    if found is None:
        if cached is not None:
            return BarcodeResult(cached, True, True, SourceStatus("open_food_facts", "ok", 0, "Open Food Facts no longer lists this barcode. Showing the saved copy."))
        return BarcodeResult(None, False, False, SourceStatus("open_food_facts", "ok", 0, "No product with this barcode in Open Food Facts."))
    row = upsert(db, [found])[0]
    db.commit()
    return BarcodeResult(row, False, False, SourceStatus("open_food_facts", "ok", 1))
