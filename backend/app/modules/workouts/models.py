from datetime import datetime

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class WorkoutSession(Base):
    __tablename__ = "workout_sessions"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    performed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    name: Mapped[str] = mapped_column(String(120))
    mode: Mapped[str] = mapped_column(String(20))  # hypertrophy | strength | calisthenics
    duration_min: Mapped[int] = mapped_column(Integer)
    bodyweight_kg: Mapped[float] = mapped_column(Float)
    # [{exercise_id, load_type, sets: [{reps, weight_kg, duration_sec, rir, rpe, warmup, completed}]}]
    exercises: Mapped[list] = mapped_column(JSON)
    volume_kg: Mapped[float] = mapped_column(Float, default=0)
