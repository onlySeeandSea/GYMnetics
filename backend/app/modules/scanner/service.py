"""Food recognition service boundary.

A recognizer says what foods are in a photo and roughly how much of each. It never supplies nutrient values: the app
matches each item to a food record, the user confirms the match and portion, and nutrients come from that record.
"""

import base64
import json
from dataclasses import dataclass, field
from typing import Protocol

from app.core.config import get_settings
from app.modules.assistant.provider import AssistantUnavailable, ClaudeProvider, GeminiProvider, get_ai
from google.genai import types as genai_types


@dataclass
class Candidate:
    food_id: str
    label: str
    confidence: float
    estimated_grams: float | None = None


@dataclass
class RecognizedItem:
    """One food the model sees, by name. Matched to food records by the app, not here."""

    name: str
    local_name: str
    estimated_grams: float | None
    confidence: float
    note: str = ""


@dataclass
class RecognitionResult:
    model_name: str | None
    model_connected: bool
    candidates: list[Candidate] = field(default_factory=list)
    message: str = ""
    items: list[RecognizedItem] = field(default_factory=list)
    is_food: bool | None = None


class FoodRecognizer(Protocol):
    model_name: str | None

    def recognize(self, image_bytes: bytes, content_type: str) -> RecognitionResult: ...


class NoModelRecognizer:
    """Honest placeholder: returns no candidates rather than fabricated ones."""

    model_name = None
    vendor = None

    def recognize(self, image_bytes: bytes, content_type: str) -> RecognitionResult:
        return RecognitionResult(
            model_name=None,
            model_connected=False,
            candidates=[],
            message="No food recognition model is connected yet. Identify the foods in your photo manually.",
        )


RECOGNITION_PROMPT = """You identify foods in meal photos for GYMnetics, a nutrition tracker used mostly in the \
Philippines. List each distinct food or dish you can see on the plate or in the bowl (rice, ulam, sides, drinks).

For each item give:
- name: a plain English name a food database would use (for example "white rice, cooked", "chicken adobo", \
"fried tilapia"). Name the dish, not each ingredient, when it's a mixed dish.
- local_name: the Filipino or local name if there is a common one, otherwise an empty string.
- estimated_grams: your best estimate of the edible weight shown, using plate size, utensils and hands for scale. \
Round to 5 g.
- confidence: 0 to 1, how sure you are of the identification.
- note: anything that changes the nutrition but can't be seen or is uncertain (cooking oil, sauce, breading, sugar in \
a drink, part of the plate hidden). Empty string if nothing.

If the photo has no food, set is_food to false and return no items. Don't list items you can't see. Never give \
calories or nutrients: the app looks those up from food records. photo_note is one short sentence about the photo as \
a whole (for example "Portions are hard to judge without a reference object."), or an empty string."""

SCHEMA = {
    "type": "object",
    "properties": {
        "is_food": {"type": "boolean"},
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "local_name": {"type": "string"},
                    "estimated_grams": {"type": "number"},
                    "confidence": {"type": "number"},
                    "note": {"type": "string"},
                },
                "required": ["name", "local_name", "estimated_grams", "confidence", "note"],
                "additionalProperties": False,
            },
        },
        "photo_note": {"type": "string"},
    },
    "required": ["is_food", "items", "photo_note"],
    "additionalProperties": False,
}

MEDIA_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_ITEMS = 12


def _clamp(v, lo: float, hi: float) -> float:
    return max(lo, min(hi, float(v)))


