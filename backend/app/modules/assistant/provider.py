"""Model provider for the assistant. Claude through the official Anthropic SDK; replaceable in tests."""

from dataclasses import dataclass
from typing import Protocol

import anthropic

from app.core.config import get_settings


@dataclass
class AssistantReply:
    text: str
    model: str
    refused: bool = False


class AssistantUnavailable(Exception):
    """The provider couldn't answer. `status` is the HTTP status to return; `message` is safe to show."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class AssistantProvider(Protocol):
    model: str

    def reply(self, system: list[dict], messages: list[dict]) -> AssistantReply: ...


REFUSAL_TEXT = "I can't help with that one. If it's about a health concern, a doctor or registered dietitian is the right person to ask."


class ClaudeProvider:
    def __init__(self, api_key: str, model: str, effort: str, timeout: float):
        self.model = model
        self.effort = effort
        self.client = anthropic.Anthropic(api_key=api_key, timeout=timeout, max_retries=2)

    def _create(self, **kwargs):
        """One Messages API call with GYMnetics defaults; SDK errors become plain AssistantUnavailable messages."""
        try:
            return self.client.beta.messages.create(
                model=self.model,
                max_tokens=16000,
                # If a safety classifier declines, the API retries on a suitable fallback model in the same call.
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                **kwargs,
            )
        except anthropic.AuthenticationError as e:
            raise AssistantUnavailable(503, "The AI service isn't set up correctly on this server (the API key was rejected).") from e
        except anthropic.PermissionDeniedError as e:
            raise AssistantUnavailable(503, "The AI service's API key isn't allowed to use this model.") from e
        except anthropic.RateLimitError as e:
            raise AssistantUnavailable(429, "The AI service is busy right now. Try again in a minute.") from e
        except anthropic.BadRequestError as e:
            raise AssistantUnavailable(502, "The AI service couldn't process that request.") from e
        except anthropic.APIStatusError as e:
            raise AssistantUnavailable(502, "The AI service had a problem. Try again later.") from e
        except anthropic.APIConnectionError as e:
            raise AssistantUnavailable(503, "Couldn't reach the AI service. Check the server's internet connection.") from e

    def reply(self, system: list[dict], messages: list[dict]) -> AssistantReply:
        resp = self._create(system=system, messages=messages, output_config={"effort": self.effort}, cache_control={"type": "ephemeral"})
        if resp.stop_reason == "refusal":
            return AssistantReply(text=REFUSAL_TEXT, model=resp.model, refused=True)
        text = "".join(b.text for b in resp.content if b.type == "text").strip()
        if resp.stop_reason == "max_tokens" and not text:
            raise AssistantUnavailable(502, "The answer was cut off. Try asking a narrower question.")
        return AssistantReply(text=text or "I don't have an answer for that.", model=resp.model)


def get_claude() -> ClaudeProvider | None:
    """None when no key is configured. Never falls back to other Anthropic credentials on the machine."""
    s = get_settings()
    if not s.anthropic_api_key:
        return None
    return ClaudeProvider(s.anthropic_api_key, s.assistant_model, s.assistant_effort, s.assistant_timeout_seconds)


def get_provider() -> AssistantProvider | None:
    """The assistant's provider, or None when the assistant is off or no key is configured."""
    return get_claude() if get_settings().assistant_enabled else None
