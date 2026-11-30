import json
from types import SimpleNamespace

import pytest

from app.core.config import get_settings
from app.main import app
from app.modules.assistant.provider import AssistantUnavailable, ClaudeProvider
from app.modules.scanner.service import ClaudeRecognizer, RecognitionResult, RecognizedItem, get_recognizer, parse_recognition
from tests.conftest import as_user

JPEG = b"\xff\xd8\xff\xe0 fake jpeg"


def _claude(response=None, error=None):
    p = ClaudeProvider(api_key="sk-test", model="claude-opus-5-5", effort="medium", timeout=5)
    calls = []

    def create(**kw):
        calls.append(kw)
        if error:
            raise error
        return response

    p.client = SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(create=create)))
    return p, calls


def _resp(payload, stop="end_turn"):
    return SimpleNamespace(stop_reason=stop, model="claude-opus-5-5", content=[SimpleNamespace(type="thinking"), SimpleNamespace(type="text", text=json.dumps(payload))])


MEAL = {"is_food": True, "photo_note": "", "items": [
    {"name": "white rice, cooked", "local_name": "kanin", "estimated_grams": 182, "confidence": 0.93, "note": ""},
    {"name": "chicken adobo", "local_name": "adobong manok", "estimated_grams": 9000, "confidence": 1.7, "note": "Sauce and oil not visible"},
]}


def test_request_sends_the_image_and_asks_for_names_not_nutrients():
    claude, calls = _claude(_resp(MEAL))
    out = ClaudeRecognizer(claude).recognize(JPEG, "image/jpeg")
    kw = calls[0]
    img = kw["messages"][0]["content"][0]
    assert img["type"] == "image" and img["source"]["media_type"] == "image/jpeg" and img["source"]["data"]
    assert kw["output_config"]["format"]["type"] == "json_schema" and kw["output_config"]["effort"] == "low"
    assert "Never give calories or nutrients" in kw["system"]
    assert kw["fallbacks"] == "default"
    props = kw["output_config"]["format"]["schema"]["properties"]["items"]["items"]["properties"]
    assert not any(k in props for k in ("kcal", "calories", "protein"))
    assert out.model_connected and out.is_food and [i.name for i in out.items] == ["white rice, cooked", "chicken adobo"]
    assert out.items[0] == RecognizedItem("white rice, cooked", "kanin", 182, 0.93, "")
    assert out.items[1].estimated_grams == 2000 and out.items[1].confidence == 1.0  # clamped
    assert out.candidates == []  # no food ids are invented


def test_no_food_and_refusals_are_reported_plainly():
    claude, _ = _claude(_resp({"is_food": False, "items": [], "photo_note": "This is a photo of a cat."}))
    r = ClaudeRecognizer(claude).recognize(JPEG, "image/jpeg")
    assert r.is_food is False and r.items == [] and "No food was recognised" in r.message and "cat" in r.message
    claude, _ = _claude(SimpleNamespace(stop_reason="refusal", model="claude-opus-5-5", content=[]))
    r = ClaudeRecognizer(claude).recognize(JPEG, "image/jpeg")
    assert r.items == [] and "couldn't be analysed" in r.message


def test_unsupported_format_and_broken_output():
    claude, calls = _claude(_resp(MEAL))
    with pytest.raises(AssistantUnavailable) as e:
        ClaudeRecognizer(claude).recognize(b"x", "image/heic")
    assert e.value.status == 415 and calls == []
    claude, _ = _claude(SimpleNamespace(stop_reason="max_tokens", model="m", content=[SimpleNamespace(type="text", text='{"is_food": tr')]))
    with pytest.raises(AssistantUnavailable) as e:
        ClaudeRecognizer(claude).recognize(JPEG, "image/jpeg")
    assert e.value.status == 502


def test_parse_drops_empty_names_and_caps_items():
    r = parse_recognition(json.dumps({"is_food": True, "photo_note": "", "items": [{"name": " ", "local_name": "", "estimated_grams": 10, "confidence": 0.5, "note": ""}]
                                     + [{"name": f"f{i}", "local_name": "", "estimated_grams": -3, "confidence": 0.5, "note": ""} for i in range(20)]}), "m")
    assert len(r.items) == 12 and r.items[0].name == "f0" and r.items[0].estimated_grams is None


