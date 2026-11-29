"""Columns shared by every record that syncs with the offline-first client."""

from datetime import datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, declared_attr, mapped_column

from app.modules.users.models import utcnow


class SyncMixin:
    """Composite primary key (user_id, id): a client-chosen id can never touch another user's row.

    - `payload`: the full record in the client's shape (what a pull returns).
    - Typed columns on each table hold the fields the server queries or calculates with.
    - `client_updated_at`: last-write-wins conflict resolution.
    - `synced_at`: server time of the last write; pulls use it, so client clock skew can't hide changes.
    - `deleted`: tombstone, so deletions reach the user's other devices.
    """

    @declared_attr
    def user_id(cls) -> Mapped[str]:
        return mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    client_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    deleted: Mapped[bool] = mapped_column(Boolean, default=False)
