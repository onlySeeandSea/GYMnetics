import re

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.modules.users.models import User

_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def current_user(x_user_id: str | None = Header(default=None), db: Session = Depends(get_db)) -> User:
    """PROTOTYPE identity: trusts an X-User-Id header. Replace with real auth (JWT/session) in Milestone 2.

    Every user-scoped query filters by this id, so data from one user is never returned to another.
    """
    if not get_settings().allow_dev_user_header:
        raise HTTPException(status_code=401, detail="Authentication is not configured.")
    if not x_user_id or not _ID.match(x_user_id):
        raise HTTPException(status_code=401, detail="Missing or invalid X-User-Id header.")
    user = db.get(User, x_user_id)
    if user is None:
        user = User(id=x_user_id)
        db.add(user)
        db.commit()
    return user
