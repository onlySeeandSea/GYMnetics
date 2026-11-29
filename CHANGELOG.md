# Changelog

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
