from dataclasses import asdict
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.core.config import get_settings
from app.core.usage import DailyCounter
from app.modules.assistant.provider import VENDOR_NAMES, AssistantUnavailable
from app.modules.scanner.service import FoodRecognizer, NoModelRecognizer, get_recognizer
from app.modules.users.deps import optional_user
from app.modules.users.models import User

router = APIRouter(prefix="/scanner", tags=["scanner"])
MAX_BYTES = 15 * 1024 * 1024
daily = DailyCounter()


def _day() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def _remaining(user: User | None) -> int | None:
    limit = get_settings().scanner_daily_limit
    return max(limit - daily.used(user.id, _day()), 0) if (limit and user) else None


@router.get("/status", summary="Whether photo recognition is connected, and how many photos are left today")
def status(user: User | None = Depends(optional_user), recognizer: FoodRecognizer = Depends(get_recognizer)):
    connected = not isinstance(recognizer, NoModelRecognizer)
    return {"model_connected": connected, "model_name": recognizer.model_name,
            "provider": getattr(recognizer, "vendor", None), "requires_sign_in": connected,
            "daily_limit": get_settings().scanner_daily_limit or None, "remaining_today": _remaining(user)}


@router.post("/recognize", summary="Identify foods in a photo (names and estimated grams; never nutrients)")
async def recognize(image: UploadFile = File(...), consent: bool = Form(False), user: User | None = Depends(optional_user),
                    recognizer: FoodRecognizer = Depends(get_recognizer)):
    if not (image.content_type or "").startswith("image/"):
        raise HTTPException(415, "Upload an image file.")
    data = await image.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image is larger than 15 MB.")
    if isinstance(recognizer, NoModelRecognizer):
        return asdict(recognizer.recognize(data, image.content_type or ""))

    # A connected model is a third-party service (paid, or a free tier that may use the data): account, consent and a daily limit.
    if user is None:
        raise HTTPException(401, "Sign in to use photo recognition.")
    if not consent:
        vendor = VENDOR_NAMES.get(getattr(recognizer, "vendor", ""), "the AI service")
        raise HTTPException(400, f"Allow photo recognition on this device first. The photo is sent to {vendor} to identify the foods.")
    day = _day()
    if not daily.take(user.id, day, get_settings().scanner_daily_limit):
        raise HTTPException(429, "You've used today's photo scans. They reset at 8 AM Philippine time (midnight UTC).")
    try:
        # Processed in memory and not stored.
        result = recognizer.recognize(data, image.content_type or "")
    except AssistantUnavailable as e:
        daily.give_back(user.id, day)
        raise HTTPException(e.status, e.message) from e
    return {**asdict(result), "remaining_today": _remaining(user)}


@router.post("/label", summary="Read a nutrition label photo (values as printed, per serving; never estimated)")
async def read_label(image: UploadFile = File(...), consent: bool = Form(False), user: User | None = Depends(optional_user),
                     recognizer: FoodRecognizer = Depends(get_recognizer)):
    if isinstance(recognizer, NoModelRecognizer):
        raise HTTPException(503, "Label reading needs an AI key on the server. Type the values from the label instead.")
    if not (image.content_type or "").startswith("image/"):
        raise HTTPException(415, "Upload an image file.")
    data = await image.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Image is larger than 15 MB.")
    if user is None:
        raise HTTPException(401, "Sign in to use label reading.")
    if not consent:
        vendor = VENDOR_NAMES.get(getattr(recognizer, "vendor", ""), "the AI service")
        raise HTTPException(400, f"Allow photo recognition on this device first. The photo is sent to {vendor} to read the label.")
    day = _day()
    # Shares the daily photo allowance with meal scans.
    if not daily.take(user.id, day, get_settings().scanner_daily_limit):
        raise HTTPException(429, "You've used today's photo scans. They reset at 8 AM Philippine time (midnight UTC).")
    try:
        result = recognizer.read_label(data, image.content_type or "")
    except AssistantUnavailable as e:
        daily.give_back(user.id, day)
        raise HTTPException(e.status, e.message) from e
    return {**asdict(result), "remaining_today": _remaining(user)}
