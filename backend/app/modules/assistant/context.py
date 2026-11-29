"""What the assistant is told about the user: a compact summary of their synced records.

Only what the answer needs is sent: no name, email, account id, photos or free-text notes. Every number comes from
the user's own logs or from the same calculations the app shows; the model is told to say when something is missing.
"""

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.body.service import calculate_targets
from app.modules.nutrition.models import FoodLog
from app.modules.tracking.models import BodyProfile, SleepLog, Supplement, UserSetting, WaterLog, WeightLog
from app.modules.workouts.models import WorkoutSession

MACROS = ("kcal", "protein", "carbs", "fat", "fiber")
NUTRITION_DAYS = 7
WORKOUT_DAYS = 28
WEIGHT_DAYS = 42


def _live(model, user_id: str):
    return select(model).where(model.user_id == user_id, model.deleted.is_(False))


def summarize_nutrition(days: list[dict], today: date) -> dict | None:
    """Averages over logged days before today. Computed here so the model quotes them instead of doing arithmetic
    (it got an average wrong in evals). Today is left out because it's usually still being logged."""
    past = [d for d in days if d["date"] < today.isoformat()]
    if not past:
        return None
    return {
        "days_logged_before_today": len(past),
        "average_per_logged_day": {k: round(sum(d[k] for d in past) / len(past)) for k in MACROS},
        "days_with_unknown_values": sum(1 for d in past if d["entries_with_unknown_values"]),
        "today_in_progress": any(d["date"] == today.isoformat() for d in days),
    }


def build_context(db: Session, user_id: str, today: date) -> dict:
    ctx: dict = {"today": today.isoformat(), "included": []}

    profile = db.scalar(_live(BodyProfile, user_id))
    if profile:
        ctx["profile"] = {
            "age": profile.age, "sex": profile.sex, "height_cm": profile.height_cm, "weight_kg": profile.weight_kg,
            "target_weight_kg": profile.target_weight_kg, "activity_level": profile.activity_level, "goal": profile.goal,
            "body_fat_pct": profile.body_fat_pct,
            "training_days_per_week": (profile.payload or {}).get("trainingDaysPerWeek"),
            "experience": (profile.payload or {}).get("experience"),
        }
        try:
            ctx["targets"] = calculate_targets(weight_kg=profile.weight_kg, height_cm=profile.height_cm, age=profile.age, sex=profile.sex,  # type: ignore[arg-type]
                                               activity_level=profile.activity_level, goal=profile.goal)  # type: ignore[arg-type]
        except KeyError:
            pass
        ctx["included"].append("body profile and targets")

    settings = {s.id: (s.payload or {}) for s in db.scalars(_live(UserSetting, user_id))}
    pers = settings.get("personalization", {})
    hyd = settings.get("app", {}).get("hydration", {}) or {}
    ctx["safety"] = {
        "allergies": list(pers.get("allergies") or []),
        "diet_restrictions": list(pers.get("restrictions") or []),
        "disliked_foods": list(pers.get("dislikedFoods") or [])[:20],
        "medical_fluid_restriction_ml": hyd.get("restrictionMl") if hyd.get("fluidRestricted") else None,
    }

    since = today - timedelta(days=NUTRITION_DAYS - 1)
    days: dict[str, dict] = defaultdict(lambda: {"entries": 0, **{k: 0.0 for k in MACROS}, "entries_missing": {k: 0 for k in MACROS}})
    for log in db.scalars(_live(FoodLog, user_id).where(FoodLog.log_date >= since, FoodLog.log_date <= today)):
        d = days[log.log_date.isoformat()]
        d["entries"] += 1
        for k in MACROS:
            v = (log.nutrients or {}).get(k)
            if isinstance(v, (int, float)):
                d[k] += v
            else:
                d["entries_missing"][k] += 1  # unknown is not zero
    if days:
        ctx["nutrition_last_7_days"] = [
            {"date": day, "entries": v["entries"], **{k: round(v[k], 1) for k in MACROS},
             "entries_with_unknown_values": {k: n for k, n in v["entries_missing"].items() if n}}
            for day, v in sorted(days.items())
        ]
        if summary := summarize_nutrition(ctx["nutrition_last_7_days"], today):
            ctx["nutrition_summary"] = summary
        ctx["included"].append("food logs (last 7 days, daily totals)")

    w_since = datetime.combine(today - timedelta(days=WORKOUT_DAYS - 1), datetime.min.time(), tzinfo=timezone.utc)
    sessions = []
    for w in db.scalars(_live(WorkoutSession, user_id).where(WorkoutSession.performed_at >= w_since).order_by(WorkoutSession.performed_at)):
        exercises = []
        for e in w.exercises or []:
            work = [s for s in e.get("sets", []) if s.get("completed") and not s.get("warmup")]
            if not work:
                continue
            best = max(work, key=lambda s: (s.get("weight_kg") or 0, s.get("reps") or 0))
            exercises.append({"exercise": e.get("exercise_id"), "load_type": e.get("load_type"), "hard_sets": len(work),
                              "best_set": {"kg": best.get("weight_kg"), "reps": best.get("reps")}})
        sessions.append({"date": w.performed_at.date().isoformat(), "name": w.name, "mode": w.mode, "duration_min": w.duration_min,
                         "volume_kg": round(w.volume_kg or 0), "exercises": exercises})
    if sessions:
        ctx["workouts_last_4_weeks"] = sessions
        ctx["workout_count_last_4_weeks"] = len(sessions)
        ctx["included"].append("workouts (last 4 weeks)")

    weights = [(x.log_date.isoformat(), x.kg) for x in db.scalars(
        _live(WeightLog, user_id).where(WeightLog.log_date >= today - timedelta(days=WEIGHT_DAYS)).order_by(WeightLog.log_date))]
    if weights:
        ctx["weigh_ins_last_6_weeks"] = [{"date": d, "kg": kg} for d, kg in weights]
        ctx["included"].append("weigh-ins (last 6 weeks)")

    nights = list(db.scalars(_live(SleepLog, user_id).where(SleepLog.log_date >= today - timedelta(days=6)).order_by(SleepLog.log_date)))
    if nights:
        rated = [n.quality for n in nights if n.quality]
        ctx["sleep_last_7_nights"] = {
            "nights_logged": len(nights),
            "average_hours": round(sum(n.duration_min for n in nights) / len(nights) / 60, 1),
            "nights_7h_or_more": sum(1 for n in nights if n.duration_min >= 420),
            "average_quality_1_to_5": round(sum(rated) / len(rated), 1) if rated else None,
        }
        ctx["included"].append("sleep (last 7 nights)")

    water = db.execute(select(WaterLog.log_date, func.sum(WaterLog.ml)).where(
        WaterLog.user_id == user_id, WaterLog.deleted.is_(False), WaterLog.log_date >= since).group_by(WaterLog.log_date)).all()
    if water:
        ctx["water_ml_by_day"] = {d.isoformat(): int(ml) for d, ml in sorted(water)}
        ctx["included"].append("water (last 7 days)")

    supps = [{"name": s.name, "servings_per_day": s.servings_per_day} for s in db.scalars(_live(Supplement, user_id)) if s.active]
    if supps:
        ctx["supplements"] = supps
        ctx["included"].append("supplement list")
    return ctx
