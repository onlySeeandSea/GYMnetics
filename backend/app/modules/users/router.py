from fastapi import APIRouter, Depends
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.nutrition.models import FoodItem, FoodLog
from app.modules.personalization import models as pm
from app.modules.users.deps import current_user
from app.modules.users.models import User
from app.modules.workouts.models import WorkoutSession
from app.modules.tracking import models as tm

router = APIRouter(prefix="/me", tags=["account"])

USER_TABLES = [FoodLog, WorkoutSession, tm.BodyProfile, tm.WeightLog, tm.BodyMeasurement, tm.WaterLog, tm.SleepLog, tm.Supplement, tm.SupplementLog,
               tm.Recipe, tm.Routine, tm.CustomFood, tm.UserSetting, pm.RecommendationFeedback, pm.RecommendationHistory, pm.RoutinePattern,
               pm.UserBehaviorEvent, pm.UserPreferenceHistory, pm.UserPreference, pm.PersonalizationSettings]


def _rows(db: Session, model, user_id: str) -> list[dict]:
    out = []
    for r in db.scalars(select(model).where(model.user_id == user_id)):
        row = {}
        for c in r.__table__.columns:
            v = getattr(r, c.name)
            if c.name in ("password_hash",):
                continue
            row[c.name] = v.isoformat() if hasattr(v, "isoformat") else v
        out.append(row)
    return out


@router.get("/export", summary="Export all of this user's data")
def export(user: User = Depends(current_user), db: Session = Depends(get_db)):
    data = {m.__tablename__: _rows(db, m, user.id) for m in USER_TABLES}
    data["custom_foods"] = [{"id": f.id, "name": f.name} for f in db.scalars(select(FoodItem).where(FoodItem.owner_user_id == user.id))]
    return {"user_id": user.id, "email": user.email, "data": data}


@router.delete("", status_code=204, summary="Delete the account and all associated data")
def delete_me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    for m in USER_TABLES:
        db.execute(delete(m).where(m.user_id == user.id))
    db.execute(delete(FoodItem).where(FoodItem.owner_user_id == user.id))
    db.delete(user)
    db.commit()
