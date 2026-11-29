import re

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import decode_access_token
from app.modules.users.models import User

_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def current_user(
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the caller.

    1. `Authorization: Bearer <token>` from /api/auth/login or /api/auth/register (normal path).
    2. `X-User-Id` header — development and tests only; disabled when GYMNETICS_ENVIRONMENT=production.

    Every user-scoped query filters by the returned user's id.
    """
    if authorization:
        scheme, _, token = authorization.partition(" ")
        claims = decode_access_token(token) if scheme.lower() == "bearer" else None
        user = db.get(User, claims[0]) if claims else None
        if user is None or claims[1] != (user.token_version or 0):
            raise HTTPException(status_code=401, detail="Invalid or expired token.", headers={"WWW-Authenticate": "Bearer"})
        return user
    if x_user_id and get_settings().dev_header_enabled:
        if not _ID.match(x_user_id):
            raise HTTPException(status_code=401, detail="Invalid X-User-Id header.")
        user = db.get(User, x_user_id)
        if user is None:
            user = User(id=x_user_id)
            db.add(user)
            db.commit()
        return user
    raise HTTPException(status_code=401, detail="Not authenticated.", headers={"WWW-Authenticate": "Bearer"})


def optional_user(
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User | None:
    """Like current_user, but None when the request carries no credentials (bad credentials still fail)."""
    if not authorization and not x_user_id:
        return None
    return current_user(authorization, x_user_id, db)