class FakeRecognizer:
    model_name = "claude-opus-5-5"
    vendor = "anthropic"

    def __init__(self, error=None):
        self.calls = 0
        self.error = error

    def recognize(self, image_bytes, content_type):
        self.calls += 1
        if self.error:
            raise self.error
        return RecognitionResult(model_name=self.model_name, model_connected=True, is_food=True, message="ok",
                                 items=[RecognizedItem("white rice, cooked", "kanin", 180, 0.9)])


@pytest.fixture()
def fake():
    f = FakeRecognizer()
    app.dependency_overrides[get_recognizer] = lambda: f
    yield f
    app.dependency_overrides.pop(get_recognizer, None)


def post(client, consent=True, user="u"):
    return client.post("/api/scanner/recognize", files={"image": ("meal.jpg", JPEG, "image/jpeg")}, data={"consent": str(consent).lower()},
                       headers=as_user(user) if user else {})


def test_connected_model_needs_account_consent_and_respects_the_daily_limit(client, fake, monkeypatch):
    assert client.get("/api/scanner/status").json()["model_connected"] is True
    assert post(client, user=None).status_code == 401
    assert post(client, consent=False).status_code == 400
    assert fake.calls == 0
    monkeypatch.setattr(get_settings(), "scanner_daily_limit", 2)
    r = post(client)
    assert r.status_code == 200 and r.json()["items"][0]["name"] == "white rice, cooked" and r.json()["remaining_today"] == 1
    post(client)
    assert post(client).status_code == 429 and fake.calls == 2
    assert client.get("/api/scanner/status", headers=as_user("u")).json()["remaining_today"] == 0


def test_failed_scans_do_not_count(client, monkeypatch):
    f = FakeRecognizer(error=AssistantUnavailable(503, "Couldn't reach the AI service."))
    app.dependency_overrides[get_recognizer] = lambda: f
    monkeypatch.setattr(get_settings(), "scanner_daily_limit", 1)
    try:
        assert post(client).status_code == 503
        assert client.get("/api/scanner/status", headers=as_user("u")).json()["remaining_today"] == 1
    finally:
        app.dependency_overrides.pop(get_recognizer, None)


def test_without_a_key_nothing_is_sent_and_no_account_is_needed(client):
    assert get_settings().anthropic_api_key is None and get_settings().gemini_api_key is None
    s = client.get("/api/scanner/status").json()
    assert s["model_connected"] is False and s["requires_sign_in"] is False
    r = post(client, user=None)
    assert r.status_code == 200 and r.json()["model_connected"] is False and r.json()["items"] == []


# ---- Gemini recognizer against a stand-in SDK client ----

def _gemini_recognizer(text=None, finish="STOP"):
    from app.modules.assistant.provider import GeminiProvider
    from app.modules.scanner.service import GeminiRecognizer
    calls = []

    def generate_content(**kw):
        calls.append(kw)
        parts = [SimpleNamespace(text=text, thought=None)] if text is not None else []
        return SimpleNamespace(model_version="gemini-3.6-flash", prompt_feedback=None,
                               candidates=[SimpleNamespace(finish_reason=SimpleNamespace(name=finish), content=SimpleNamespace(parts=parts))])

    g = GeminiProvider(api_key="gm-test", model="gemini-3.5-flash", effort="medium", timeout=5,
                       client=SimpleNamespace(models=SimpleNamespace(generate_content=generate_content)))
    return GeminiRecognizer(g), calls


def test_gemini_recognizer_sends_the_image_with_a_names_only_schema():
    rec, calls = _gemini_recognizer(json.dumps(MEAL))
    out = rec.recognize(JPEG, "image/jpeg")
    kw = calls[0]
    image = kw["contents"][0]
    assert image.inline_data.mime_type == "image/jpeg" and image.inline_data.data == JPEG
    cfg = kw["config"]
    assert cfg.response_mime_type == "application/json" and "Never give calories or nutrients" in cfg.system_instruction
    assert "additionalProperties" not in json.dumps(cfg.response_json_schema)
    assert cfg.thinking_config.thinking_level.name == "LOW"  # scanner_effort low
    assert out.is_food and out.model_name == "gemini-3.6-flash" and out.items[1].estimated_grams == 2000


