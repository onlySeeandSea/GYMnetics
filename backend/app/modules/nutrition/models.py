from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.syncable import SyncMixin


class FoodItem(Base):
    """A food record. Nutrients are stored per 100 g as JSON; missing keys/null = unknown (not zero)."""

    __tablename__ = "food_items"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), index=True)
    local_name: Mapped[str | None] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(40))
    nutrients_per_100g: Mapped[dict] = mapped_column(JSON)
    servings: Mapped[list] = mapped_column(JSON, default=list)
    allergens: Mapped[list] = mapped_column(JSON, default=list)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    cost_tier: Mapped[str] = mapped_column(String(10), default="medium")
    barcode: Mapped[str | None] = mapped_column(String(32), index=True)
    # Source attribution and verification tracking
    source: Mapped[str] = mapped_column(String(40))  # illustrative | usda_fdc | open_food_facts | fnri | user
    source_ref: Mapped[str | None] = mapped_column(String(120))
    source_label: Mapped[str] = mapped_column(String(300))
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # When the record was last fetched from an external database (cache freshness). Not a verification date.
    retrieved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    owner_user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), index=True)  # null = shared catalogue


class FoodLog(SyncMixin, Base):
    __tablename__ = "food_logs"
    __table_args__ = (Index("ix_food_logs_user_date", "user_id", "log_date"),)

    log_date: Mapped[date] = mapped_column(Date)
    meal: Mapped[str] = mapped_column(String(20))
    food_id: Mapped[str] = mapped_column(String(120))
    food_name: Mapped[str] = mapped_column(String(200))
    grams: Mapped[float] = mapped_column(Float)
    # Snapshot at log time — later edits to the food record don't rewrite history.
    nutrients: Mapped[dict] = mapped_column(JSON)
    source_label: Mapped[str] = mapped_column(String(300))
