# Database design

PostgreSQL in production, SQLite for local prototyping. Schema managed by Alembic (`backend/alembic/versions`).
All user-owned tables carry `user_id` and every query filters by it.

## Core

| Table | Purpose | Key columns |
|---|---|---|
| `users` | Account | `id`, `email` (unique), `password_hash` (salted scrypt), `display_name`, `created_at`, `token_version` (bumped to sign out other devices), `password_changed_at` |
| `food_items` | Food catalogue (shared rows have `owner_user_id = NULL`; custom foods are user-owned) | `nutrients_per_100g` (JSON, missing/null = unknown), `servings`, `allergens`, `tags`, `cost_tier`, `barcode`, **`source`, `source_ref`, `source_label`, `last_verified_at`, `retrieved_at`** (external cache freshness, not verification) |
| `food_logs` ⟳ | Diary entries | `log_date`, `meal`, `food_id`, `grams`, **`nutrients` snapshot**, `source_label` |
| `workout_sessions` ⟳ | Training sessions | `performed_at`, `mode`, `duration_min`, `bodyweight_kg`, `exercises` (JSON sets with reps/weight/duration/RIR/RPE/warm-up), `volume_kg` |
| `body_profiles` ⟳ | Body analysis inputs (health data, separate from preferences) | `age`, `sex`, `height_cm`, `weight_kg`, `target_weight_kg`, `activity_level`, `goal`, `body_fat_pct` |
| `weight_logs` ⟳ | Weigh-ins | `log_date`, `kg` |
| `body_measurements` ⟳ | Tape measurements | `log_date`, `waist_cm`, `chest_cm`, `arms_cm`, `thighs_cm`, `body_fat_pct` |
| `water_logs` ⟳ | Hydration | `log_date`, `ml` |
| `sleep_logs` ⟳ | Sleep, keyed by wake date | `log_date`, `bedtime`, `wake_time`, `duration_min` (server-computed), `quality` (1–5 or null) |
| `supplements` ⟳ / `supplement_logs` ⟳ | Registered supplements and doses | `name`, `brand`, `servings_per_day`, `active` / `log_date`, `supplement_id`, `servings` |
| `recipes` ⟳, `routines` ⟳, `custom_foods` ⟳ | User-created recipes, programs and foods | `name` (+ details in `payload`) |
| `user_settings` ⟳ | Singleton documents: `personalization` profile, `app` settings (theme, widgets, hydration inputs, active routine) | `payload` |

⟳ = synced table. Each has a composite primary key **(`user_id`, `id`)** — a client-chosen id can never reach
another user's row — plus `payload` (the record in the client's shape), `client_updated_at` (last-write-wins),
`synced_at` (server clock, pull cursor) and `deleted` (tombstone). Fields the server queries or calculates with are
also stored as typed columns.

Food logs store a nutrient snapshot so later corrections to a food record never rewrite history.
Nutrients are stored per 100 g; serving conversions happen at log time.

`food_items` doubles as the cache for external databases: ids are `usda-<fdcId>`, `off-<barcode>` and
`fnri-<FNRI id>`. Cached rows are shared (no owner) and are replaced when fetched again.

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

## Migrations

1. `709d0acab2b1` initial schema.
2. `42f1bc1836d6` auth, sync and tracking tables. Recreates `food_logs` and `workout_sessions` with string ids (no production data existed).

## Planned

`progress_photos` (private object storage), normalized `recipe_ingredients`, `reminders`, refresh tokens / sessions, password reset tokens.
