# Architecture decisions and requirement reconciliation

## Requirement conflicts identified (and how they were resolved)

| # | Conflict | Resolution |
|---|---|---|
| C1 | The kickoff note announced three prompts; four were sent (Prompt 4: adaptive personalization). | Treated all four as one specification. Prompt 3 is the assignment; Prompt 4's "initial implementation" stage is included. |
| C2 | "Do not hardcode data as a replacement for real backend functionality" vs. "use a clearly identified sample food dataset initially" and a frontend-first MVP. | The MVP screens use a local store (localStorage) with backend-shaped records, and the backend implements the same catalogue, logs and engines with migrations and tests. The sample dataset is labelled "Illustrative" everywhere. Wiring screens to the API is the first task of Milestone 2. |
| C3 | "Use relevant Philippine dietary reference values … verify the source and edition before implementation." | The PDRI edition couldn't be verified in this session, so micronutrient references use US IOM/NASEM DRIs (adults 19–50), labelled as such in the UI. PDRI support is a tracked limitation. |
| C4 | "Do not build all modules in one uncontrolled implementation" vs. Prompt 3 asking for features A–G in the first MVP. | Each area is an isolated feature module with its own pure domain logic and tests. Depth is intentionally limited where it would need backend/auth (sharing, photos, notifications). |
| C5 | Personalization "disabled" semantics: what still applies? | When disabled: no behaviour events, no learned/feedback scoring, no suggestions, generic recommendations. Allergies and dietary restrictions still filter results (safety). |
| C6 | shadcn/ui is listed in the stack, but its CLI generates Radix-based files on demand. | Components are written locally in shadcn's pattern (Tailwind + `class-variance-authority` + `tailwind-merge`) without Radix for now. Radix primitives can be added per component when a dialog/popover needs them. |

## Decisions

