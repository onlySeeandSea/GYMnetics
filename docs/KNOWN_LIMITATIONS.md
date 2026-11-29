# Known limitations (MVP)

## Prototype / demo data
- **Food dataset is illustrative.** ~21 foods with approximate per-100 g values modelled on USDA FoodData Central SR Legacy entries, not verified record by record. Filipino dishes (bangus micronutrients, pandesal, adobo, sinigang) are rough estimates pending FNRI verification. Every food shows an "Illustrative" badge.
- **Demo records** (six weeks of weight, workouts, meals, water) are generated on request, tagged "Demo", and removable in one click.
- **Supplement presets** are typical label values; users should enter their own label.

## Not implemented yet
- **Food recognition model.** The scanner workflow is real; recognition is not. The backend returns no candidates and the UI asks for manual identification.
- Account extras: email verification, password reset, refresh tokens/session revocation, login rate limiting. The access token lives in local storage (fine for the PWA/Android app; move to secure storage via Capacitor later).
- Sync is last-write-wins per record; simultaneous edits of the same record on two devices keep the later one. Behaviour events learned on one device aren't copied to others (the server rebuilds its own from synced logs).
- Recipe sharing between users.
- USDA FDC, Open Food Facts and Filipino database adapters (interfaces only); barcode scanning.
- Philippine PDRI reference values (US IOM DRIs used meanwhile); age/pregnancy-specific references.
- AI fitness and nutrition assistant.
- Push notifications / reminders delivery (preferences are saved), sleep tracking.
- Progress photos, exercise video demonstrations.
- PWA service worker / offline sync; Capacitor Android project.
- Personalization "next stage" items partly done (events, feedback, meal-time patterns, suggestions); workout-schedule pattern detection and context-aware assistant are not.

## Other
- Large JS bundle (~600 kB minified) — route-level code splitting planned.
- Calorie targets are population estimates. Users should recalibrate from their weight trend.
