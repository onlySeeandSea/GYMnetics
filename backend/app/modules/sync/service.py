"""Offline-first sync.

Client → server: changed records (each with `id` and `updatedAt`) and deletions.
Server → client: every record of that user written since the client's last `server_time`.
Conflicts: last write wins by the client's `updatedAt`; a stale write is rejected and the server
copy is sent back so the client converges.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modules.nutrition.models import FoodLog
from app.modules.personalization import service as psvc
from app.modules.personalization.models import UserPreference
from app.modules.tracking.models import (
    BodyMeasurement,
    BodyProfile,
    CustomFood,
    Recipe,
    Routine,
    Supplement,
    SupplementLog,
    UserSetting,
    SleepLog,
    WaterLog,
    WeightLog,
)
from app.modules.workouts.models import WorkoutSession
from app.modules.workouts.service import session_volume


def _d(v: str) -> date:
    return date.fromisoformat(v[:10])


def _dt(v: str | None) -> datetime:
    if not v:
        return datetime.now(timezone.utc)
    dt = datetime.fromisoformat(v.replace("Z", "+00:00"))
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _opt(v: Any) -> float | None:
    return None if v in (None, "") else float(v)


def _num(v: Any, lo: float, hi: float, name: str) -> float:
    x = float(v)
    if not lo <= x <= hi:
        raise ValueError(f"{name} out of range")
    return x


def workout_exercises_from_client(ex: list[dict]) -> list[dict]:
    return [
        {
            "exercise_id": str(e["exerciseId"]),
            "load_type": e["loadType"],
            "sets": [
                {"reps": int(s.get("reps", 0)), "weight_kg": float(s.get("weightKg", 0)), "duration_sec": s.get("durationSec"),
                 "rir": s.get("rir"), "rpe": s.get("rpe"), "warmup": bool(s.get("warmup", False)), "completed": bool(s.get("completed", True))}
                for s in e["sets"]
            ],
        }
        for e in ex
    ]


def workout_exercises_to_client(ex: list[dict]) -> list[dict]:
    return [
        {
            "exerciseId": e["exercise_id"],
            "loadType": e["load_type"],
            "sets": [
                {"reps": s["reps"], "weightKg": s.get("weight_kg", 0), "durationSec": s.get("duration_sec"), "rir": s.get("rir"),
                 "rpe": s.get("rpe"), "warmup": s.get("warmup", False), "completed": s.get("completed", True)}
                for s in e["sets"]
            ],
        }
        for e in ex
    ]


def _food_log(p: dict) -> dict:
    if p.get("meal") not in ("breakfast", "lunch", "dinner", "snack"):
        raise ValueError("invalid meal")
    return {"log_date": _d(p["date"]), "meal": p["meal"], "food_id": str(p["foodId"])[:120], "food_name": str(p["foodName"])[:200],
            "grams": _num(p["grams"], 0, 5000, "grams"), "nutrients": dict(p.get("nutrients") or {}), "source_label": str(p.get("sourceLabel", ""))[:300]}


def _workout(p: dict) -> dict:
    if p.get("mode") not in ("hypertrophy", "strength", "calisthenics"):
        raise ValueError("invalid mode")
    ex = workout_exercises_from_client(p.get("exercises") or [])
    bw = _num(p["bodyweightKg"], 20, 400, "bodyweight")
    return {"performed_at": _dt(p["date"]), "name": str(p["name"])[:120], "mode": p["mode"], "duration_min": int(_num(p.get("durationMin", 1), 0, 1440, "duration")),
            "bodyweight_kg": bw, "exercises": ex, "volume_kg": session_volume(ex, bw)}


def _clock(v) -> tuple[str, int]:
    m = re.fullmatch(r"(\d{1,2}):(\d{2})", str(v).strip())
    if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
        raise ValueError("invalid time")
    return f"{int(m.group(1)):02d}:{m.group(2)}", int(m.group(1)) * 60 + int(m.group(2))


def _sleep(p: dict) -> dict:
    bed, b = _clock(p["bedtime"])
    wake, w = _clock(p["wakeTime"])
    duration = (w - b + 1440) % 1440
    if not 60 <= duration <= 16 * 60:
        raise ValueError("sleep duration out of range")
    q = p.get("quality")
    if q is not None and (not isinstance(q, int) or isinstance(q, bool) or not 1 <= q <= 5):
        raise ValueError("invalid quality")
    return {"log_date": _d(p["date"]), "bedtime": bed, "wake_time": wake, "duration_min": duration, "quality": q}


def _profile(p: dict) -> dict:
    return {"age": int(_num(p["age"], 15, 100, "age")), "sex": p["sex"] if p["sex"] in ("male", "female") else "male",
            "height_cm": _num(p["heightCm"], 120, 230, "height"), "weight_kg": _num(p["weightKg"], 30, 300, "weight"),
            "target_weight_kg": _num(p["targetWeightKg"], 30, 300, "target"), "activity_level": str(p["activityLevel"]), "goal": str(p["goal"]),
            "body_fat_pct": _opt(p.get("bodyFatPct"))}


@dataclass(frozen=True)
class Spec:
    model: type
    extract: Callable[[dict], dict]
    allowed_ids: frozenset[str] | None = None


COLLECTIONS: dict[str, Spec] = {
    "foodLogs": Spec(FoodLog, _food_log),
    "workouts": Spec(WorkoutSession, _workout),
    "weights": Spec(WeightLog, lambda p: {"log_date": _d(p["date"]), "kg": _num(p["kg"], 30, 300, "kg")}),
    "measurements": Spec(BodyMeasurement, lambda p: {"log_date": _d(p["date"]), "waist_cm": _opt(p.get("waist")), "chest_cm": _opt(p.get("chest")),
                                                     "arms_cm": _opt(p.get("arms")), "thighs_cm": _opt(p.get("thighs")), "body_fat_pct": _opt(p.get("bodyFatPct"))}),
    "sleepLogs": Spec(SleepLog, _sleep),
    "waterLogs": Spec(WaterLog, lambda p: {"log_date": _d(p["date"]), "ml": int(_num(p["ml"], 1, 5000, "ml"))}),
    "supplements": Spec(Supplement, lambda p: {"name": str(p["name"])[:120], "brand": str(p.get("brand", ""))[:120],
                                               "servings_per_day": _num(p.get("servingsPerDay", 1), 0, 50, "servings"), "active": bool(p.get("active", True))}),
    "supplementLogs": Spec(SupplementLog, lambda p: {"log_date": _d(p["date"]), "supplement_id": str(p["supplementId"])[:80], "servings": _num(p.get("servings", 1), 0, 50, "servings")}),
    "recipes": Spec(Recipe, lambda p: {"name": str(p["name"])[:200], "servings": _num(p["servings"], 0.1, 1000, "servings")}),
    "customRoutines": Spec(Routine, lambda p: {"name": str(p["name"])[:200]}),
    "customFoods": Spec(CustomFood, lambda p: {"name": str(p["name"])[:200]}),
    "profile": Spec(BodyProfile, _profile, frozenset({"profile"})),
    "settings": Spec(UserSetting, lambda p: {}, frozenset({"personalization", "app"})),
}

MAX_RECORD_CHARS = 64_000

# Personalization profile fields (client) → explicit preference kinds (server).
PREF_FIELDS = {"favoriteFoods": "favorite_food", "dislikedFoods": "disliked_food", "allergies": "allergy", "restrictions": "restriction",
               "availableIngredients": "available_ingredient", "trainingStyles": "training_style", "cuisines": "cuisine"}


def _reconcile_personalization(db: Session, user_id: str, p: dict) -> None:
    """Mirror the client's explicit preference profile into the server's preference tables."""
    s = psvc.get_settings(db, user_id)
    s.enabled = bool(p.get("enabled", True))
    wanted: dict[str, set[str]] = {kind: {str(v) for v in (p.get(field) or [])} for field, kind in PREF_FIELDS.items()}
    if p.get("budget"):
        wanted["budget"] = {str(p["budget"])}
    for kind, values in wanted.items():
        db.execute(delete(UserPreference).where(UserPreference.user_id == user_id, UserPreference.kind == kind,
                                                UserPreference.status == "explicit", UserPreference.value.not_in(values or {""})))
        for v in values:
            psvc.set_preference(db, user_id, kind, v[:120], "explicit")
    for food_id in p.get("confirmedFoods") or []:
        pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id, UserPreference.kind == "favorite_food", UserPreference.value == food_id))
        if pref and pref.status in ("inferred", "observation"):
            pref.status = "confirmed"


def apply_changes(db: Session, user_id: str, changes: dict[str, list[dict]], deletes: list[dict], now: datetime) -> tuple[list[dict], list[dict]]:
    """Returns (rejected, conflicts). Conflicts are server copies that beat the client's write."""
    rejected: list[dict] = []
    conflicts: list[dict] = []
    for collection, records in changes.items():
        spec = COLLECTIONS.get(collection)
        if spec is None:
            rejected.append({"collection": collection, "id": None, "reason": "unknown collection"})
            continue
        for rec in records:
            rid = str(rec.get("id", ""))[:80]
            try:
                if not rid or (spec.allowed_ids is not None and rid not in spec.allowed_ids):
                    raise ValueError("invalid id")
                if rec.get("demo"):
                    raise ValueError("demo records are not synced")
                if len(str(rec)) > MAX_RECORD_CHARS:
                    raise ValueError("record too large")
                cols = spec.extract(rec)
                updated = _dt(rec.get("updatedAt"))
            except (KeyError, ValueError, TypeError) as e:
                rejected.append({"collection": collection, "id": rid, "reason": str(e) or "invalid record"})
                continue
            row = db.get(spec.model, {"user_id": user_id, "id": rid})
            if row is not None and row.client_updated_at and _aware(row.client_updated_at) > updated:
                conflicts.append({"collection": collection, "record": _payload(row)})
                continue
            is_new = row is None or row.deleted
            if row is None:
                row = spec.model(user_id=user_id, id=rid)
                db.add(row)
            for k, v in cols.items():
                setattr(row, k, v)
            row.payload, row.client_updated_at, row.synced_at, row.deleted = rec, updated, now, False
            if is_new and collection == "foodLogs":
                psvc.record_event(db, user_id, "food_logged", {"food_id": cols["food_id"], "meal": cols["meal"]}, at=_dt(rec.get("at")))
            if is_new and collection == "workouts":
                psvc.record_event(db, user_id, "workout_completed", {"mode": cols["mode"], "name": cols["name"]}, at=cols["performed_at"])
            if collection == "settings" and rid == "personalization":
                _reconcile_personalization(db, user_id, rec)
    for d in deletes:
        spec = COLLECTIONS.get(d.get("collection", ""))
        if spec is None:
            continue
        row = db.get(spec.model, {"user_id": user_id, "id": str(d.get("id", ""))[:80]})
        if row is None or row.deleted:
            continue
        deleted_at = _dt(d.get("deletedAt"))
        if _aware(row.client_updated_at) > deleted_at:
            conflicts.append({"collection": d["collection"], "record": _payload(row)})
            continue
        row.deleted, row.client_updated_at, row.synced_at = True, deleted_at, now
    db.flush()
    return rejected, conflicts


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _payload(row) -> dict:
    return row.payload


def pull(db: Session, user_id: str, since: datetime | None) -> tuple[dict[str, list[dict]], list[dict]]:
    changes: dict[str, list[dict]] = {}
    deletes: list[dict] = []
    for name, spec in COLLECTIONS.items():
        stmt = select(spec.model).where(spec.model.user_id == user_id)
        if since is not None:
            stmt = stmt.where(spec.model.synced_at > since)
        for row in db.scalars(stmt):
            if row.deleted:
                if since is not None:
                    deletes.append({"collection": name, "id": row.id})
            else:
                changes.setdefault(name, []).append(row.payload)
    return changes, deletes
