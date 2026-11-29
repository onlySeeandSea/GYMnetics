"""Adaptive Personalization Engine (initial, transparent rule-based stage).

Invariants (tested in tests/test_personalization.py):
- Every read and write is scoped to a single user_id.
- Explicit preferences outrank confirmed > inferred > observation; inference never downgrades them.
- Allergies and restrictions are never inferred, and always filter recommendations.
- Disabling personalization stops event collection and preference-based scoring.
- Nothing here reads or writes nutrition targets.
"""

from collections import Counter
from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modules.personalization.models import (
    STATUS_RANK,
    PersonalizationSettings,
    RecommendationFeedback,
    RecommendationHistory,
    RoutinePattern,
    UserBehaviorEvent,
    UserPreference,
    UserPreferenceHistory,
)

NEVER_INFERRED = {"allergy", "restriction"}
MEDIUM, HIGH = 3, 6
FEEDBACK_WEIGHTS = {"helpful": 1, "more_like_this": 2, "favorite": 2, "not_helpful": -1, "fewer_like_this": -2, "not_interested": -4}
RESTRICTION_EXCLUDES = {
    "vegetarian": lambda tags: "meat" in tags or "fish" in tags,
    "vegan": lambda tags: bool({"meat", "fish", "animal_product"} & set(tags)),
    "pescatarian": lambda tags: "meat" in tags,
    "no_pork": lambda tags: "contains_pork" in tags,
}


def confidence_for(count: int) -> str:
    return "high" if count >= HIGH else "medium" if count >= MEDIUM else "low"


def get_settings(db: Session, user_id: str) -> PersonalizationSettings:
    s = db.get(PersonalizationSettings, user_id)
    if s is None:
        s = PersonalizationSettings(user_id=user_id, enabled=True, collect_behavior=True)
        db.add(s)
        db.flush()
    return s


def record_event(db: Session, user_id: str, type_: str, payload: dict, at: datetime | None = None) -> bool:
    s = get_settings(db, user_id)
    if not (s.enabled and s.collect_behavior):
        return False
    db.add(UserBehaviorEvent(user_id=user_id, type=type_, payload=payload, **({"at": at} if at else {})))
    return True


def _log(db: Session, user_id: str, kind: str, value: str, action: str, old: str | None, new: str | None) -> None:
    db.add(UserPreferenceHistory(user_id=user_id, kind=kind, value=value, action=action, old_status=old, new_status=new))


def set_preference(db: Session, user_id: str, kind: str, value: str, status: str = "explicit", confidence: float = 1.0) -> UserPreference:
    """Upsert a preference. A weaker status never overwrites a stronger one."""
    if status in ("inferred", "observation") and kind in NEVER_INFERRED:
        raise ValueError(f"'{kind}' can only be set explicitly by the user.")
    pref = db.scalar(select(UserPreference).where(UserPreference.user_id == user_id, UserPreference.kind == kind, UserPreference.value == value))
    if pref is None:
        pref = UserPreference(user_id=user_id, kind=kind, value=value, status=status, confidence=confidence)
        db.add(pref)
        _log(db, user_id, kind, value, "set" if status == "explicit" else "infer", None, status)
    elif STATUS_RANK[status] >= STATUS_RANK[pref.status]:
        _log(db, user_id, kind, value, "set" if status == "explicit" else "infer", pref.status, status)
        pref.status, pref.confidence = status, confidence
    # Explicit like/dislike are mutually exclusive.
    opposite = {"favorite_food": "disliked_food", "disliked_food": "favorite_food"}.get(kind)
    if opposite and status == "explicit":
        db.execute(delete(UserPreference).where(UserPreference.user_id == user_id, UserPreference.kind == opposite, UserPreference.value == value))
    db.flush()
    return pref


def remove_preference(db: Session, user_id: str, pref_id: int) -> bool:
    pref = db.get(UserPreference, pref_id)
    if pref is None or pref.user_id != user_id:
        return False
    _log(db, user_id, pref.kind, pref.value, "remove", pref.status, None)
    db.delete(pref)
    db.flush()
    return True


def confirm_preference(db: Session, user_id: str, pref_id: int) -> UserPreference | None:
    pref = db.get(UserPreference, pref_id)
    if pref is None or pref.user_id != user_id:
        return None
    if STATUS_RANK[pref.status] < STATUS_RANK["confirmed"]:
        _log(db, user_id, pref.kind, pref.value, "confirm", pref.status, "confirmed")
        pref.status = "confirmed"
    db.flush()
    return pref


def preferences(db: Session, user_id: str) -> list[UserPreference]:
    return list(db.scalars(select(UserPreference).where(UserPreference.user_id == user_id).order_by(UserPreference.kind, UserPreference.value)))


