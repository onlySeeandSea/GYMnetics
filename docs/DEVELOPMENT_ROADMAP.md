# Development roadmap

Legend: ✅ done · 🟡 partial · ⏳ planned

| Milestone | Scope | Status |
|---|---|---|
| M0 | Project inspection, architecture, environment | ✅ |
| M1 | Functional responsive UI, design system, dashboard, essential workflows | ✅ (this MVP) |
| M2 | Backend integration: auth, user profiles, wire screens to API, offline cache | ✅ accounts + offline-first sync |
| M3 | BMR/TDEE engine and comprehensive nutrition logging | 🟡 engine done (both layers); logging done locally |
| M4 | Food databases (USDA FDC, Open Food Facts, FNRI Filipino), barcode, recipes server-side | ✅ USDA + OFF search, barcode lookup, cache, FNRI importer (data entry pending) |
| M5 | AI food recognition and scanning (model, evaluation, portion estimation research) | 🟡 workflow + service interface |
| M6 | Workout builder, hypertrophy/strength/calisthenics progression | 🟡 most done locally |
| M7 | Hydration, supplements, habits and notifications | 🟡 tracking done, notifications pending |
| M8 | Progress analytics and AI assistant | 🟡 analytics done, assistant pending |
| M9 | PWA and Android APK (Capacitor) | ⏳ manifest + hash routing ready |
| P4 | Adaptive personalization | 🟡 initial stage done; next stage partial |

## M2 acceptance (done)

1. Email/password auth with salted scrypt hashes and signed tokens; dev header disabled in production. ✅
2. Tables + migration for body profiles, weights, measurements, supplements, water, recipes, routines, custom foods, settings. ✅
3. Offline-first sync engine with retry (on edit, interval, reconnect). ✅
4. Account deletion through the API from the Personalization control center. ✅
5. Tests: auth, isolation, sync conflict/tombstone rules, E2E two-device sync against the real backend. ✅

## M4 acceptance (done)

1. USDA FoodData Central and Open Food Facts adapters with unit-safe nutrient mapping; unknown stays unknown. ✅
2. Combined search endpoint with per-source status; barcode lookup with GTIN validation; local cache with stale fallback. ✅
3. Validated FNRI CSV importer with provenance (edition, transcriber, date). Data entry by a person is pending. ✅
4. App: database search, barcode lookup (typed or from a photo), source badges and data warnings, database foods saved to My foods. ✅
5. Tests: adapters, mapping, cache, importer, UI, and an E2E journey against the real backend with mocked APIs. ✅

## Recommended next milestone: M9 — PWA and Android (Capacitor)

Service worker for offline loading, installable PWA, Capacitor Android project and APK build instructions. M6/M7
follow-ups (notifications, habit reminders) fit naturally after that because they need the native shell.
