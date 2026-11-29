import { lazy, Suspense } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout, PageLoading } from '@/components/Layout'
import { useApp } from '@/store/useApp'
import { useAutoSync } from '@/services/syncRunner'
import { useReminders } from '@/services/reminders'
import { useNativeBackButton } from '@/native/backButton'
import { useServerFeatures } from '@/services/features'

// Each page is its own chunk so the first screen loads only what it needs. The service worker precaches every chunk,
// so pages still open offline.
const RELOAD_KEY = 'gymnetics:chunk-reload'
// If a chunk is missing because a new version was deployed while this tab was open, reload once to get the new files.
const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() =>
    load().then(
      (m) => { sessionStorage.removeItem(RELOAD_KEY); return { default: m[name] } },
      (err) => {
        if (navigator.onLine && !sessionStorage.getItem(RELOAD_KEY)) {
          sessionStorage.setItem(RELOAD_KEY, '1')
          location.reload()
          return new Promise<never>(() => {})
        }
        throw err
      },
    ),
  )
// The two possible first screens start downloading with the app, in parallel with it, to keep the first load short.
const loadDashboard = () => import('@/features/dashboard/DashboardPage')
const loadOnboarding = () => import('@/features/body/OnboardingPage')
void loadDashboard().catch(() => {})
void loadOnboarding().catch(() => {})
const DashboardPage = page(loadDashboard, 'DashboardPage')
const OnboardingPage = page(loadOnboarding, 'OnboardingPage')
const BodyPage = page(() => import('@/features/body/BodyPage'), 'BodyPage')
const NutritionPage = page(() => import('@/features/nutrition/NutritionPage'), 'NutritionPage')
const ScannerPage = page(() => import('@/features/scanner/ScannerPage'), 'ScannerPage')
const WorkoutsPage = page(() => import('@/features/workouts/WorkoutsPage'), 'WorkoutsPage')
const SupplementsPage = page(() => import('@/features/supplements/SupplementsPage'), 'SupplementsPage')
const HydrationPage = page(() => import('@/features/hydration/HydrationPage'), 'HydrationPage')
const ProgressPage = page(() => import('@/features/progress/ProgressPage'), 'ProgressPage')
const SleepPage = page(() => import('@/features/sleep/SleepPage'), 'SleepPage')
const PersonalizationPage = page(() => import('@/features/personalization/PersonalizationPage'), 'PersonalizationPage')
const AccountPage = page(() => import('@/features/account/AccountPages'), 'AccountPage')
const AssistantPage = page(() => import('@/features/assistant/AssistantPage'), 'AssistantPage')
const SignInPage = page(() => import('@/features/account/AccountPages'), 'SignInPage')

function RequireProfile({ children }: { children: React.ReactNode }) {
  const profile = useApp((s) => s.profile)
  return profile ? <>{children}</> : <Navigate to="/onboarding" replace />
}

/** HashRouter keeps routing working from file:// and inside Capacitor's Android WebView. */
export function App() {
  useAutoSync()
  useReminders()
  useNativeBackButton()
  useServerFeatures()
  return (
    <HashRouter>
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/signin" element={<SignInPage />} />
        <Route element={<RequireProfile><Layout /></RequireProfile>}>
          <Route index element={<DashboardPage />} />
          <Route path="body" element={<BodyPage />} />
          <Route path="nutrition" element={<NutritionPage />} />
          <Route path="scanner" element={<ScannerPage />} />
          <Route path="workouts" element={<WorkoutsPage />} />
          <Route path="supplements" element={<SupplementsPage />} />
          <Route path="hydration" element={<HydrationPage />} />
          <Route path="progress" element={<ProgressPage />} />
          <Route path="sleep" element={<SleepPage />} />
          <Route path="assistant" element={<AssistantPage />} />
          <Route path="personalization" element={<PersonalizationPage />} />
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </HashRouter>
  )
}