def learn(db: Session, user_id: str) -> dict:
    """Analyse this user's events → inferred food preferences and meal-time patterns.

    Low confidence stays an observation, medium becomes 'inferred' (used lightly), high is
    surfaced to the user as a suggestion to confirm. Never touches explicit/confirmed rows.
    """
    s = get_settings(db, user_id)
    if not s.enabled:
        return {"learned": 0, "suggestions": []}
    events = list(db.scalars(select(UserBehaviorEvent).where(UserBehaviorEvent.user_id == user_id)))
    counts = Counter(e.payload.get("food_id") for e in events if e.type == "food_logged")
    learned = 0
    suggestions = []
    for food_id, n in counts.items():
        if not food_id or n < MEDIUM:
            continue
        pref = set_preference(db, user_id, "favorite_food", food_id, status="inferred", confidence=min(n / HIGH, 1.0))
        learned += 1
        if pref.status == "inferred" and n >= HIGH:
            suggestions.append({"preference_id": pref.id, "kind": "favorite_food", "value": food_id, "message": f"You've logged this {n} times. Save it as a favorite?"})
    # Meal-time patterns (median hour per meal, ≥ 5 samples).
    by_meal: dict[str, list[int]] = {}
    for e in events:
        if e.type == "food_logged" and e.payload.get("meal"):
            by_meal.setdefault(e.payload["meal"], []).append(e.at.hour * 60 + e.at.minute)
    for meal, mins in by_meal.items():
        if len(mins) < 5:
            continue
        mins.sort()
        mid = round(mins[len(mins) // 2] / 15) * 15
        value = f"{mid // 60:02d}:{mid % 60:02d}"
        row = db.scalar(select(RoutinePattern).where(RoutinePattern.user_id == user_id, RoutinePattern.pattern_type == "meal_time", RoutinePattern.key == meal))
        if row is None:
            db.add(RoutinePattern(user_id=user_id, pattern_type="meal_time", key=meal, value=value, samples=len(mins), confidence=confidence_for(len(mins))))
        else:
            row.value, row.samples, row.confidence = value, len(mins), confidence_for(len(mins))
    db.flush()
    return {"learned": learned, "suggestions": suggestions}


def reset_learned(db: Session, user_id: str) -> None:
    """Erase learned data; keep explicit and user-confirmed preferences."""
    db.execute(delete(UserBehaviorEvent).where(UserBehaviorEvent.user_id == user_id))
    db.execute(delete(RoutinePattern).where(RoutinePattern.user_id == user_id))
    db.execute(delete(RecommendationFeedback).where(RecommendationFeedback.user_id == user_id))
    db.execute(delete(UserPreference).where(UserPreference.user_id == user_id, UserPreference.status.in_(["inferred", "observation"])))
    _log(db, user_id, "*", "*", "reset", None, None)
    db.flush()


def recommend_foods(db: Session, user_id: str, foods: list[dict], remaining: dict[str, float], limit: int = 5) -> list[dict]:
    s = get_settings(db, user_id)
    prefs = preferences(db, user_id)
    by_kind: dict[str, dict[str, UserPreference]] = {}
    for p in prefs:
        by_kind.setdefault(p.kind, {})[p.value] = p
    allergies = set(by_kind.get("allergy", {}))
    restrictions = set(by_kind.get("restriction", {}))
    personalize = s.enabled
    fb: Counter[str] = Counter()
    if personalize:
        for f in db.scalars(select(RecommendationFeedback).where(RecommendationFeedback.user_id == user_id)):
            fb[f.item_id] += FEEDBACK_WEIGHTS.get(f.feedback, 0)
    budget = next(iter(by_kind.get("budget", {})), "medium")

    out = []
    for food in foods:
        # Safety filters — always on.
        if allergies & set(food["allergens"]):
            continue
        if any(RESTRICTION_EXCLUDES[r](food["tags"]) for r in restrictions if r in RESTRICTION_EXCLUDES):
            continue
        if personalize and (food["id"] in by_kind.get("disliked_food", {}) or fb[food["id"]] <= -4):
            continue
        n = food["nutrients_per_100g"]
        servings = sorted(food["servings"], key=lambda x: x["grams"])
        kcal = lambda g: (n.get("kcal") or 0) * g / 100  # noqa: E731
        fitting = [sv for sv in servings if kcal(sv["grams"]) <= max(remaining["kcal"], 0)]
        serving = fitting[-1] if fitting else servings[0]
        g = serving["grams"]
        protein = (n.get("protein") or 0) * g / 100
        fiber = n.get("fiber")
        score, reasons = 0.0, []
        if remaining["protein"] > 10:
            score += min(protein / remaining["protein"], 1) * 3
            if protein >= 15:
                reasons.append(f"Provides {round(protein)} g of the {round(remaining['protein'])} g protein you still need today")
        if fiber is not None and remaining.get("fiber", 0) > 5 and fiber * g / 100 >= 3:
            score += min(fiber * g / 100 / remaining["fiber"], 1) * 1.5
            reasons.append("Adds fiber toward your remaining target")
        score += 1 if fitting else -2
        if personalize:
            fav = by_kind.get("favorite_food", {}).get(food["id"])
            if fav and fav.status in ("explicit", "confirmed"):
                score += 2
                reasons.append("You marked this as a favorite" if fav.status == "explicit" else "You confirmed you like this")
            elif fav and fav.status == "inferred":
                score += 1
                reasons.append("You log this often")
            if fb[food["id"]]:
                score += fb[food["id"]] * 0.75
            if budget == "low" and "low" == food.get("cost_tier", "medium"):
                score += 1
                reasons.append("Budget-friendly")
            if food["id"] in by_kind.get("available_ingredient", {}):
                score += 1.5
                reasons.append("You have this on hand")
        out.append({"food_id": food["id"], "name": food["name"], "serving": serving, "score": round(score, 3), "reasons": reasons or ["Fits your remaining calories"], "personalized": personalize})
    out.sort(key=lambda r: r["score"], reverse=True)
    top = out[:limit]
    for r in top:
        db.add(RecommendationHistory(user_id=user_id, item_type="food", item_id=r["food_id"], score=r["score"], reasons=r["reasons"], personalized=personalize))
    db.flush()
    return top


def add_feedback(db: Session, user_id: str, item_id: str, feedback: str, recommendation_id: int | None = None) -> bool:
    if feedback not in FEEDBACK_WEIGHTS:
        raise ValueError("Unknown feedback type.")
    if not get_settings(db, user_id).enabled:
        return False
    db.add(RecommendationFeedback(user_id=user_id, item_id=item_id, feedback=feedback, recommendation_id=recommendation_id))
    if feedback == "favorite":
        set_preference(db, user_id, "favorite_food", item_id, "explicit")
    db.flush()
    return True