- **D1 Modular monolith.** One FastAPI app with `modules/<domain>` (models, schemas, service, router) and one React app with `features/<domain>` + `domain/` logic.
- **D2 Pure domain layer in the frontend.** All calculations are plain TypeScript functions (`src/domain`), unit-tested, and mirrored in Python services tested against the same reference values.
- **D3 Mifflin-St Jeor first.** Optional body-fat % is recorded but not used yet; Katch-McArdle can be offered when body fat is known.
- **D4 Goal rules are explicit constants** (deficit/surplus %, g/kg protein, fat share, 0.6 g/kg fat floor, 14 g fiber per 1000 kcal) and shown to the user as assumptions.
- **D5 Nutrients per 100 g, `null` = unknown.** Aggregation reports `unknownCount`; recipes return unknown when no ingredient has data. Logs store a nutrient snapshot.
- **D6 Supplements are counted only through supplement logs**, never also as foods, to avoid double counting (whey protein contributes to protein this way).
- **D7 Weight trend** uses an exponentially weighted moving average (α = 0.1) and least-squares weekly rate, so daily water swings are not read as progress.
- **D8 Progression** uses double progression (reps first, then load: +2.5 kg upper / +5 kg lower body; reduce assistance for assisted calisthenics). Suggestions pre-fill values only.
- **D9 HashRouter + relative asset paths** so the build runs from `file://` and inside Capacitor's WebView without server rewrites.
- **D10 Zustand + localStorage** for MVP persistence: small, typed, offline by default.
- **D11 Tailwind CSS 4** with CSS-variable design tokens for dark (primary) and light themes.
- **D12 SQLite locally, PostgreSQL in production** via `GYMNETICS_DATABASE_URL`; JSON columns are portable across both. Alembic uses batch mode on SQLite.
- **D13 Dev identity header** (`X-User-Id`) to build and test per-user isolation before auth. Never to be enabled in production (`GYMNETICS_ALLOW_DEV_USER_HEADER=false`).
- **D15 Offline-first sync instead of screens calling the API directly.** The local store stays the screens' source of truth; a sync engine reconciles it with the server. This keeps the app instant, works offline (a Capacitor/Android requirement) and needed no screen rewrites.
- **D16 Synced tables = typed columns + client payload.** Typed columns for what the server queries or calculates with; the full client record in `payload` so new client fields don't need a migration to round-trip.
- **D17 Composite primary keys (user_id, id)** on synced tables; ids are client-generated UUIDs.
- **D18 Last-write-wins by client `updatedAt`, pull by server `synced_at`.** Simple and predictable for single-user data; stale writes get the server copy back. Field-level merging can come later if needed.
- **D19 Stdlib scrypt + PyJWT (HS256).** No native build dependencies (works on Windows without compilers). Production refuses to start without a strong secret and disables the dev header.
- **D20 Migration 2 recreates food_logs/workout_sessions** rather than converting integer ids, because no production data existed.
- **D14 No paid services.** USDA FoodData Central (free key) and Open Food Facts (free, no key) are the only external services. Both can be turned off with `GYMNETICS_EXTERNAL_FOODS_ENABLED=false`.
- **D34 Progress photos stay on the device.** They are the most sensitive data in the app, too large for the synced store, and nobody asked for cloud photo storage (which would also cost money). They live in IndexedDB, resized and stripped of EXIF. Optional encrypted backup can come later with explicit consent.
- **D35 Sleep reference is the AASM/SRS adult consensus (7 h or more).** The app reports patterns and suggests seeing a doctor for persistent poor sleep; it never labels a sleep disorder.
- **D32 Token versioning instead of a session table.** One integer per user lets "change password" and "sign out other devices" revoke every older token with no extra lookups. Per-device session lists can come later if needed.
- **D33 In-process rate limiter.** Enough for the single-process monolith; per-address limits are deliberately loose because Philippine mobile networks put many users behind one IP. Move to Redis when running several workers.
- **D29 Reminders are planned on the device, not pushed from the server.** No push service, no account needed, and the plan uses what's already logged locally. Android schedules 48 hours ahead and re-plans on every change; the web shows reminders while the app is open.
- **D30 Notification opt-in is per device and not synced.** Permission belongs to a device, so turning reminders on for a phone doesn't make a laptop start buzzing. The reminder preferences themselves (types, times, frequency) sync with the personalization profile.
- **D31 No water nudges under a fluid restriction**, matching the hydration screen's rule of never suggesting more than a clinician's limit.
- **D26 Hand-written service worker instead of a PWA plugin.** About 40 lines, generated from the build's file list, no Workbox dependency, and the caching rules are easy to read and test.
- **D27 Updates wait for the user.** A new service worker doesn't take over until "Reload" is pressed, so a workout in progress never has its code replaced underneath it.
- **D28 Capacitor bundles the web build** instead of loading a hosted URL, so the Android app works offline from first launch and doesn't depend on a web host. Plain-HTTP backends are allowed only in explicit dev builds (`CAP_DEV_CLEARTEXT=1`).
- **D21 External foods go through the backend, not the browser.** Keeps the USDA key off devices, gives one place for unit mapping and caching, and lets `/food-logs` reference fetched foods. The app stays offline-first: foods you log from a database are saved to My foods and sync like custom foods.
- **D22 Cache external records in `food_items`.** Searches keep working while a source is down; barcode lookups refresh after 30 days and fall back to a stale copy (flagged) when the source is unreachable.
- **D23 Conservative safety for records that don't state allergens or diet.** USDA has no allergen data and neither source classifies diets, so such foods are tagged and excluded from recommendations for users with allergies or restrictions. Open Food Facts traces count as allergens.
- **D24 No FNRI values shipped.** The FNRI tables couldn't be accessed or verified from this environment, and inventing values would break the "never fabricate" rule. Instead there is a validated CSV importer that requires the FCT edition, the person who transcribed each row and the date.
- **D25 Open Food Facts is labelled crowd-sourced and unverified** everywhere it appears, with a prompt to check the package label.
- **D36 Weekly volume uses fractional set counting against a 10–20 sets reference.** A set counts fully for the exercise's primary muscle and half for each secondary group, the common approach in volume research; two muscles in the same group count once. The range comes from Schoenfeld et al. 2017 and Baz-Valle et al. 2022 and is shown as a reference, never as a rule.
- **D37 Stalls are judged on estimated 1RM over sessions, not weeks.** Comparing the best of the last 3 sessions with the best before them (1 % tolerance, 5 sessions minimum) works for any training frequency and ignores single bad days. The app suggests a lighter week or a substitute; it never changes a plan on its own.
- **D38 Schedule suggestions ask first.** Like meal-time suggestions, a detected workout pattern is offered as a suggestion and only applied when the user taps it.
- **D39 Pages load on demand, but are all precached.** Route-level code splitting makes the first screen faster on slow phones; the service worker still downloads every chunk in the background, so offline use is unchanged. A missing chunk after a deploy triggers one reload, then a recoverable error message.
- **D40 Back button minimizes on the dashboard instead of exiting.** Matches Android 12+ behaviour for launcher activities and keeps an unfinished workout in memory. Open panels register with a small back-handler stack so each closes before navigation happens.
- **D41 Restoring a backup merges, never replaces.** Replacing would silently delete anything logged since the backup. Merging uses the same newer-copy-wins rule as sync, re-stamps restored records so they upload, and drops their tombstones so a restored record isn't deleted again. Backups are unencrypted JSON for portability; photos stay out, as in D34.
- **D42 Claude (Anthropic API) is the AI provider.** Chosen by the owner. Calls go through the backend with the official SDK so the key never reaches devices (same reasoning as D21). The assistant is off until a key is set and never falls back to other credentials on the machine.
- **D43 The assistant reads a server-built summary, not raw records or client-sent data.** The server builds it from the user's synced rows, so answers can't be grounded on another user's data or on numbers a client made up. The summary leaves out identity, photos and notes, and marks unknown nutrients so totals aren't presented as complete.
- **D44 Consent per device, no stored transcripts, a daily cap.** Health data goes to a third party only after the user agrees on that device. Not storing conversations keeps the server's privacy footprint unchanged. The daily cap keeps the owner's bill predictable.
- **D45 The photo model names foods; records supply nutrients.** Claude returns names, local names and estimated grams, never calories, and the user picks the matching food record. This keeps the "nutrients come from records" rule (and source labels) intact and makes a wrong guess easy to see and fix. Matching runs on the device so it includes the user's own foods.
- **D46 The app is free and AI stays off for now.** The owner chose to keep GYMnetics free and not pay for API use. The AI code stays in place behind the server key, and the app hides AI features the server doesn't offer, so users never meet a dead end.
