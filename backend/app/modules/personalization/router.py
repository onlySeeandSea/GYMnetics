from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.nutrition.models import FoodItem
from app.modules.nutrition.router import FoodOut
from app.modules.personalization import service as svc
from app.modules.users.deps import current_user
from app.modules.users.models import User

router = APIRouter(prefix="/personalization", tags=["personalization"])

PREF_KINDS = "^(favorite_food|disliked_food|allergy|restriction|budget|cuisine|available_ingredient|training_style|workout_day|workout_time|meal_time|reminder|units|theme)$"


class SettingsIO(BaseModel):
    enabled: bool
    collect_behavior: bool = True


class PreferenceIn(BaseModel):
    kind: str = Field(pattern=PREF_KINDS)
    value: str = Field(min_length=1, max_length=120)


class PreferenceOut(BaseModel):
    id: int
    kind: str
    value: str
    status: str
    confidence: float


class FeedbackIn(BaseModel):
    item_id: str
    feedback: str = Field(pattern="^(helpful|not_helpful|more_like_this|fewer_like_this|favorite|not_interested)$")
    recommendation_id: int | None = None


@router.get("/settings", response_model=SettingsIO)
def get_settings(user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = svc.get_settings(db, user.id)
    db.commit()
    return SettingsIO(enabled=s.enabled, collect_behavior=s.collect_behavior)


@router.put("/settings", response_model=SettingsIO)
def put_settings(body: SettingsIO, user: User = Depends(current_user), db: Session = Depends(get_db)):
    s = svc.get_settings(db, user.id)
    s.enabled, s.collect_behavior = body.enabled, body.collect_behavior
    db.commit()
    return body


@router.get("/preferences", response_model=list[PreferenceOut])
def list_prefs(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return [PreferenceOut.model_validate(p, from_attributes=True) for p in svc.preferences(db, user.id)]


@router.post("/preferences", response_model=PreferenceOut, status_code=201, summary="Set an explicit preference")
def add_pref(body: PreferenceIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = svc.set_preference(db, user.id, body.kind, body.value, "explicit")
    db.commit()
    return PreferenceOut.model_validate(p, from_attributes=True)


@router.delete("/preferences/{pref_id}", status_code=204)
def delete_pref(pref_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not svc.remove_preference(db, user.id, pref_id):
        raise HTTPException(404, "Preference not found")
    db.commit()


@router.post("/preferences/{pref_id}/confirm", response_model=PreferenceOut)
def confirm_pref(pref_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    p = svc.confirm_preference(db, user.id, pref_id)
    if p is None:
        raise HTTPException(404, "Preference not found")
    db.commit()
    return PreferenceOut.model_validate(p, from_attributes=True)


@router.post("/learn", summary="Run pattern analysis on this user's events")
def learn(user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = svc.learn(db, user.id)
    db.commit()
    return r


@router.post("/reset", status_code=204, summary="Reset learned data (explicit preferences are kept)")
def reset(user: User = Depends(current_user), db: Session = Depends(get_db)):
    svc.reset_learned(db, user.id)
    db.commit()


@router.get("/recommendations/foods")
def recommend(remaining_kcal: float = Query(..., ge=-5000, le=10000), remaining_protein: float = Query(0, ge=-1000, le=1000), remaining_fiber: float = Query(0, ge=-200, le=200),
              limit: int = Query(5, ge=1, le=20), user: User = Depends(current_user), db: Session = Depends(get_db)):
    foods = [FoodOut.of(f).model_dump() for f in db.scalars(select(FoodItem).where((FoodItem.owner_user_id.is_(None)) | (FoodItem.owner_user_id == user.id)))]
    recs = svc.recommend_foods(db, user.id, foods, {"kcal": remaining_kcal, "protein": remaining_protein, "fiber": remaining_fiber}, limit)
    db.commit()
    return recs


@router.post("/feedback", status_code=202)
def feedback(body: FeedbackIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    accepted = svc.add_feedback(db, user.id, body.item_id, body.feedback, body.recommendation_id)
    db.commit()
    return {"accepted": accepted}
