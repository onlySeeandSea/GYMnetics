import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.personalization.service import record_event
from app.modules.users.deps import current_user
from app.modules.users.models import User
from app.modules.workouts.models import WorkoutSession
from app.modules.sync.service import workout_exercises_to_client
from app.modules.workouts.service import session_volume

router = APIRouter(prefix="/workouts", tags=["workouts"])


class SetIn(BaseModel):
    reps: int = Field(ge=0, le=1000)
    weight_kg: float = Field(default=0, ge=0, le=1000)
    duration_sec: int | None = Field(default=None, ge=0, le=36000)
    rir: float | None = Field(default=None, ge=0, le=10)
    rpe: float | None = Field(default=None, ge=0, le=10)
    warmup: bool = False
    completed: bool = True


class ExerciseIn(BaseModel):
    exercise_id: str
    load_type: Literal["weighted", "bodyweight", "assisted", "weighted_bodyweight", "timed"]
    sets: list[SetIn] = Field(min_length=1)


class SessionIn(BaseModel):
    performed_at: datetime
    name: str = Field(min_length=1, max_length=120)
    mode: Literal["hypertrophy", "strength", "calisthenics"]
    duration_min: int = Field(ge=1, le=600)
    bodyweight_kg: float = Field(ge=30, le=300)
    exercises: list[ExerciseIn] = Field(min_length=1)


class SessionOut(SessionIn):
    id: str
    volume_kg: float


@router.post("", response_model=SessionOut, status_code=201)
def create(body: SessionIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    ex = [e.model_dump() for e in body.exercises]
    now = datetime.now(timezone.utc)
    rid = uuid.uuid4().hex
    row = WorkoutSession(user_id=user.id, id=rid, performed_at=body.performed_at, name=body.name, mode=body.mode, duration_min=body.duration_min,
                         bodyweight_kg=body.bodyweight_kg, exercises=ex, volume_kg=session_volume(ex, body.bodyweight_kg), client_updated_at=now, synced_at=now)
    row.payload = {"id": rid, "date": body.performed_at.isoformat(), "name": body.name, "mode": body.mode, "durationMin": body.duration_min,
                   "bodyweightKg": body.bodyweight_kg, "exercises": workout_exercises_to_client(ex), "updatedAt": now.isoformat()}
    db.add(row)
    record_event(db, user.id, "workout_completed", {"mode": body.mode, "name": body.name})
    db.commit()
    db.refresh(row)
    return SessionOut.model_validate(row, from_attributes=True)


@router.get("", response_model=list[SessionOut])
def list_sessions(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(WorkoutSession).where(WorkoutSession.user_id == user.id, WorkoutSession.deleted.is_(False)).order_by(WorkoutSession.performed_at.desc()).limit(200))
    return [SessionOut.model_validate(r, from_attributes=True) for r in rows]


@router.delete("/{session_id}", status_code=204)
def delete(session_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(WorkoutSession, {"user_id": user.id, "id": session_id})
    if not row or row.deleted:
        raise HTTPException(404, "Session not found")
    now = datetime.now(timezone.utc)
    row.deleted, row.client_updated_at, row.synced_at = True, now, now
    db.commit()
