from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.modules.sync.service import _aware, apply_changes, pull
from app.modules.users.deps import current_user
from app.modules.users.models import User

router = APIRouter(prefix="/sync", tags=["sync"])


class DeleteIn(BaseModel):
    collection: str
    id: str
    deletedAt: str | None = None


class SyncIn(BaseModel):
    since: datetime | None = Field(default=None, description="server_time returned by the previous sync; null for a full pull")
    changes: dict[str, list[dict]] = Field(default_factory=dict)
    deletes: list[DeleteIn] = Field(default_factory=list)


class SyncOut(BaseModel):
    server_time: datetime
    changes: dict[str, list[dict]]
    deletes: list[dict]
    rejected: list[dict]


@router.post("", response_model=SyncOut, summary="Push local changes and pull server changes")
def sync(body: SyncIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    total = sum(len(v) for v in body.changes.values()) + len(body.deletes)
    if total > get_settings().sync_max_records:
        raise HTTPException(413, f"Too many records in one sync (max {get_settings().sync_max_records}).")
    now = datetime.now(timezone.utc)
    rejected, conflicts = apply_changes(db, user.id, body.changes, [d.model_dump() for d in body.deletes], now)
    db.commit()
    since = _aware(body.since) if body.since else None
    changes, deletes = pull(db, user.id, since)
    for c in conflicts:
        lst = changes.setdefault(c["collection"], [])
        if not any(r.get("id") == c["record"].get("id") for r in lst):
            lst.append(c["record"])
    return SyncOut(server_time=now, changes=changes, deletes=deletes, rejected=rejected)
