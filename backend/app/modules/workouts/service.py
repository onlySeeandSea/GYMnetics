"""Workout calculations. Mirrors frontend/src/domain/workout.ts."""

BODYWEIGHT_FACTOR = {"push-up": 0.64, "pull-up": 1, "chin-up": 1, "dip": 0.95, "bodyweight-squat": 0.7, "muscle-up": 1, "pistol-squat": 0.85, "inverted-row": 0.6, "pike-push-up": 0.7}


def effective_load(exercise_id: str, load_type: str, weight_kg: float, bodyweight_kg: float) -> float:
    bw = BODYWEIGHT_FACTOR.get(exercise_id, 1) * bodyweight_kg
    return {
        "weighted": weight_kg,
        "bodyweight": bw,
        "weighted_bodyweight": bw + weight_kg,
        "assisted": max(bw - weight_kg, 0),
        "timed": 0,
    }[load_type]


def session_volume(exercises: list[dict], bodyweight_kg: float) -> float:
    total = 0.0
    for e in exercises:
        for s in e["sets"]:
            if s.get("completed", True) and not s.get("warmup"):
                total += effective_load(e["exercise_id"], e["load_type"], s.get("weight_kg", 0), bodyweight_kg) * s.get("reps", 0)
    return total


def estimate_1rm(weight_kg: float, reps: int) -> float:
    if reps <= 0 or weight_kg <= 0:
        return 0.0
    return weight_kg if reps == 1 else weight_kg * (1 + reps / 30)
