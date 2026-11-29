# Project overview

**GYMnetics** is a personal fitness intelligence platform, not just a workout tracker. It helps users understand
their bodies, what they eat, how they train and how they progress.

- **Brand statement:** Genetics set the starting point. Discipline builds the results.
- **Motto:** DISCIPLINE IS THE KEY.
- **Visual direction:** modern, minimal, athletic, scientific, data-driven. Dark theme first (charcoal/near-black, green accent), light theme second.

## The integrated systems

1. Body analysis and personalized calorie calculations
2. Macro and micronutrient management
3. AI food recognition and nutrition estimation
4. Food database and meal management (USDA FDC, Open Food Facts, Filipino foods)
5. Food alternatives and recipe recommendations
6. Supplement management
7. Personalized hydration
8. Gym and strength progression
9. Calisthenics progression
10. Body measurements and progress analytics
11. AI fitness and nutrition assistant
12. Daily reminders and habit tracking
13. Adaptive personalization engine (learns each user's habits, under the user's control)

## Principles that shape every feature

- Accuracy over AI demos. Validated equations, source-attributed nutrient data, unknown ≠ zero.
- Never fabricate: no fake recognition results, no invented user data, no medical diagnoses.
- Estimates are labelled as estimates and confirmed by the user.
- Users stay in control: explicit preferences beat learned ones; personalization can be turned off, reset, exported and deleted.
- Learning never changes calorie or nutrient targets; only validated calculations from updated profile data do.

## Feature status (MVP)

| Area | Status |
|---|---|
| Branding, responsive nav (sidebar + mobile bottom bar), dark/light themes | Done |
| Onboarding, body profile, BMR/TDEE/macro/fiber targets with assumptions | Done |
| Nutrition diary, servings/weights, macro + 20 micronutrients, history, weekly report | Done (sample dataset) |
| Custom foods, favorites, recipe builder with per-serving breakdown | Done (local) |
| Food scanner workflow (camera/upload → identify → portion → confirm) | Workflow done; **no recognition model** |
| Workouts: hypertrophy/strength/calisthenics modes, library, routines, sets/reps/weight/RIR, rest timer, PRs, history, progression suggestions, weekly sets per muscle, stalled-lift detection | Done |
| Supplements: registration, daily logging, nutrients counted once, upper-limit warnings | Done |
| Hydration: personalized estimate, fluid-restriction handling, logging, history | Done |
| Progress: weight with trend line, measurements, training volume, nutrition consistency | Done |
| Personalization (initial stage + parts of next stage) | Done (rule-based) |
| Backend API: body, foods, food logs, workouts, personalization, scanner boundary, export/delete | Done |
| AI assistant on Gemini or Claude, grounded in the user's synced data (needs a server API key) | Done |
| Backup file download and restore (merge, newer copy wins), also from first-time setup | Done |
| Accounts and offline-first sync across devices | Done |
| External food databases (USDA, Open Food Facts), barcode lookup, FNRI importer | Done (FNRI data entry pending) |
| Installable PWA with offline support; Android project (Capacitor) | Done (APK built in Android Studio) |
| Smart reminders (meals, water, supplements, workouts) | Done |
| Sleep tracking; private on-device progress photos | Done |
| Food photo recognition on Gemini or Claude: names and estimated grams, matched to food records, confirmed by the user | Done (accuracy not yet measured) |
