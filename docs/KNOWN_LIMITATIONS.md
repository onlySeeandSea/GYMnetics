# Known limitations (MVP)

## Prototype / demo data
- **Food dataset is illustrative.** ~21 foods with approximate per-100 g values modelled on USDA FoodData Central SR Legacy entries, not verified record by record. Filipino dishes (bangus micronutrients, pandesal, adobo, sinigang) are rough estimates pending FNRI verification. Every food shows an "Illustrative" badge.
- **Demo records** (six weeks of weight, workouts, meals, water) are generated on request, tagged "Demo", and removable in one click.
- **Supplement presets** are typical label values; users should enter their own label.

## Not implemented yet
- **Food recognition accuracy is unmeasured.** With a Gemini or Anthropic key, the model names the foods in a photo and estimates grams; without one, identification is manual. Identification accuracy and portion error haven't been measured on real meals yet, and the local catalogue is small (21 illustrative foods plus your own and cached database foods), so many dishes need a database search to match.
- Account extras: email verification and "forgot password" (both need an email-sending service, which needs your approval), refresh tokens, a per-device session list. Rate limits are kept in memory per API process, so several workers or servers need a shared store such as Redis. The access token lives in local storage (fine for the PWA/Android app; move to secure storage via Capacitor later).
- Sync is last-write-wins per record; simultaneous edits of the same record on two devices keep the later one. Behaviour events learned on one device aren't copied to others (the server rebuilds its own from synced logs).
- Recipe sharing between users.
- **Filipino food data.** The FNRI importer is ready, but no FNRI rows are included: someone needs to transcribe them from the official tables (`backend/data/fnri_template.csv`).
- USDA search covers Foundation, SR Legacy and Survey (FNDDS) foods; USDA branded foods aren't searched (Open Food Facts covers packaged foods). USDA needs a free API key on the server; without it the app shows "isn't set up".
- Barcode reading from photos uses the browser's BarcodeDetector (Chrome on Android, not Safari/Firefox); typing the digits works everywhere. No live camera barcode scanner yet.
- Open Food Facts data is crowd-sourced and its search is rate-limited (about 10 searches a minute per server).
- External food data was verified against mocked API responses that follow each API's documented format; live calls weren't possible from the build environment.
- Philippine PDRI reference values (US IOM DRIs used meanwhile); age/pregnancy-specific references.
- AI assistant answer quality not yet measured with an eval set, and not yet run against the live API from the build environment (see docs/AI_ASSISTANT.md).
- Exercise video demonstrations.
- Progress photos are not in backups or sync: losing or resetting the device loses them. Backups are plain, unencrypted JSON, so keep the file somewhere private. Sleep is entered by hand (no wearable import).
- **No APK built yet.** The Android project is generated and configured, but the build environment had no Android SDK, so it hasn't been compiled or run on a device. Build it in Android Studio (docs/ANDROID.md) and report anything odd, especially camera access and the status-bar area.
- **Web reminders only arrive while GYMnetics is open** (a tab or the installed app window). Browsers can't schedule notifications for later without a push server; the Android app has no such limit. Reminders are also planned at most 48 hours ahead on Android, so a phone where the app isn't opened for two days stops reminding until it is (opening or switching back to it re-plans).
- Reminder times follow the device's clock and time zone.
- Native extras not added yet: server push notifications, secure token storage, iOS project. Back-button handling is written and unit-tested but not tried on a device.
- Personalization "next stage" items done except the context-aware assistant, which needs an AI provider.
- Weekly sets per muscle rely on each exercise's built-in muscle list; custom exercises without one aren't counted. The 10–20 sets range is a general reference for muscle growth, not an individual prescription. Stall detection for weighted bodyweight exercises uses the added weight only.

## Other
- The shared app code is about 390 kB minified (127 kB compressed) and the chart library about 345 kB, loaded only on pages with charts. Pages are split; the chart library could be trimmed further.
- Calorie targets are population estimates. Users should recalibrate from their weight trend.
- **The Android APK needs a server address.** Built without `VITE_API_URL`, the phone app works offline, but sign-in, sync, food database search and all AI features say they need the server. [DEPLOYMENT.md](DEPLOYMENT.md) puts the backend online for free and bakes its address into the APK.
- **Free hosting sleeps.** On Render's free plan the server sleeps after 15 idle minutes; the next request takes about a minute. Sign-in rate limits are counted per connecting address, which many users can share behind Render's proxy.
- **lb progression steps.** Suggested weight increases are computed in kg (2.5 kg steps), so in lb they show as about 5.5 lb rather than a round 5 lb.
