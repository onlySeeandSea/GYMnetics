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
│ app/modules/body        BMR/TDEE/macro engine + /body/targets                 │
│ app/modules/nutrition   food catalogue, logs, nutrient engine, DB adapters    │
│ app/modules/workouts    sessions, volume/e1RM                                 │
│ app/modules/personalization  engine, preferences, events, feedback, patterns │
│ app/modules/scanner     recognizer interface (no model yet)                   │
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
| AI/ML inference | `services/foodRecognition.ts` (interface) | `scanner/service.py` (interface) |
| Recommendation logic | `domain/personalization.ts` | `personalization/service.py` |

No important calculation lives in a React component.

## Data flow in the MVP

The screens read and write a client-side store persisted to `localStorage`. This keeps the MVP fully functional
offline and on the future Android build. The store's shapes mirror the backend schemas, so Milestone 2 replaces the
store's persistence with API calls (plus a local cache for offline logging) without rewriting screens.

The backend already implements the same calculations, food catalogue (seeded from the same dataset via
`scripts/export-foods.mjs`), per-user food logs, workouts and the personalization engine, with tests. Both engines
are tested against the same reference values so they can't drift silently.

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
- PWA manifest included; service worker and offline sync come in Milestone 9, then Capacitor → Android APK.

## Testing strategy

- **Vitest**: every domain calculation (BMR/TDEE/macros, nutrient scaling/aggregation/recipes, workout volume/1RM/PRs/progression, hydration, weight trend) and every personalization rule; plus a React Testing Library onboarding test.
- **Pytest**: backend calculations, API validation, per-user isolation, all Prompt 4 personalization acceptance rules, scanner honesty, export/delete.
- **Playwright**: end-to-end journey on desktop and a mobile viewport, failing on any console error or horizontal overflow.
