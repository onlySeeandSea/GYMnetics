# AI features: assistant and food photos

GYMnetics is free, and as of 0.11.1 these features are **off by default**: without a key the app hides the Assistant
and the scanner works as a manual photo log. A Claude Pro or Max subscription can't power them; the API is billed
separately per use.

The assistant answers questions about your own training, eating and progress. It runs on Claude (Anthropic's
API), called from the GYMnetics backend. It is **off until the server has an API key**, so nothing is billed
before you set one up.

## Turning it on

1. Create an API key in the Anthropic Console (https://console.anthropic.com). Set a monthly spend limit there.
2. On the server, add to `backend/.env` (never commit it, never put it in the frontend or the Android app):
   ```
   GYMNETICS_ANTHROPIC_API_KEY=sk-ant-...
   ```
3. Restart the backend. `GET /api/assistant/status` reports `enabled: true` and `GET /api/scanner/status` reports
   `model_connected: true`. The same key powers both.

The backend only uses `GYMNETICS_ANTHROPIC_API_KEY`. It ignores any other Anthropic credentials on the machine, so the
assistant can't start billing by accident.

| Setting | Default | What it does |
|---|---|---|
| `GYMNETICS_ASSISTANT_ENABLED` | `true` | Set `false` to turn the assistant off even with a key |
| `GYMNETICS_ASSISTANT_MODEL` | `claude-opus-5-5` | Claude model. `claude-sonnet-5-5` and `claude-haiku-5-5` are cheaper; answer quality on health questions should be checked before switching |
| `GYMNETICS_ASSISTANT_EFFORT` | `medium` | `low`, `medium` or `high`. Lower is cheaper and faster |
| `GYMNETICS_ASSISTANT_DAILY_LIMIT` | `30` | Messages per user per day (resets at midnight UTC, 8 AM in the Philippines). `0` means no limit |
| `GYMNETICS_ASSISTANT_TIMEOUT_SECONDS` | `60` | How long to wait for an answer or photo result |
| `GYMNETICS_SCANNER_DAILY_LIMIT` | `20` | Photo scans per user per day. `0` means no limit |
| `GYMNETICS_SCANNER_EFFORT` | `low` | Effort for photo recognition. `medium` may identify mixed dishes better at a higher cost |

### Cost

Claude is billed per token. At the time of writing, Claude Opus 5.5 costs $4 per million input tokens and $20 per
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

Users must turn the assistant on per device after reading what is sent to Anthropic. The server refuses requests without
that consent flag.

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
follow instructions found there. When Claude's safety classifiers decline a request, the API retries on a fallback
model (server-side fallback, `fallbacks: "default"`); if that also declines, the app shows a plain "can't help with
that" message instead of an empty answer.

## Food photo recognition

On the Scanner page, Claude looks at the meal photo and returns, for each food it sees: a database-style name, the
Filipino name if there is one, an estimated weight in grams, how sure it is, and a note about what it can't see (oil,
sauce, breading, sugar). It never returns calories or nutrients.

The app then matches each name to food records (your foods, the catalogue and cached database foods) and shows the best
matches. You pick the right record, or search the food databases, and the portion starts at Claude's estimate for you to
adjust. Nutrients come from the record you pick, as with any logged food, and the entry is tagged as scanned.

Photos are resized to 1280 px and re-encoded as JPEG on the device before upload (smaller, cheaper, and drops location
data). The server sends the photo to Anthropic and doesn't keep it. Recognition needs an account and a one-time consent
on each device. A 1280 px photo is roughly 1,600 input tokens; with the default low effort, a scan is estimated to cost
around a cent on Opus 5.5 (unmeasured).

## Limits

- Tested with a stand-in for the Claude API (request shape, errors, refusals, photo results) and end-to-end with no key. It has not
  been run against the live API from the build environment, and answer quality hasn't been measured with an eval set yet.
- The daily counter lives in the server process (like the sign-in limiter): it resets on restart and isn't shared
  between several workers.
- Data logged on a device that hasn't synced yet (for example while offline) isn't seen until it syncs.
- Photo recognition accuracy and portion error haven't been measured on real meals. Portions from a photo are rough;
  weighing food is more accurate.
