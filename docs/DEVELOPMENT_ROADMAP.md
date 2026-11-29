# Development roadmap

Legend: ✅ done · 🟡 partial · ⏳ planned

| Milestone | Scope | Status |
|---|---|---|
| M0 | Project inspection, architecture, environment | ✅ |
| M1 | Functional responsive UI, design system, dashboard, essential workflows | ✅ (this MVP) |
| M2 | Backend integration: auth, user profiles, wire screens to API, offline cache | 🟡 backend foundation + tests done |
| M3 | BMR/TDEE engine and comprehensive nutrition logging | 🟡 engine done (both layers); logging done locally |
| M4 | Food databases (USDA FDC, Open Food Facts, FNRI Filipino), barcode, recipes server-side | ⏳ adapters stubbed |
| M5 | AI food recognition and scanning (model, evaluation, portion estimation research) | 🟡 workflow + service interface |
| M6 | Workout builder, hypertrophy/strength/calisthenics progression | 🟡 most done locally |
| M7 | Hydration, supplements, habits and notifications | 🟡 tracking done, notifications pending |
| M8 | Progress analytics and AI assistant | 🟡 analytics done, assistant pending |
| M9 | PWA and Android APK (Capacitor) | ⏳ manifest + hash routing ready |
| P4 | Adaptive personalization | 🟡 initial stage done; next stage partial |

## Recommended next milestone: M2 — accounts and API wiring

Acceptance criteria:
1. Email/password (or OAuth) auth with hashed passwords and short-lived tokens; dev header disabled outside dev.
2. Tables + migrations for body profiles, weights, measurements, supplements, water, recipes, routines.
3. A repository layer in the frontend that reads/writes through the API with a local cache and retry queue.
4. Data export/delete through the API reflected in the Personalization control center.
5. Tests: API contract tests, auth/isolation tests, E2E against the real backend.
