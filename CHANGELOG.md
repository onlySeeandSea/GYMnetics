# Changelog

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
