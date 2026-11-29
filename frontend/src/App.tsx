import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { useApp } from '@/store/useApp'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { OnboardingPage } from '@/features/body/OnboardingPage'
import { BodyPage } from '@/features/body/BodyPage'
import { NutritionPage } from '@/features/nutrition/NutritionPage'
import { ScannerPage } from '@/features/scanner/ScannerPage'
import { WorkoutsPage } from '@/features/workouts/WorkoutsPage'
import { SupplementsPage } from '@/features/supplements/SupplementsPage'
import { HydrationPage } from '@/features/hydration/HydrationPage'
import { ProgressPage } from '@/features/progress/ProgressPage'
import { PersonalizationPage } from '@/features/personalization/PersonalizationPage'
import { AccountPage, SignInPage } from '@/features/account/AccountPages'
import { useAutoSync } from '@/services/syncRunner'
import { useReminders } from '@/services/reminders'
import { SleepPage } from '@/features/sleep/SleepPage'

function RequireProfile({ children }: { children: React.ReactNode }) {
  const profile = useApp((s) => s.profile)
  return profile ? <>{children}</> : <Navigate to="/onboarding" replace />
}

/** HashRouter keeps routing working from file:// and inside Capacitor's Android WebView. */
export function App() {
  useAutoSync()
  useReminders()
  return (
    <HashRouter>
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
          <Route path="personalization" element={<PersonalizationPage />} />
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
