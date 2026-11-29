# Database design

PostgreSQL in production, SQLite for local prototyping. Schema managed by Alembic (`backend/alembic/versions`).
All user-owned tables carry `user_id` and every query filters by it.

## Core

| Table | Purpose | Key columns |
|---|---|---|
| `users` | Account | `id`, `display_name`, `created_at` |
| `food_items` | Food catalogue (shared rows have `owner_user_id = NULL`; custom foods are user-owned) | `nutrients_per_100g` (JSON, missing/null = unknown), `servings`, `allergens`, `tags`, `cost_tier`, `barcode`, **`source`, `source_ref`, `source_label`, `last_verified_at`** |
| `food_logs` | Diary entries | `user_id`, `log_date`, `meal`, `food_id`, `grams`, **`nutrients` snapshot**, `source_label` |
| `workout_sessions` | Training sessions | `user_id`, `performed_at`, `mode`, `duration_min`, `bodyweight_kg`, `exercises` (JSON sets with reps/weight/duration/RIR/RPE/warm-up), `volume_kg` |

Food logs store a nutrient snapshot so later corrections to a food record never rewrite history.
Nutrients are stored per 100 g; serving conversions happen at log time.

## Personalization (Prompt 4)

| Table | Purpose |
|---|---|
| `personalization_settings` | Per-user on/off switch, behaviour collection switch, event retention window |
| `user_preferences` | One row per (user, kind, value) with `status` (explicit / confirmed / inferred / observation) and `confidence` |
| `user_preference_history` | Audit trail of set / infer / confirm / remove / reset actions |
| `user_behavior_events` | Raw interactions (food_logged, workout_completed, …). Only written while enabled |
| `recommendation_history` | What was recommended, score, reasons, whether personalized |
| `recommendation_feedback` | helpful / not_helpful / more_like_this / fewer_like_this / favorite / not_interested |
| `routine_patterns` | Detected routines (e.g. usual breakfast time) with samples, confidence and status |

Sensitive health data (body profile, measurements) is kept separate from preference data. Account deletion removes
rows from every user-scoped table (`DELETE /api/me`).

## Planned (Milestone 2+)

`body_profiles`, `weight_logs`, `body_measurements`, `progress_photos` (private object storage), `recipes` +
`recipe_ingredients`, `supplements` + `supplement_logs`, `water_logs`, `routines`, `reminders`, auth tables.
