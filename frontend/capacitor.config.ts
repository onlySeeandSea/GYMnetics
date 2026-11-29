import type { CapacitorConfig } from '@capacitor/cli'

// Android app shell. The web build (dist/) is bundled into the APK, so the app opens and works offline;
// accounts and sync talk to the backend at VITE_API_URL (set it when building, see docs/ANDROID.md).
// CAP_DEV_CLEARTEXT=1 allows plain-http backends (e.g. http://10.0.2.2:8000 from the emulator) for local testing only.
const devCleartext = process.env.CAP_DEV_CLEARTEXT === '1'

const config: CapacitorConfig = {
  appId: 'com.gymnetics.app',
  appName: 'GYMnetics',
  webDir: 'dist',
  backgroundColor: '#0a0b0d',
  server: { androidScheme: 'https', ...(devCleartext ? { cleartext: true } : {}) },
  android: { allowMixedContent: devCleartext },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_gymnetics', iconColor: '#22c55e' },
  },
}

export default config
