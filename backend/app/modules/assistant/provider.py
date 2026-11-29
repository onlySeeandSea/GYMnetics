"""Model providers for the AI features: Google Gemini (google-genai SDK) or Claude (Anthropic SDK); replaceable in tests."""

from dataclasses import dataclass
from typing import Protocol

import anthropic
import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types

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
    vendor: str  # "google" | "anthropic": who receives the data, shown to the user before they consent

    def reply(self, system: list[dict], messages: list[dict]) -> AssistantReply: ...


VENDOR_NAMES = {"google": "Google (Gemini)", "anthropic": "Anthropic (Claude)"}


REFUSAL_TEXT = "I can't help with that one. If it's about a health concern, a doctor or registered dietitian is the right person to ask."


class ClaudeProvider:
    vendor = "anthropic"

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


try:  # the Google SDK may use httpx or its fork httpx2 for transport
    import httpx2

    _HTTP_ERRORS: tuple[type[Exception], ...] = (httpx.HTTPError, httpx2.HTTPError)
except ImportError:  # pragma: no cover
    _HTTP_ERRORS = (httpx.HTTPError,)

# Gemini finish reasons that mean the model declined (safety filters), as opposed to running out of room.
_GEMINI_BLOCKED = {"SAFETY", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "IMAGE_SAFETY", "IMAGE_PROHIBITED_CONTENT", "RECITATION"}


class GeminiProvider:
    vendor = "google"

    def __init__(self, api_key: str, model: str, effort: str, timeout: float, client=None):
        self.model = model
        self.effort = effort
        self.client = client or genai.Client(api_key=api_key, http_options=genai_types.HttpOptions(
            # Retry brief server errors only. Retrying a 429 would spend more of the free tier's small daily quota.
            timeout=int(timeout * 1000), retry_options=genai_types.HttpRetryOptions(attempts=3, http_status_codes=[408, 500, 502, 503, 504])))

    def thinking(self, effort: str) -> genai_types.ThinkingConfig:
        # Gemini 3 models take a thinking level; "medium" maps to the model's default.
        return genai_types.ThinkingConfig(thinking_level="low" if effort == "low" else "high") if effort != "medium" else None

    def generate(self, contents, **config):
        """One generate_content call; SDK errors become plain AssistantUnavailable messages."""
        try:
            return self.client.models.generate_content(model=self.model, contents=contents,
                                                       config=genai_types.GenerateContentConfig(**config))
        except genai_errors.APIError as e:
            code = e.code or 0
            msg = str(e.message or "")
            if code in (401, 403) or (code == 400 and "API key" in msg):
                raise AssistantUnavailable(503, "The AI service isn't set up correctly on this server (the API key was rejected).") from e
            if code == 404:
                raise AssistantUnavailable(503, "The AI model set on this server isn't available. Check GYMNETICS_GEMINI_MODEL.") from e
            if code == 429:
                if "per day" in msg.lower() or "PerDay" in msg:
                    # Free-tier quotas are per Google project, so this covers every user of this server.
                    raise AssistantUnavailable(429, "Today's free AI allowance for this app is used up. It resets at midnight "
                                                    "Pacific time (4 PM Philippine time, 3 PM during US daylight saving).") from e
                raise AssistantUnavailable(429, "The AI service is busy. Try again in a minute.") from e
            if 400 <= code < 500:
                raise AssistantUnavailable(502, "The AI service couldn't process that request.") from e
            raise AssistantUnavailable(502, "The AI service had a problem. Try again later.") from e
        except _HTTP_ERRORS as e:
            raise AssistantUnavailable(503, "Couldn't reach the AI service. Check the server's internet connection.") from e

    @staticmethod
    def outcome(resp) -> tuple[str, str]:
        """(text, state) where state is "ok", "blocked" or "cut_off"."""
        feedback = getattr(resp, "prompt_feedback", None)
        if feedback is not None and getattr(feedback, "block_reason", None):
            return "", "blocked"
        cands = resp.candidates or []
        reason = getattr(cands[0].finish_reason, "name", str(cands[0].finish_reason or "")) if cands else ""
        parts = (cands[0].content.parts or []) if cands and cands[0].content else []
        text = "".join(p.text for p in parts if getattr(p, "text", None) and not getattr(p, "thought", False)).strip()
        if reason in _GEMINI_BLOCKED or (not cands):
            return text, "blocked"
        if reason == "MAX_TOKENS":
            return text, "cut_off"
        return text, "ok"

    def reply(self, system: list[dict], messages: list[dict]) -> AssistantReply:
        contents = [genai_types.Content(role="model" if m["role"] == "assistant" else "user",
                                        parts=[genai_types.Part(text=m["content"])]) for m in messages]
        resp = self.generate(contents, system_instruction="\n\n".join(b["text"] for b in system),
                             thinking_config=self.thinking(self.effort))
        model = getattr(resp, "model_version", None) or self.model
        text, state = self.outcome(resp)
        if state == "blocked":
            return AssistantReply(text=REFUSAL_TEXT, model=model, refused=True)
        if state == "cut_off" and not text:
            raise AssistantUnavailable(502, "The answer was cut off. Try asking a narrower question.")
        return AssistantReply(text=text or "I don't have an answer for that.", model=model)


def get_gemini() -> GeminiProvider | None:
    s = get_settings()
    if not s.gemini_api_key:
        return None
    return GeminiProvider(s.gemini_api_key, s.gemini_model, s.assistant_effort, s.assistant_timeout_seconds)


def get_claude() -> ClaudeProvider | None:
    """None when no key is configured. Never falls back to other Anthropic credentials on the machine."""
    s = get_settings()
    if not s.anthropic_api_key:
        return None
    return ClaudeProvider(s.anthropic_api_key, s.assistant_model, s.assistant_effort, s.assistant_timeout_seconds)


def get_ai() -> GeminiProvider | ClaudeProvider | None:
    """The configured AI provider. `ai_provider=auto` prefers Gemini (free tier) when its key is set, then Claude."""
    choice = get_settings().ai_provider
    if choice == "gemini":
        return get_gemini()
    if choice == "claude":
        return get_claude()
    if choice == "none":
        return None
    return get_gemini() or get_claude()


def get_provider() -> AssistantProvider | None:
    """The assistant's provider, or None when the assistant is off or no key is configured."""
    return get_ai() if get_settings().assistant_enabled else None