def parse_recognition(text: str, model: str) -> RecognitionResult:
    """Turn the model's JSON into a result, clamping values so a bad estimate can't break the app."""
    data = json.loads(text)
    items = []
    for raw in data.get("items") or []:
        name = str(raw.get("name", "")).strip()[:120]
        if not name:
            continue
        if len(items) == MAX_ITEMS:
            break
        grams = raw.get("estimated_grams")
        grams = round(_clamp(grams, 1, 2000)) if isinstance(grams, (int, float)) and grams > 0 else None
        items.append(RecognizedItem(name=name, local_name=str(raw.get("local_name", "")).strip()[:120], estimated_grams=grams,
                                    confidence=round(_clamp(raw.get("confidence", 0) or 0, 0, 1), 2), note=str(raw.get("note", "")).strip()[:300]))
    is_food = bool(data.get("is_food")) and bool(items)
    note = str(data.get("photo_note", "")).strip()[:300]
    if not is_food:
        message = "No food was recognised in this photo. Try a clearer, top-down photo, or add the foods yourself."
    else:
        message = "These are guesses from the photo. Match each one to a food record and check the portion before logging."
    if note:
        message = f"{message} {note}"
    return RecognitionResult(model_name=model, model_connected=True, items=items, is_food=is_food, message=message)


def _json_schema_for_gemini(schema: dict) -> dict:
    """Gemini's response schema doesn't take additionalProperties; the rest is the same JSON Schema."""
    if isinstance(schema, dict):
        return {k: _json_schema_for_gemini(v) for k, v in schema.items() if k != "additionalProperties"}
    return schema


class ClaudeRecognizer:
    vendor = "anthropic"

    def __init__(self, claude: ClaudeProvider):
        self.claude = claude
        self.model_name = claude.model

    def ask(self, system: str, image_bytes: bytes, content_type: str, schema: dict, question: str) -> tuple[str, str, bool]:
        """One image question with a JSON answer: (text, model, blocked)."""
        if content_type not in MEDIA_TYPES:
            raise AssistantUnavailable(415, "Use a JPEG, PNG, WebP or GIF photo.")
        resp = self.claude._create(
            system=system,
            messages=[{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": content_type, "data": base64.standard_b64encode(image_bytes).decode()}},
                {"type": "text", "text": question},
            ]}],
            output_config={"effort": get_settings().scanner_effort, "format": {"type": "json_schema", "schema": schema}},
        )
        if resp.stop_reason == "refusal":
            return "", resp.model, True
        return next((b.text for b in resp.content if b.type == "text"), ""), resp.model, False

    def recognize(self, image_bytes: bytes, content_type: str) -> RecognitionResult:
        return _recognize(self, image_bytes, content_type)

    def read_label(self, image_bytes: bytes, content_type: str) -> "LabelResult":
        return _read_label(self, image_bytes, content_type)


class GeminiRecognizer:
    vendor = "google"

    def __init__(self, gemini: GeminiProvider):
        self.gemini = gemini
        self.model_name = gemini.model

    def ask(self, system: str, image_bytes: bytes, content_type: str, schema: dict, question: str) -> tuple[str, str, bool]:
        if content_type not in MEDIA_TYPES:
            raise AssistantUnavailable(415, "Use a JPEG, PNG, WebP or GIF photo.")
        resp = self.gemini.generate(
            [genai_types.Part.from_bytes(data=image_bytes, mime_type=content_type), question],
            system_instruction=system, response_mime_type="application/json",
            response_json_schema=_json_schema_for_gemini(schema), thinking_config=self.gemini.thinking(get_settings().scanner_effort))
        model = getattr(resp, "model_version", None) or self.model_name
        text, state = self.gemini.outcome(resp)
        return text, model, state == "blocked"

    def recognize(self, image_bytes: bytes, content_type: str) -> RecognitionResult:
        return _recognize(self, image_bytes, content_type)

    def read_label(self, image_bytes: bytes, content_type: str) -> "LabelResult":
        return _read_label(self, image_bytes, content_type)


def _recognize(rec, image_bytes: bytes, content_type: str) -> RecognitionResult:
    text, model, blocked = rec.ask(RECOGNITION_PROMPT, image_bytes, content_type, SCHEMA, "Identify the foods in this photo.")
    if blocked:
        return RecognitionResult(model_name=model, model_connected=True, is_food=False,
                                 message="This photo couldn't be analysed. Add the foods yourself.")
    try:
        return parse_recognition(text, model)
    except (ValueError, TypeError, AttributeError) as e:
        raise AssistantUnavailable(502, "The photo analysis came back incomplete. Try again.") from e


