"""AI assistant: answers questions about the user's own training and nutrition, grounded in their synced data.

Off until the server has a Gemini or Anthropic API key. The client must send `consent: true`, given on the device after it
explained what is sent. Conversations aren't stored on the server.
"""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.usage import DailyCounter
from app.modules.assistant.context import build_context
from app.modules.assistant.prompt import SYSTEM_PROMPT, data_block
from app.modules.assistant.provider import VENDOR_NAMES, AssistantProvider, AssistantUnavailable, get_provider
from app.modules.users.deps import current_user
from app.modules.users.models import User

router = APIRouter(prefix="/assistant", tags=["assistant"])

MAX_TURNS = 20
MAX_CHARS = 2000


daily = DailyCounter()


def _today() -> datetime:
    return datetime.now(timezone.utc)


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_CHARS)


class ChatRequest(BaseModel):
    messages: list[Turn] = Field(min_length=1, max_length=MAX_TURNS)
    consent: bool = False


class ChatResponse(BaseModel):
    reply: str
    refused: bool
    model: str
    data_used: list[str]
    remaining_today: int | None


def _remaining(user_id: str, day: str) -> int | None:
    limit = get_settings().assistant_daily_limit
    return max(limit - daily.used(user_id, day), 0) if limit else None


@router.get("/status", summary="Whether the assistant is available, and how many messages are left today")
def status(user: User = Depends(current_user), provider: AssistantProvider | None = Depends(get_provider)):
    day = _today().date().isoformat()
    return {"enabled": provider is not None, "model": provider.model if provider else None,
            "provider": provider.vendor if provider else None,
            "daily_limit": get_settings().assistant_daily_limit or None, "remaining_today": _remaining(user.id, day)}


@router.post("/chat", response_model=ChatResponse, summary="Ask the assistant (uses your synced data)")
def chat(body: ChatRequest, user: User = Depends(current_user), db: Session = Depends(get_db),
         provider: AssistantProvider | None = Depends(get_provider)):
    if provider is None:
        raise HTTPException(503, "The assistant isn't set up on this server yet.")
    if not body.consent:
        raise HTTPException(400, f"Turn on the assistant on this device first. It sends your logged data to {VENDOR_NAMES[provider.vendor]} to answer.")
    turns = body.messages
    if turns[0].role != "user" or turns[-1].role != "user" or any(a.role == b.role for a, b in zip(turns, turns[1:])):
        raise HTTPException(422, "Messages must alternate, starting and ending with the user.")

    now = _today()
    day = now.date().isoformat()
    if not daily.take(user.id, day, get_settings().assistant_daily_limit):
        raise HTTPException(429, "You've used today's assistant messages. They reset at 8 AM Philippine time (midnight UTC).")

    context = build_context(db, user.id, now.date())
    system = [{"type": "text", "text": SYSTEM_PROMPT}, {"type": "text", "text": data_block(context)}]
    try:
        reply = provider.reply(system, [t.model_dump() for t in turns])
    except AssistantUnavailable as e:
        daily.give_back(user.id, day)
        raise HTTPException(e.status, e.message) from e
    return ChatResponse(reply=reply.text, refused=reply.refused, model=reply.model, data_used=context["included"],
                        remaining_today=_remaining(user.id, day))
