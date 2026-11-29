"""Body, hydration, sleep, supplement, recipe, routine and settings records (all sync with the client)."""

from datetime import date

from sqlalchemy import Boolean, Date, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.syncable import SyncMixin


class BodyProfile(SyncMixin, Base):
    """Health data — kept apart from preference data. One row per user (id = 'profile')."""

    __tablename__ = "body_profiles"

    age: Mapped[int] = mapped_column(Integer)
    sex: Mapped[str] = mapped_column(String(10))
    height_cm: Mapped[float] = mapped_column(Float)
    weight_kg: Mapped[float] = mapped_column(Float)
    target_weight_kg: Mapped[float] = mapped_column(Float)
    activity_level: Mapped[str] = mapped_column(String(20))
    goal: Mapped[str] = mapped_column(String(30))
    body_fat_pct: Mapped[float | None] = mapped_column(Float)


class WeightLog(SyncMixin, Base):
    __tablename__ = "weight_logs"

    log_date: Mapped[date] = mapped_column(Date, index=True)
    kg: Mapped[float] = mapped_column(Float)


class BodyMeasurement(SyncMixin, Base):
    __tablename__ = "body_measurements"

    log_date: Mapped[date] = mapped_column(Date, index=True)
    waist_cm: Mapped[float | None] = mapped_column(Float)
    chest_cm: Mapped[float | None] = mapped_column(Float)
    arms_cm: Mapped[float | None] = mapped_column(Float)
    thighs_cm: Mapped[float | None] = mapped_column(Float)
    body_fat_pct: Mapped[float | None] = mapped_column(Float)


class WaterLog(SyncMixin, Base):
    __tablename__ = "water_logs"

    log_date: Mapped[date] = mapped_column(Date, index=True)
    ml: Mapped[int] = mapped_column(Integer)


class SleepLog(SyncMixin, Base):
    """One night, keyed by the date the user woke up."""

    __tablename__ = "sleep_logs"

    log_date: Mapped[date] = mapped_column(Date, index=True)
    bedtime: Mapped[str] = mapped_column(String(5))
    wake_time: Mapped[str] = mapped_column(String(5))
    duration_min: Mapped[int] = mapped_column(Integer)
    quality: Mapped[int | None] = mapped_column(Integer)


class Supplement(SyncMixin, Base):
    __tablename__ = "supplements"

    name: Mapped[str] = mapped_column(String(120))
    brand: Mapped[str] = mapped_column(String(120), default="")
    servings_per_day: Mapped[float] = mapped_column(Float, default=1)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class SupplementLog(SyncMixin, Base):
    __tablename__ = "supplement_logs"

    log_date: Mapped[date] = mapped_column(Date, index=True)
    supplement_id: Mapped[str] = mapped_column(String(80))
    servings: Mapped[float] = mapped_column(Float)


class Recipe(SyncMixin, Base):
    __tablename__ = "recipes"

    name: Mapped[str] = mapped_column(String(200))
    servings: Mapped[float] = mapped_column(Float)


class Routine(SyncMixin, Base):
    __tablename__ = "routines"

    name: Mapped[str] = mapped_column(String(200))


class CustomFood(SyncMixin, Base):
    """User-created foods. Kept per user so ids can't collide with the shared catalogue."""

    __tablename__ = "custom_foods"

    name: Mapped[str] = mapped_column(String(200))


class UserSetting(SyncMixin, Base):
    """Singleton documents: 'personalization' (preference profile) and 'app' (theme, widgets, hydration inputs)."""

    __tablename__ = "user_settings"