# ---- Nutrition label reading: transcription of printed values, never estimation ----

LABEL_PROMPT = """You read nutrition labels (Nutrition Facts panels) from photos for GYMnetics, a nutrition tracker. Transcribe the values exactly as printed for ONE serving. Never estimate, calculate or guess a value: if a value isn't printed, isn't legible, or is cut off, return null for it. If the label only shows values per 100 g or 100 ml, return those and set serving_size_g to 100.

- product_name: the product name if it is visible on the photo, otherwise an empty string.
- serving_size_g: the serving size in grams (or millilitres for drinks) as printed, or null.
- kcal: energy in kilocalories. If only kilojoules are printed, return null (the app won't convert).
- protein, carbs (total carbohydrate), fat (total fat), fiber (dietary fiber), sugar (total sugars), saturated_fat: grams.
- sodium_mg: sodium in milligrams.
- is_label: false if the photo isn't a nutrition label; then return null for every value.
- note: one short sentence about anything uncertain (blurry digits, two columns, values per 100 g), or an empty string."""

_NUM = {"type": ["number", "null"]}
LABEL_FIELDS = ("kcal", "protein", "carbs", "fat", "fiber", "sugar", "saturated_fat", "sodium_mg")
LABEL_SCHEMA = {
    "type": "object",
    "properties": {
        "is_label": {"type": "boolean"},
        "product_name": {"type": "string"},
        "serving_size_g": _NUM,
        **{k: _NUM for k in LABEL_FIELDS},
        "note": {"type": "string"},
    },
    "required": ["is_label", "product_name", "serving_size_g", *LABEL_FIELDS, "note"],
    "additionalProperties": False,
}


@dataclass
class LabelResult:
    model_name: str | None
    is_label: bool
    product_name: str = ""
    serving_size_g: float | None = None
    per_serving: dict = field(default_factory=dict)
    message: str = ""


def parse_label(text: str, model: str) -> LabelResult:
    data = json.loads(text)

    def num(v, hi):
        return round(float(v), 1) if isinstance(v, (int, float)) and 0 <= v <= hi else None

    per = {k: num(data.get(k), 20000 if k == "sodium_mg" else 5000) for k in LABEL_FIELDS}
    serving = num(data.get("serving_size_g"), 5000)
    is_label = bool(data.get("is_label")) and any(v is not None for v in per.values())
    note = str(data.get("note", "")).strip()[:300]
    if not is_label:
        message = "No nutrition label was found. Try a sharp, straight-on photo of the Nutrition Facts panel."
        per = {k: None for k in LABEL_FIELDS}
    else:
        message = "Read from the label by AI. Check every number against the package before saving."
    if note:
        message = f"{message} {note}"
    return LabelResult(model_name=model, is_label=is_label, product_name=str(data.get("product_name", "")).strip()[:120] if is_label else "",
                       serving_size_g=serving if is_label and serving and serving > 0 else None, per_serving=per, message=message)


def _read_label(rec, image_bytes: bytes, content_type: str) -> LabelResult:
    text, model, blocked = rec.ask(LABEL_PROMPT, image_bytes, content_type, LABEL_SCHEMA, "Read the nutrition label in this photo.")
    if blocked:
        return LabelResult(model_name=model, is_label=False, per_serving={k: None for k in LABEL_FIELDS},
                           message="This photo couldn't be read. Type the values from the label instead.")
    try:
        return parse_label(text, model)
    except (ValueError, TypeError, AttributeError) as e:
        raise AssistantUnavailable(502, "The label reading came back incomplete. Try again.") from e


def get_recognizer() -> FoodRecognizer:
    ai = get_ai()
    if isinstance(ai, GeminiProvider):
        return GeminiRecognizer(ai)
    if isinstance(ai, ClaudeProvider):
        return ClaudeRecognizer(ai)
    return NoModelRecognizer()
