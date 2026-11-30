# Development roadmap

Legend: ✅ done · 🟡 partial · ⏳ planned

| Milestone | Scope | Status |
|---|---|---|
| M0 | Project inspection, architecture, environment | ✅ |
| M1 | Functional responsive UI, design system, dashboard, essential workflows | ✅ (this MVP) |
| M2 | Backend integration: auth, user profiles, wire screens to API, offline cache | ✅ accounts + offline-first sync + security (rate limits, password change, sign out other devices) |
| M3 | BMR/TDEE engine and comprehensive nutrition logging | 🟡 engine done (both layers); logging done locally |
| M4 | Food databases (USDA FDC, Open Food Facts, FNRI Filipino), barcode, recipes server-side | ✅ USDA + OFF search, barcode lookup, cache, FNRI importer (data entry pending) |
| M5 | AI food recognition and scanning (model, evaluation, portion estimation research) | 🟡 Gemini/Claude recognition + matching + confirm flow; accuracy evaluation pending |
| M6 | Workout builder, hypertrophy/strength/calisthenics progression | ✅ routines, progression, PRs, weekly sets per muscle, stall detection |
| M7 | Hydration, supplements, habits and notifications | ✅ tracking + smart reminders (Android local notifications, web while open) |
| M8 | Progress analytics and AI assistant | ✅ analytics + assistant on Gemini or Claude (needs an API key on the server) |
| M9 | PWA and Android APK (Capacitor) | ✅ offline PWA + Android project (APK built in Android Studio) |
| P4 | Adaptive personalization | 🟡 initial stage done; next stage done except the context-aware assistant (needs an AI provider) |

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

## M9 acceptance (done)

1. Installable PWA: icons (incl. maskable), shortcuts, service worker precaching the app shell, offline start, update prompt, install button. ✅
2. Android project via Capacitor with app id `com.gymnetics.app`, launcher icons, splash, camera permission, build scripts and instructions. ✅
3. Tests: service-worker builder unit tests; E2E that installs the service worker on a production build and reloads offline. ✅
4. Not verified: compiling the APK and running it on a device (no Android SDK in the build environment).

## M7 acceptance (done)

1. Reminder planning for meals, water, supplements and workouts from saved preferences and schedules. ✅
2. Suppression of reminders for things already logged; water reminders by pace; none under a fluid restriction. ✅
3. Delivery: Android local notifications (48 h ahead, re-planned on change); web notifications while open; tap opens the right screen. ✅
4. Opt-in per device with permission requested only on a button press; test reminder; upcoming list. ✅
5. Tests: planning rules, delivery and deduplication, permission flow, fake-clock E2E. ✅

## Recommended next steps

The app is free, with AI on Gemini's free tier when the server has a key (D47). Next: measure answer quality and photo
accuracy with real questions and weighed meals, build and test the Android APK on a device (needs Android Studio on
your computer), and more UI/UX work. Free hosting for the API is ready to set up ([DEPLOYMENT.md](DEPLOYMENT.md)).
