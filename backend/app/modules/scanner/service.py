"""Food recognition service boundary.

Computer vision returns candidate food IDs only; nutrients come from the nutrition service.
No model is connected in this MVP. Implement `FoodRecognizer` (e.g. a PyTorch image classifier
fine-tuned on Food-101 + Filipino dishes) and register it in `get_recognizer()`.
"""

from dataclasses import dataclass, field
from typing import Protocol


@dataclass
class Candidate:
    food_id: str
    label: str
    confidence: float
    estimated_grams: float | None = None


@dataclass
class RecognitionResult:
    model_name: str | None
    model_connected: bool
    candidates: list[Candidate] = field(default_factory=list)
    message: str = ""


class FoodRecognizer(Protocol):
    def recognize(self, image_bytes: bytes, content_type: str) -> RecognitionResult: ...


class NoModelRecognizer:
    """Honest placeholder: returns no candidates rather than fabricated ones."""

    def recognize(self, image_bytes: bytes, content_type: str) -> RecognitionResult:
        return RecognitionResult(
            model_name=None,
            model_connected=False,
            candidates=[],
            message="No food recognition model is connected yet. Identify the foods in your photo manually.",
        )


def get_recognizer() -> FoodRecognizer:
    return NoModelRecognizer()
