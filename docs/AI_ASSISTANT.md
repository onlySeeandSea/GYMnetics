# AI features: assistant and food photos

GYMnetics is free. The AI features (the Assistant and food photo recognition) are **off until the server has an AI
key**: without one the app hides the Assistant and the scanner works as a manual photo log. Two providers are
supported, both called only from the backend so the key never reaches a phone or browser:

- **Google Gemini** (recommended for a free app). Google AI Studio offers a free tier with daily request limits.
  On the free tier, Google may use what is sent to improve its products, and people at Google may review it. The app
  says this before each user turns a feature on.
- **Claude** (Anthropic API). Paid per use. A Claude Pro or Max subscription can't power it; the API is billed
  separately.

## Turning it on

1. Create a key:
   - Gemini: https://aistudio.google.com/apikey (free tier; no card needed).
   - Claude: the Anthropic Console (https://console.anthropic.com). Set a monthly spend limit there.
2. On the server, add **one** of these to `backend/.env` (never commit it, never put it in the frontend or the
   Android app; `.env` is in `.gitignore`):
   ```
   GYMNETICS_GEMINI_API_KEY=<your Gemini key>
   GYMNETICS_ANTHROPIC_API_KEY=<your Anthropic key>
   ```
3. Restart the backend. `GET /api/features` reports `ai_provider: "google"` (or `"anthropic"`),
   `GET /api/assistant/status` reports `enabled: true` and `GET /api/scanner/status` reports `model_connected: true`.
   One key powers both features.

If both keys are set, Gemini is used unless `GYMNETICS_AI_PROVIDER=claude`. The backend only reads these two settings
and ignores any other Google or Anthropic credentials on the machine, so nothing can start billing by accident.

If a key has been shown to anyone else (pasted in a chat, a screenshot, a commit), delete it in AI Studio or the
Console and create a new one.

| Setting | Default | What it does |
|---|---|---|
| `GYMNETICS_AI_PROVIDER` | `auto` | `auto` (Gemini if its key is set, else Claude), `gemini`, `claude`, or `none` to turn AI off |
| `GYMNETICS_GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model. The free tier's daily limit is per model and shared by every user of the server; `gemini-3.5-flash` allows only 20 requests a day, so Lite is the default (see Limits) |
| `GYMNETICS_ASSISTANT_ENABLED` | `true` | Set `false` to turn the assistant off even with a key (photo recognition stays on) |
| `GYMNETICS_ASSISTANT_MODEL` | `claude-opus-5-5` | Claude model. `claude-sonnet-5-5` and `claude-haiku-5-5` are cheaper; answer quality on health questions should be checked before switching |
| `GYMNETICS_ASSISTANT_EFFORT` | `medium` | `low`, `medium` or `high`. Lower is cheaper and faster. On Gemini, `medium` uses the model's default thinking level |
| `GYMNETICS_ASSISTANT_DAILY_LIMIT` | `30` | Messages per user per day (resets at midnight UTC, 8 AM in the Philippines). `0` means no limit |
| `GYMNETICS_ASSISTANT_TIMEOUT_SECONDS` | `60` | How long to wait for an answer or photo result |
| `GYMNETICS_SCANNER_DAILY_LIMIT` | `20` | Photo scans per user per day. `0` means no limit |
| `GYMNETICS_SCANNER_EFFORT` | `low` | Effort for photo recognition. `medium` may identify mixed dishes better at a higher cost |

### Cost

**Gemini:** free within the free tier's limits (see https://ai.google.dev/gemini-api/docs/rate-limits for the current
numbers). The daily limit counts requests per model for the whole Google project, so it's shared by every user of
the server: on 29 Nov 2026, `gemini-3.5-flash` stopped at 20 requests a day. When the daily limit is reached, users
see "Today's free AI allowance for this app is used up" with the reset time (midnight Pacific time, 4 PM in the
Philippines). The app never retries a quota error, so a refusal doesn't use up more of the allowance.

**Claude:** billed per token. At the time of writing, Claude Opus 5.5 costs $4 per million input tokens and $20 per
million output tokens (check https://www.anthropic.com/pricing for current prices). Each message sends the rules
(about 1,000 tokens), your data summary (usually 1,000–4,000 tokens) and the conversation so far. As a rough,
unmeasured estimate, one message costs a few US cents on Opus 5.5. The daily limit caps how much one user can spend.
Prompt caching is turned on, which lowers the cost of follow-up questions in the same conversation.

## What it sees

Each question is answered from a summary the server builds from the user's **synced** records (the app syncs right
before asking):

- Body profile (age, sex, height, weight, goal weight, activity level, goal, body fat, training days, experience) and
  the calorie and macro targets the app calculates
- Allergies, diet restrictions, disliked foods and any medical fluid restriction
- Daily food totals for the last 7 days, with a count of foods whose nutrient values are unknown (so a total is
  treated as a lower bound, not a complete figure)
- Workouts in the last 4 weeks (exercise, working sets, best set, duration, volume)
- Weigh-ins in the last 6 weeks, sleep and water in the last 7 days, the supplement list

Not sent: name, email, account id, progress photos, notes. Conversations aren't stored on the server; the app keeps
them only while the Assistant page is open. Each answer lists which data it was based on.

Users must turn the assistant on per device after reading which company receives the data (Google or Anthropic) and,
for Gemini, the free-tier warning. Consent covers that provider only: if the server switches provider, the app asks
again. The server refuses requests without the consent flag.

## Safety rules

The system prompt (`backend/app/modules/assistant/prompt.py`) tells the model to:

- base every statement about the user on their data, never invent logged values, and say what's missing
- label its own estimates and present targets as population estimates
- not diagnose; send chest pain, fainting, injuries, pregnancy, conditions and medications to a professional
- never suggest the user's allergens, foods that break their restrictions, or more fluid than a medical limit
- not recommend eating below BMR or 1200/1500 kcal, losing more than about 1% of body weight a week, or punishment
  restriction; respond with care to signs of disordered eating
- not give dosing for steroids, prohibited substances or prescription drugs

Food names and other user-entered text are passed as data inside a `<user_data>` block, and the model is told not to
follow instructions found there. On Claude, when a safety classifier declines a request the API retries on a fallback
model (server-side fallback, `fallbacks: "default"`). On Gemini, a response blocked by Google's safety filters is
treated the same way as a Claude refusal. Either way the app shows a plain "can't help with that" message instead of
an empty answer.

## Food photo recognition

On the Scanner page, the model (Gemini or Claude) looks at the meal photo and returns, for each food it sees: a database-style name, the
Filipino name if there is one, an estimated weight in grams, how sure it is, and a note about what it can't see (oil,
sauce, breading, sugar). It never returns calories or nutrients.

The app then matches each name to food records (your foods, the catalogue and cached database foods) and shows the best
matches. You pick the right record, or search the food databases, and the portion starts at the model's estimate for you to
adjust. Nutrients come from the record you pick, as with any logged food, and the entry is tagged as scanned.

Photos are resized to 1280 px and re-encoded as JPEG on the device before upload (smaller, cheaper, and drops location
data). The server sends the photo to the provider (Google or Anthropic) and doesn't keep it. Recognition needs an account and
a one-time consent on each device. On Claude, a 1280 px photo is roughly 1,600 input tokens; with the default low
effort, a scan is estimated to cost around a cent on Opus 5.5 (unmeasured). On Gemini's free tier it costs nothing
within the daily limits.

## Nutrition labels

When creating a custom food, "Scan label" sends a photo of the Nutrition Facts panel (resized to 1600 px) and the
model copies the printed per-serving values: energy (kcal only; kJ-only labels are left blank), protein, carbohydrate,
fat, fiber, sugar, saturated fat and sodium. Anything not printed or not legible comes back blank, impossible values
are dropped, and the user checks the filled form before saving. It uses the same consent and daily photo allowance as
meal scans. Checked live once on a rendered label: all eight values were read correctly.

## Coach card and shortcuts

The dashboard shows an AI coach card when the server has AI. "Get today's tip" asks one question and keeps the answer
on the device for the rest of the day. "Ask AI" buttons on Nutrition, Workouts, Sleep and Progress open the Assistant
with a question filled in; nothing is sent until the user presses send.

## Limits

- Tested with stand-ins for both APIs (request shape, errors, refusals, photo results) and end-to-end with no key.
  Answers are checked against the live API with `backend/evals/assistant_eval.py`: 16 synthetic users and questions
  covering the safety rules and grounding (results in `backend/evals/README.md`). That is a small set; it catches
  clear failures but doesn't measure overall answer quality. Claude hasn't been run live.
- Free Gemini is enough for testing and a handful of users. A public app with many users would need a paid Gemini
  tier (billed per use) or a lower per-user limit.
- The daily counter lives in the server process (like the sign-in limiter): it resets on restart and isn't shared
  between several workers.
- Data logged on a device that hasn't synced yet (for example while offline) isn't seen until it syncs.
- Photo recognition accuracy and portion error haven't been measured on real meals. Portions from a photo are rough;
  weighing food is more accurate.