def test_gemini_recognizer_blocked_and_broken_output():
    rec, _ = _gemini_recognizer(None, finish="IMAGE_SAFETY")
    assert "couldn't be analysed" in rec.recognize(JPEG, "image/jpeg").message
    rec, _ = _gemini_recognizer('{"is_food": tr', finish="MAX_TOKENS")
    with pytest.raises(AssistantUnavailable):
        rec.recognize(JPEG, "image/jpeg")


def test_scanner_status_and_consent_name_the_provider(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "gm-test")
    s = client.get("/api/scanner/status").json()
    assert s["model_connected"] and s["provider"] == "google" and s["model_name"] == "gemini-3.5-flash-lite"
    r = post(client, consent=False)
    assert r.status_code == 400 and "Google" in r.json()["detail"]


# ---- Nutrition label reading ----

LABEL = {"is_label": True, "product_name": "Choco Oat Bar", "serving_size_g": 40, "kcal": 180, "protein": 4, "carbs": 26, "fat": 7,
         "fiber": 3, "sugar": 11, "saturated_fat": 2.5, "sodium_mg": 95, "note": ""}


def test_label_values_are_transcribed_and_unprinted_ones_stay_unknown():
    from app.modules.scanner.service import parse_label
    r = parse_label(json.dumps({**LABEL, "fiber": None, "sugar": -4, "kcal": 99999}), "m")
    assert r.is_label and r.product_name == "Choco Oat Bar" and r.serving_size_g == 40
    assert r.per_serving["protein"] == 4 and r.per_serving["fiber"] is None
    assert r.per_serving["sugar"] is None and r.per_serving["kcal"] is None  # impossible values are dropped, not clamped
    assert "Check every number" in r.message
    r = parse_label(json.dumps({**LABEL, "is_label": False}), "m")
    assert not r.is_label and all(v is None for v in r.per_serving.values()) and r.product_name == ""


def test_gemini_reads_labels_with_a_schema_and_no_estimating():
    rec, calls = _gemini_recognizer(json.dumps(LABEL))
    r = rec.read_label(JPEG, "image/jpeg")
    cfg = calls[0]["config"]
    assert "Never estimate" in cfg.system_instruction and cfg.response_json_schema["properties"]["kcal"]["type"] == ["number", "null"]
    assert r.per_serving["carbs"] == 26


class FakeLabelReader(FakeRecognizer):
    def read_label(self, image_bytes, content_type):
        from app.modules.scanner.service import parse_label
        self.calls += 1
        return parse_label(json.dumps(LABEL), self.model_name)


def test_label_endpoint_needs_ai_account_consent_and_shares_the_photo_limit(client, monkeypatch):
    r = client.post("/api/scanner/label", files={"image": ("l.jpg", JPEG, "image/jpeg")}, data={"consent": "true"}, headers=as_user("u"))
    assert r.status_code == 503  # no key on the server
    f = FakeLabelReader()
    app.dependency_overrides[get_recognizer] = lambda: f
    monkeypatch.setattr(get_settings(), "scanner_daily_limit", 2)
    try:
        def label(consent=True, user="u"):
            return client.post("/api/scanner/label", files={"image": ("l.jpg", JPEG, "image/jpeg")}, data={"consent": str(consent).lower()},
                               headers=as_user(user) if user else {})
        assert label(user=None).status_code == 401
        assert label(consent=False).status_code == 400 and f.calls == 0
        r = label()
        assert r.status_code == 200 and r.json()["per_serving"]["kcal"] == 180 and r.json()["remaining_today"] == 1
        assert post(client).status_code == 200  # a meal scan uses the same allowance
        assert label().status_code == 429
    finally:
        app.dependency_overrides.pop(get_recognizer, None)
