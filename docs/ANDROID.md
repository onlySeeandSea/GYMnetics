# Android app and installable web app

GYMnetics ships two ways besides the website:

- **Installable web app (PWA).** Any production build registers a service worker. The app then opens with no
  network, can be installed from the browser ("Install app" / "Add to Home Screen", or **Account & sync → Install the
  app**), and shows a "new version is ready" prompt after a release instead of swapping code mid-session.
- **Android app (Capacitor).** `frontend/android` is a native Android Studio project that wraps the same build. The
  web files are bundled inside the APK, so it works offline from the first launch.

## Build the Android app (Windows, macOS or Linux)

You need [Android Studio](https://developer.android.com/studio) (it includes the Android SDK and a JDK 21).

```bash
cd frontend
npm install
# Point the app at your backend. It must be HTTPS for a release build.
# Windows PowerShell:  $env:VITE_API_URL="https://api.your-domain.com/api"
# macOS/Linux:         export VITE_API_URL=https://api.your-domain.com/api
npm run android:sync     # builds the web app and copies it into android/
npm run android:open     # opens the project in Android Studio
```

In Android Studio: **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. The debug APK lands in
`frontend/android/app/build/outputs/apk/debug/`. Install it with `adb install app-debug.apk` or by copying it to the
phone. Run `npm run android:sync` again after every web change.

Without `VITE_API_URL` the app still works fully offline on the phone; only accounts and sync are unavailable.
The GitHub Actions build reads the repository variable `VITE_API_URL`; see [DEPLOYMENT.md](DEPLOYMENT.md) for a free HTTPS backend.

### Testing against a backend on your computer

The Android emulator reaches your computer at `10.0.2.2`. Plain HTTP is blocked by Android unless you opt in for
local testing:

```bash
# macOS/Linux (PowerShell: $env:CAP_DEV_CLEARTEXT="1"; $env:VITE_API_URL="http://10.0.2.2:8000/api")
CAP_DEV_CLEARTEXT=1 VITE_API_URL=http://10.0.2.2:8000/api npm run android:sync
```

Never ship a build made with `CAP_DEV_CLEARTEXT=1`. The backend already allows the app's origins
(`https://localhost`, `capacitor://localhost`) in CORS.

### Release (Play Store or sideloading)

1. In Android Studio: **Build → Generate Signed App Bundle or APK**, create a keystore, and keep it safe (losing it
   means you can't publish updates).
2. Bump `versionCode` and `versionName` in `frontend/android/app/build.gradle` for each release.
3. Use an HTTPS backend with `GYMNETICS_ENVIRONMENT=production` and a strong `GYMNETICS_JWT_SECRET`.

## Icons and splash screen

`npm run icons` re-renders every icon from the barbell mark: PWA icons in `public/icons/` (including a maskable
one), Android launcher icons (`mipmap-*`, adaptive icon foreground on a `#0A0B0D` background) and the splash images.

## Permissions

- `INTERNET`: sync and food databases.
- `CAMERA`: food scanner and barcode photos. Android asks the first time the camera is used. Photos stay on the device.
- `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `WAKE_LOCK` (added by the Local Notifications plugin): reminders. Android 13+ asks when you press "Turn on reminders on this device".

## Back button and returning to the app

- The back button closes an open menu first, then goes back a screen. On a screen opened directly (for example from a
  reminder) it goes to the dashboard. On the dashboard it leaves the app (minimizes it, so a workout in progress is kept).
- When the app comes back to the foreground it syncs and re-plans reminders for the next 48 hours.
- Uses the official `@capacitor/app` plugin. Not yet tried on a device (no Android SDK in the build environment).

## Offline behaviour

| | Website / PWA | Android app |
|---|---|---|
| App opens offline | After the first visit (service worker cache) | Always (files inside the APK) |
| Your data offline | Yes, stored on the device | Yes, stored on the device |
| Sync | Automatic when back online | Automatic when back online |
| Food database search, barcode lookup | Needs a connection | Needs a connection |
| Updates | "New version ready → Reload" prompt | New APK |
