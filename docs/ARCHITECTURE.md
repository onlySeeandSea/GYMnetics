# Architecture

GYMnetics is a **modular monolith**: one frontend and one backend, each split into internal modules with clear
boundaries. Microservices are deliberately avoided until a concrete need appears.

```
┌──────────────────────── frontend (React + TS + Vite) ────────────────────────┐
│ features/*        screens (presentation only)                                │
│ components/ui     reusable shadcn-style primitives                           │
│ store/            Zustand store (MVP persistence: localStorage) + selectors  │
│ services/         API client, food-recognition interface                     │
│ domain/           PURE logic: body, nutrients, workout, hydration, progress, │
│                   personalization  ← all calculations live here, tested      │
│ data/             sample foods (illustrative), exercises, routines, demo gen │
└──────────────────────────────────────────────────────────────────────────────┘
                 │  /api (JSON over HTTP, Vite proxy in dev)
┌──────────────────────── backend (FastAPI) ───────────────────────────────────┐
│ app/core          settings (env vars), DB engine/session                     │
│ app/modules/users       identity (dev header), export/delete account         │
│ app/modules/assistant   AI assistant: data summary, prompt, Gemini/Claude    │
│ app/modules/body        BMR/TDEE/macro engine + /body/targets                 │
│ app/modules/nutrition   food catalogue + cache, logs, nutrient engine,        │
│                         USDA/OFF adapters (external/), barcode, FNRI import   │
│ app/modules/workouts    sessions, volume/e1RM                                 │
│ app/modules/personalization  engine, preferences, events, feedback, patterns │
│ app/modules/scanner     food photo recognition (Gemini/Claude, or none)       │
│ alembic/          migrations                                                 │
└──────────────────────────────────────────────────────────────────────────────┘
                 │ SQLAlchemy
          SQLite (local) / PostgreSQL (production, docker-compose)
```

## Separation of concerns

| Concern | Frontend | Backend |
|---|---|---|
| Presentation | `features/*`, `components/*` | — |
| Business logic / calculations | `domain/*` (pure TS) | `modules/*/service.py` |
| API communication | `services/api.ts`, `services/foodRecognition.ts` | `modules/*/router.py` |
| Data access | `store/` (local) | SQLAlchemy models + sessions |
| Nutrition calculations | `domain/nutrients.ts`, `domain/body.ts` | `nutrition/service.py`, `body/service.py` |
| Workout calculations | `domain/workout.ts` | `workouts/service.py` |
| Training analysis (weekly sets per muscle, stalls, schedule pattern) | `domain/training.ts` | client only |
| AI/ML inference | `services/foodRecognition.ts` (interface) | `scanner/service.py` (interface) |
| Recommendation logic | `domain/personalization.ts` | `personalization/service.py` |

No important calculation lives in a React component.

## Data flow: offline-first with two-way sync

```
screens ─► Zustand store (localStorage) ─► stamps updatedAt / writes tombstones
                     ▲                                   │
       mergeResponse │                                   │ collectChanges
                     │        POST /api/sync             ▼
                 syncRunner ◄────────────────────► FastAPI sync service ─► per-entity tables
            (2.5 s after edits, every 60 s, on reconnect, "Sync now")
```

- Screens never wait on the network. They read and write the local store, so the app works offline and inside Capacitor.
- When signed in, `services/syncRunner.ts` pushes records changed since the last push plus deletions, and pulls
  everything the server stored since its last `server_time` cursor.
- Conflicts: last write wins by the record's `updatedAt`. A stale write is refused and the server copy is returned.
- Pull uses the server's clock (`synced_at`), so a device with a wrong clock can't miss other devices' changes.
- Records created through the regular API (e.g. `POST /api/food-logs`) store a client-shaped payload, so they appear on devices too.
- Synced food logs and workouts feed the server's behaviour events and the synced preference profile is mirrored into
  `user_preferences`, so server-side personalization works on the same data.
- Demo records never leave the device.

The backend implements the same calculations, food catalogue (seeded from the same dataset via
`scripts/export-foods.mjs`) and the personalization engine, tested against the same reference values as the frontend.

## Authentication

- `POST /api/auth/register` and `/api/auth/login` return an HS256 access token (14 days). Passwords are hashed with
  salted scrypt (Python stdlib). The token is kept in the app's local storage and sent as `Authorization: Bearer`.
- The `X-User-Id` header remains for local scripts and tests only and is disabled when `GYMNETICS_ENVIRONMENT=production`,
  which also refuses to start without a strong `GYMNETICS_JWT_SECRET`.

## AI/ML integration

```
photo ──► FoodRecognizer (CV model) ──► candidate food IDs + confidence
                                              │
                         user confirms / corrects foods and portions
                                              │
                          nutrition service ──► nutrients from verified food records
```

- Vision never produces nutrient numbers. It only proposes candidate foods.
- `NoModelRecognizer` returns zero candidates and says so; nothing is fabricated.
- To add a model: implement `FoodRecognizer` in `backend/app/modules/scanner/service.py` (e.g. PyTorch + OpenCV
  classifier fine-tuned on Food-101 plus Filipino dishes), register it in `get_recognizer()`. The frontend's
  `BackendRecognizer` already calls `/api/scanner/recognize`.
- Images are processed in memory and not stored. External services require an explicit consent mechanism first.

## Personalization pipeline

`interaction → event (only when enabled) → pattern analysis → preference detection → confidence (low/medium/high)
→ ask the user (high) → profile update → recommendations with reasons → feedback → refinement`

- Hard filters (allergies, restrictions) always apply.
- Status ranking: explicit > confirmed > inferred > observation. Inference never overwrites a stronger status.
- Allergies/restrictions can only be set explicitly.
- Disabled = no event collection, no learned/feedback scoring, no suggestions.
- The engine reads targets; it never writes them.

## Mobile strategy

- Responsive layout with a mobile bottom navigation and safe-area insets.
- Relative asset paths (`base: './'`) and `HashRouter` so the built app works from `file://` and inside Capacitor.
- PWA: manifest with icons and shortcuts; a service worker generated at build time (`src/pwa/serviceWorker.ts`, Vite
  plugin in `vite.config.ts`) precaches the app shell, never caches `/api/`, and waits for the user before updating.
- Android: Capacitor project in `frontend/android` bundles `dist/`. The service worker is skipped inside the native
  app. See [ANDROID.md](ANDROID.md).

## Testing strategy

- **Vitest**: every domain calculation (BMR/TDEE/macros, nutrient scaling/aggregation/recipes, workout volume/1RM/PRs/progression, weekly sets per muscle, stall and schedule detection, hydration, weight trend) and every personalization rule; plus a React Testing Library onboarding test.
- **Pytest**: backend calculations, API validation, per-user isolation, all Prompt 4 personalization acceptance rules, scanner honesty, export/delete.
- **Playwright**: end-to-end journey on desktop and a mobile viewport, failing on any console error or horizontal overflow.
