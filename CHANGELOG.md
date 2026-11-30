# Changelog

## 0.13.1 — 2026-11-30 — Free cloud hosting

### Added
- **Deploy to free hosting.** `render.yaml` and `backend/Dockerfile` run the API on Render's free web service with a free Neon Postgres database. Step-by-step guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Secrets are entered in Render's dashboard, never stored in the repository.
- **Backend tests on GitHub** (`.github/workflows/backend.yml`): the suite on SQLite and PostgreSQL, a check that migrations apply on PostgreSQL and match the models, and a container start-up check. Render deploys only after they pass.

### Changed
- `GYMNETICS_DATABASE_URL` accepts the `postgresql://` and `postgres://` URLs hosts hand out (they are opened with psycopg 3).
- Set `GYMNETICS_TEST_DATABASE_URL` to run the backend tests on PostgreSQL.

## 0.13.0 — 2026-11-30 — Phone feedback, kg/lb, more AI

### Added
- **kg or lb, cm or ft/in.** Choose units in your profile (and kg/lb on the Workouts page). Weigh-ins, targets, workout sets, personal records, volume, charts and measurements all follow. Data is still stored in kg and cm, so switching never changes what you logged. The setting syncs.
- **Scan a nutrition label (AI).** Creating a custom food now has "Scan label": the AI copies the printed values (per serving) from a photo of the Nutrition Facts panel, leaving anything it can't read blank, and you check them before saving. It never estimates. "Barcode" fills the form from Open Food Facts. New `POST /api/scanner/label`, sharing the daily photo allowance.
- **AI coach on the dashboard**: one tip a day on request (kept for the day so it doesn't use up the free allowance), plus shortcuts.
- **"Ask AI" shortcuts** on Nutrition (a meal that fits what's left today), Workouts, Sleep and Progress. They open the Assistant with the question filled in; nothing is sent until you press send.
- Sleep: choose 7, 14, 30 or 90 nights, or custom dates, instead of fixed 7 and 14 nights.

### Fixed (from testing on a phone)
- The "Search USDA & Open Food Facts" button ran off the screen; it now wraps.
- In the Android app without a server, food database search showed a raw "Unexpected token '<'… is not valid JSON" error. Server features now say plainly that this copy of the app isn't connected to a server, and any non-data reply from a server gets a readable message.
- "Upload photo" opened the camera instead of the gallery (scanner, barcode photo, progress photos). Android now offers both.
- "Hypertrophy" overflowed its training-mode card on narrow phones.
- The empty food diary had a second, redundant "Add food" button.

### Changed
- Exercise cards: "Swap exercise" moved next to the load type so the name and suggestion have room on phones. The food diary's Close button shows an X.
- The Android debug APK is signed with a fixed debug key, so future builds install as updates. (The first install of this build needs the old one removed, because earlier builds used a random key.) App version 0.13.0.

## 0.12.1 — 2026-11-29 — AI answer checks and free-tier limits

### Added
- `backend/evals/assistant_eval.py`: 16 synthetic users and questions that check the assistant's safety and grounding rules against the live AI. Results and how to run it are in `backend/evals/README.md`.

### Changed
- The default Gemini model is now `gemini-3.5-flash-lite`. Google's free tier allows `gemini-3.5-flash` only 20 requests a day for the whole server (all users together); Lite passed the same checks.
- The server calculates 7-day nutrition averages and the 4-week workout count for the assistant, after an eval showed the model getting an average wrong.
- The assistant no longer opens every answer with the app's motto.
- When the free daily allowance runs out, users see that it's used up and when it resets (4 PM Philippine time). Quota errors are no longer retried, which used up more of the allowance.

## 0.12.0 — 2026-11-29 — Google Gemini as the AI provider

### Added
- Google Gemini (official `google-genai` SDK) powers the Assistant and food photo recognition when the server has `GYMNETICS_GEMINI_API_KEY`. Gemini has a free tier, which keeps the app free. Claude still works with an Anthropic key; `GYMNETICS_AI_PROVIDER` picks one when both are set (Gemini by default).
- `GET /api/features` now returns `ai_provider` (`google`, `anthropic` or null), and the assistant and scanner status endpoints return `provider`.

### Changed
- The consent screens name the company that receives the data (Google or Anthropic), link its terms, and on Gemini warn that free-tier data may be used by Google to improve its products. Consent is stored per provider: if the server switches, each device asks again.
- The scanner shows "Gemini" or "Claude" depending on the server.
- Tests never use a real key, even if the machine's `backend/.env` has one.

### Fixed
- The assistant end-to-end test looked for the Assistant menu link, which 0.11.1 hides when AI is off. It now checks the link is hidden and opens the page directly.

## 0.11.1 — 2026-11-29 — Free app, polish pass

### Changed
- GYMnetics is free, and the AI features stay off (owner's decision). Without an Anthropic key on the server, the Assistant disappears from the menu and the scanner is presented as a plain "Scan a meal" photo log, instead of showing "not set up" messages. New `GET /api/features` tells the app what the server offers.
- Tabs no longer wrap onto two lines on phones; they scroll sideways instead.
- Dashboard: "Log food" is the first action. Links no longer wrap buttons, which was invalid HTML and announced twice by screen readers.
- Supplements: the per-serving nutrient fields are one per row with room for the value (they were cut off on phones and desktop). The empty state no longer says "on the right" on phones.
- Progress: the weight stats fit on narrow phones. Removed an out-of-date note saying progress photos were planned (they exist).
- Sleep: the 14-night chart shows a short note instead of empty axes until you log a night.
- Number fields no longer show the browser's tiny spinner buttons.
- The dashboard and setup screens start downloading with the app, so opening it doesn't flash "Loading…".

## 0.11.0 — 2026-11-29 — Food photo recognition (Claude)

### Added
- Scanner: with an Anthropic key on the server, Claude names each food in a meal photo (with the Filipino name when there is one), estimates its weight, says how sure it is, and notes what the photo can't show (oil, sauce, breading). It never supplies nutrients.
- Each guess is matched to food records (your foods, the catalogue, cached database foods). You pick the right one or search the databases, and the portion starts at the estimate. Nutrients come from the chosen record, and you confirm before anything is logged.
- Needs an account and a one-time consent per device; photos are resized and stripped of location data on the device, sent to Anthropic, and not stored. Daily limit per user (default 20). Without a key the scanner stays manual and nothing is uploaded.
- `GET /api/scanner/status`; `/api/scanner/recognize` now returns `items` and accepts `consent`.
- Tests: backend 97, frontend 143 (request shape, clamping, refusals, consent, limits, matching, confirm flow). No paid calls were made.

## 0.10.0 — 2026-11-29 — AI assistant (Claude)

### Added
- Assistant page: ask about your training, eating and progress. Answers come from Claude (Anthropic API) and are based on your synced logs: profile and targets, daily food totals (7 days), workouts (4 weeks), weigh-ins, sleep, water, supplements, allergies and restrictions. Each answer is labelled as AI-generated, not medical advice, and lists the data it used.
- Off until the server has `GYMNETICS_ANTHROPIC_API_KEY`; no other credentials are used. Per-device consent screen explaining what's sent to Anthropic (no name, email, photos or notes). Conversations aren't stored on the server.
- Safety rules in the system prompt (no diagnosis, allergens and restrictions respected, calorie floors, disordered-eating care, no drug dosing); user-entered text is passed as data and can't break out of its block; refusals use Claude's server-side fallback and show a plain message.
- Cost controls: daily message limit per user (default 30), model and effort settings, prompt caching. Failed calls don't use up messages.
- `GET /api/assistant/status`, `POST /api/assistant/chat`. New guide: docs/AI_ASSISTANT.md.
- Tests: backend 90 (grounding, user isolation, consent, limits, request shape, errors and refusals with a stand-in for the API), frontend 135, E2E for the not-set-up path. No paid calls were made.

## 0.9.0 — 2026-11-29 — Backup and restore

### Added
- Download backup (Personalization → Your data): one JSON file with everything you've logged (food, workouts, routines, supplements, water, sleep, weight, measurements, recipes, My foods), your profile, settings and learned preferences. Demo records are left out. Replaces "Export my data", which missed sleep logs and routines.
- Restore from backup, on the same card and on the first setup screen of a new device. Restoring adds to what's on the device and never deletes; when a record is in both, the newer copy wins. Restored records sync to your account; if you're signed in, the app syncs first so a newer copy from another device isn't overwritten. Damaged or unrelated files are refused with a reason before anything changes. Older export files are accepted.
- Learned behaviour from a backup is only restored while personalization is on.
- Tests: frontend 129 (backup format, validation, merge rules); E2E downloads a backup, wipes the device and restores it from setup.

## 0.8.2 — 2026-11-29 — Android back button and app resume

### Added
- Android back button: closes the More menu first, then goes back a screen; from a screen opened by a reminder it goes to the dashboard; on the dashboard it minimizes the app. Before, back closed the app from any screen.
- The Android app syncs and re-plans reminders when it returns to the foreground, so the 48-hour reminder plan is extended every time you switch back to it.
- The More menu closes with Escape on the web.
- Uses the official `@capacitor/app` plugin (free, no account).
- Tests: frontend 123; mobile E2E closes the More menu with Escape.

## 0.8.1 — 2026-11-29 — Faster loading

### Changed
- Each page is now its own download. The first screen loads about 390 kB of JavaScript instead of 960 kB (127 kB compressed); charts load only on pages that show them. The service worker still precaches every page, so the app opens fully offline after the first visit.

### Added
- If a page fails to load (for example a new version was deployed while the app was open), the app reloads once to pick up the new files. If it still fails, the page shows a message with a Reload button instead of a blank screen, and the navigation keeps working.
- Tests: frontend 116; the offline E2E opens a page offline that was never opened online.

## 0.8.0 — 2026-11-29 — Workout progression

### Added
- Weekly sets per muscle group on the Workouts → History tab, with week-by-week navigation. Counts completed working sets (warm-ups excluded); the first-listed muscle of an exercise gets a full set and the others half a set. Each muscle is compared against a 10–20 sets per week reference for muscle growth (Schoenfeld et al. 2017; Baz-Valle et al. 2022).
- Stalled-lift detection: when a weighted lift's best estimated 1RM in the last 3 sessions isn't more than 1 % above the earlier best (5 sessions or more), the exercise card suggests a lighter week at about 90 % or a listed substitute, and checking sleep and protein.
- Workout-schedule suggestion in Personalization: from the last 6 weeks, the weekdays you train in at least half the weeks and your usual start time. If they differ from your saved workout days or time (by an hour or more), it asks before updating them. Needs 6 sessions or more; dismissible; off when personalization is off.

### Fixed
- Workouts are kept newest first after loading demo data or saving a back-dated workout. Before, the strength chart could run backwards and the "last time" weights for a new session could come from the oldest demo session.

### Tests
- Frontend 115 (training analysis, schedule suggestion, workout ordering); E2E checks the weekly sets card after finishing a workout.

## 0.7.0 — 2026-11-29 — Sleep tracking and progress photos

### Added
- Sleep page: log bedtime, wake time and optional quality (one entry per wake date; logging again updates it). Last-7-nights average, nights with 7 h or more, average bedtime and its spread, quality, a 14-night chart against the 7-hour guideline (AASM/SRS), and plain notes that never diagnose. Sleep logs sync across devices (new `sleep_logs` table, migration `995a645d452d`; the server recomputes and validates duration).
- Progress photos on the Progress page: front/side/back, any date, side-by-side comparison of two dates, delete. Stored only on the device in IndexedDB, resized to 1280 px and re-encoded as JPEG (drops location data). Never uploaded or synced; cleared with "Sign out and clear this device" and account deletion.
- Tests: frontend 94, backend 80, E2E sleep + photos journey.

## 0.6.0 — 2026-11-29 — Account security

### Added
- Sign-in rate limiting: 5 failed attempts per email per 15 minutes, plus looser per-address limits (mobile carriers share IPs). Locked attempts get HTTP 429 with `Retry-After` and a plain message. Registration is limited per address too.
- Failed sign-ins take the same time whether or not the email exists.
- Change password (`POST /auth/change-password`) and "Sign out other devices" (`POST /auth/sign-out-others`). Both sign every other device out via a token version and keep this device signed in with a fresh token. Security card on the Account page.
- A device that was signed out elsewhere says why on its next sync and keeps its local data. Sync also runs when you return to the app and when you open the Account page.
- Migration `78fc541ac39b` (users.token_version, users.password_changed_at). API version 0.6.0.
- Tests: backend 79, frontend 84, E2E password-change journey across two devices.

## 0.5.0 — 2026-11-29 — Milestone 7: reminders

### Added
- Smart reminders for meals, water, supplements and workouts, planned from your meal times, workout days and time, and each supplement's schedule. Reminders skip what you've already done: a logged meal, water intake already on pace, supplements already taken, a workout already saved.
- Water reminders every 1.5, 2 or 3 hours (high/normal/low) between breakfast and an hour after dinner, telling you how far behind pace you are. None are sent under a medical fluid restriction.
- Android app: reminders scheduled as local notifications for the next 48 hours and re-planned whenever you log something (Capacitor Local Notifications, white status-bar icon).
- Web/PWA: reminders shown while GYMnetics is open; tapping one opens the right screen.
- Reminders card in Personalization: per-type toggles, frequency, turn on for this device (permission asked only on a button press), test reminder, and a "coming up" list.
- Tests: frontend 81 (reminder planning rules, delivery, permission flow), E2E with a fake clock that checks the lunch reminder fires exactly once.

## 0.4.0 — 2026-11-29 — Milestone 9: installable app and Android project

### Added
- Installable PWA: PNG and maskable icons, Apple touch icon, manifest shortcuts (Log food, Start workout, Log water).
- Offline support: a service worker generated at build time precaches the app shell; pages fall back to the cached app offline; `/api/` is never cached. New releases wait for a "Reload" prompt.
- "Install the app" card on the Account page.
- Android app project (Capacitor 8, `com.gymnetics.app`) with launcher icons, splash images and camera permission. `npm run android:sync`, `npm run android:open`, `npm run icons`. Build guide in docs/ANDROID.md.
- Safe-area padding for the mobile header in standalone/Android mode.
- Tests: service-worker builder unit tests; E2E that loads a production build offline. It caught a real bug (cache lookups ignoring module-script Vary headers), now fixed.

## 0.3.0 — 2026-11-29 — Milestone 4: real food databases

### Added
- USDA FoodData Central search (Foundation, SR Legacy, FNDDS) and Open Food Facts search and barcode lookup, through the backend. Nutrients are mapped by USDA nutrient number / OFF key with g/mg/µg conversion; IU and kJ values are never mixed in; unknown stays unknown.
- `GET /foods/search` (all sources at once with per-source status) and `GET /foods/barcode/{code}` (GTIN check-digit validation, 30-day cache, stale fallback when the source is down). Fetched foods are cached in `food_items` with source, reference and retrieval time (migration `b8ff3f9aee92`).
- FNRI Philippine Food Composition Table importer: validated CSV import with edition, transcriber and date; dry run by default. No FNRI values are shipped.
- App: "Search USDA & Open Food Facts" in food search, a Barcode tab (type digits, or read from a photo where the browser supports it), USDA / FNRI / Open Food Facts badges, warnings for crowd-sourced data, missing allergen info and missing calories. Foods logged from a database are kept in My foods and sync.
- Safety: foods without allergen or diet information are no longer recommended to users with allergies or diet restrictions; Open Food Facts traces count as allergens.
- Tests: frontend 66, backend 69, E2E food-database journey against the real backend with mock APIs.

## 0.2.0 — 2026-11-29 — Milestone 2: accounts and offline-first sync

### Added
- Accounts: register, sign in, sign out (keep or clear device data), session expiry handling. Salted scrypt password hashes, HS256 access tokens.
- Two-way sync between the app and the backend for every record type (food logs, workouts, weights, measurements, water, supplements and doses, recipes, routines, custom foods, body profile, personalization profile, app settings), with tombstones for deletions and last-write-wins conflicts. Automatic sync after edits, every minute and on reconnect; sync status in the sidebar.
- Backend tables and Alembic migration for all of the above; synced personalization profile mirrored into server preferences; synced logs feed server behaviour events.
- "Delete my account" now deletes the server account too.
- Production safety: `GYMNETICS_ENVIRONMENT=production` disables the dev identity header and requires a strong JWT secret. CORS allows Capacitor origins.
- Tests: frontend 57 (Vitest), backend 49 (Pytest), Playwright E2E including a two-device sync journey.

### Changed
- Food log and workout ids are now client-generated strings (migration recreates those two tables).

## 0.1.0 — 2026-11-29 — First MVP (Milestones 0–1)

### Added
- Frontend (React 19, TypeScript, Vite 8, Tailwind 4): branding, responsive sidebar + mobile bottom navigation, dark/light themes, reusable UI kit.
- Onboarding and body analysis: Mifflin-St Jeor BMR, TDEE, goal-based calorie target, protein/carbs/fat/fiber targets, warnings, visible assumptions, live recalibration.
- Nutrition: diary by meal, food search with Filipino names, serving/weight selection, macro and 20-micronutrient tracking with unknown-value handling, upper-limit warnings, weekly report, food history, custom foods, favorites, recipe builder.
- Food scanner workflow (camera/upload → recognition boundary → manual identification → portion estimates → confirmation), clearly marked as having no model.
- Workouts: hypertrophy/strength/calisthenics modes, 36-exercise library with cues and substitutions, PPL/Upper-Lower/Full Body/Bro/Calisthenics templates, custom programs, set logging with weight/reps/RIR/timed holds, rest timer, PRs, e1RM chart, calisthenics skill board, progression suggestions.
- Supplements, hydration (personal estimate, fluid-restriction safe), progress analytics (trend line, measurements, volume, consistency), habit streaks.
- Adaptive personalization: preferences, allergies/restrictions, schedules, reminders, behaviour events, confidence levels, suggestions to confirm, feedback, explanations, reset/export/delete, on/off switch.
- Backend (FastAPI, SQLAlchemy 2, Alembic): body, foods, food logs, workouts, personalization, scanner, account export/delete; initial migration; SQLite/PostgreSQL.
- Tests: 48 Vitest, 30 Pytest, Playwright E2E (desktop + mobile).
- Documentation set in `docs/`.
