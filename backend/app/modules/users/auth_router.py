import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import burn_password_check, create_access_token, hash_password, verify_password
from app.modules.users.deps import current_user
from app.modules.users.models import User

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(default="", max_length=120)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: str
    email: str | None
    display_name: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


def _out(u: User) -> UserOut:
    return UserOut(id=u.id, email=u.email, display_name=u.display_name)


def _token(u: User) -> TokenOut:
    return TokenOut(access_token=create_access_token(u.id, u.token_version or 0), user=_out(u))


def client_ip(request: Request) -> str:
    """Caller's address. X-Forwarded-For is only trusted when GYMNETICS_TRUST_PROXY_HEADERS=true (behind your own proxy)."""
    if get_settings().trust_proxy_headers:
        fwd = request.headers.get("x-forwarded-for")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _too_many(seconds: int) -> HTTPException:
    minutes = max(1, round(seconds / 60))
    return HTTPException(429, f"Too many attempts. Try again in about {minutes} minute{'s' if minutes != 1 else ''}.",
                         headers={"Retry-After": str(seconds)})


@router.post("/register", response_model=TokenOut, status_code=201, summary="Create an account")
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    if wait := ratelimit.registrations_by_ip.retry_after(ip):
        raise _too_many(wait)
    ratelimit.registrations_by_ip.hit(ip)
    email = body.email.lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(409, "An account with this email already exists.")
    user = User(id=uuid.uuid4().hex, email=email, password_hash=hash_password(body.password), display_name=body.display_name.strip())
    db.add(user)
    db.commit()
    return _token(user)


@router.post("/login", response_model=TokenOut, summary="Sign in with email and password")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    email, ip = body.email.lower(), client_ip(request)
    wait = max(ratelimit.login_failures_by_email.retry_after(email), ratelimit.login_failures_by_ip.retry_after(ip))
    if wait:
        raise _too_many(wait)
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not user.password_hash:
        burn_password_check(body.password)  # same timing as a wrong password
        ok = False
    else:
        ok = verify_password(body.password, user.password_hash)
    if not ok:
        ratelimit.login_failures_by_email.hit(email)
        ratelimit.login_failures_by_ip.hit(ip)
        raise HTTPException(401, "Incorrect email or password.")
    ratelimit.login_failures_by_email.reset(email)
    return _token(user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return _out(user)


@router.post("/change-password", response_model=TokenOut, summary="Change password and sign out every other device")
def change_password(body: ChangePasswordIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)):
    key = f"pw:{user.id}"
    if wait := ratelimit.login_failures_by_email.retry_after(key):
        raise _too_many(wait)
    if not user.password_hash or not verify_password(body.current_password, user.password_hash):
        ratelimit.login_failures_by_email.hit(key)
        raise HTTPException(400, "Your current password is incorrect.")
    if body.new_password == body.current_password:
        raise HTTPException(400, "Choose a password different from your current one.")
    user.password_hash = hash_password(body.new_password)
    user.password_changed_at = datetime.now(timezone.utc)
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    ratelimit.login_failures_by_email.reset(key)
    return _token(user)


@router.post("/sign-out-others", response_model=TokenOut, summary="Sign out every other device; this device gets a new token")
def sign_out_others(user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.token_version = (user.token_version or 0) + 1
    db.commit()
    return _token(user)
