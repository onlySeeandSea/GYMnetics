import { Component, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { useBackHandler } from '@/native/backButton'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Activity, Apple, BedDouble, Camera, CircleUser, Dumbbell, Droplets, LayoutDashboard, LineChart, Menu, Moon, Pill, SlidersHorizontal, Sparkles, Sun, User, X } from 'lucide-react'
import { useApp } from '@/store/useApp'
import { cn } from '@/lib/utils'
import { Logo } from './Logo'
import { SyncStatus } from '@/features/account/AccountPanel'
import { UpdateBanner } from '@/pwa/PwaBanners'

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, primary: true },
  { to: '/nutrition', label: 'Nutrition', icon: Apple, primary: true },
  { to: '/scanner', label: 'Scanner', icon: Camera, primary: true },
  { to: '/workouts', label: 'Workouts', icon: Dumbbell, primary: true },
  { to: '/progress', label: 'Progress', icon: LineChart, primary: true },
  { to: '/body', label: 'Body analysis', icon: User },
  { to: '/supplements', label: 'Supplements', icon: Pill },
  { to: '/hydration', label: 'Hydration', icon: Droplets },
  { to: '/sleep', label: 'Sleep', icon: BedDouble },
  { to: '/assistant', label: 'Assistant', icon: Sparkles, needs: 'assistant' as const },
  { to: '/personalization', label: 'Personalization', icon: SlidersHorizontal },
  { to: '/account', label: 'Account & sync', icon: CircleUser },
]

function ThemeToggle() {
  const theme = useApp((s) => s.theme)
  const setTheme = useApp((s) => s.setTheme)
  return (
    <button
      type="button"
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      className="grid size-9 place-items-center rounded-lg border border-border text-muted hover:text-foreground cursor-pointer"
    >
      {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  )
}

export function Layout() {
  const theme = useApp((s) => s.theme)
  const [moreOpen, setMoreOpen] = useState(false)
  const loc = useLocation()
  const features = useApp((s) => s.serverFeatures)
  // Hide features this server doesn't offer (the AI ones need an API key), so there are no dead ends.
  const nav = NAV.filter((n) => !('needs' in n) || features[n.needs as keyof typeof features])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0a0b0d' : '#f6f7f8')
  }, [theme])
  useEffect(() => setMoreOpen(false), [loc.pathname])
  const closeMore = useCallback(() => setMoreOpen(false), [])
  useBackHandler(moreOpen, closeMore)
  useEffect(() => {
    if (!moreOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeMore() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moreOpen, closeMore])

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[240px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-border bg-surface lg:flex">
        <div className="px-5 py-5"><Logo /></div>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="Main">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors', isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-2 hover:text-foreground')}>
              <n.icon className="size-4" />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-border px-5 py-4">
          <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-accent">Discipline is the key.</p>
          <p className="mt-1 text-[11px] leading-snug text-muted">Genetics set the starting point. Discipline builds the results.</p>
          <div className="mt-3"><SyncStatus compact /></div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[11px] text-muted">Theme</span>
            <ThemeToggle />
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <Logo compact />
          <ThemeToggle />
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          <PageErrorBoundary resetKey={loc.pathname}>
            <Suspense fallback={<PageLoading />}>
              <Outlet />
            </Suspense>
          </PageErrorBoundary>
        </main>

        {/* Mobile bottom navigation */}
        <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
          {nav.filter((n) => n.primary).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cn('flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium', isActive ? 'text-accent' : 'text-muted')}>
              <n.icon className="size-5" />
              {n.label}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMoreOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium text-muted cursor-pointer" aria-label="More sections">
            <Menu className="size-5" />
            More
          </button>
        </nav>

        <UpdateBanner />

        {moreOpen && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="More sections">
            <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={() => setMoreOpen(false)} />
            <div className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-border bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold">More</span>
                <button type="button" aria-label="Close menu" onClick={() => setMoreOpen(false)} className="cursor-pointer text-muted"><X className="size-5" /></button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {nav.filter((n) => !n.primary).map((n) => (
                  <NavLink key={n.to} to={n.to} className="flex items-center gap-3 rounded-lg border border-border px-3 py-3 text-sm">
                    <n.icon className="size-4 text-accent" />
                    {n.label}
                  </NavLink>
                ))}
              </div>
              <p className="mt-4 flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.2em] text-accent"><Activity className="size-3.5" />Discipline is the key.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Shown for the moment a page's code is loading (first visit, or after an update). */
export function PageLoading() {
  return <div aria-busy="true" className="py-16 text-center text-sm text-muted">Loading…</div>
}

/** Keeps the navigation usable when a page fails to load or crashes; your data is untouched. */
export class PageErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    const offline = typeof navigator !== 'undefined' && !navigator.onLine
    return (
      <div role="alert" className="mx-auto max-w-md py-16 text-center">
        <p className="font-medium">This page couldn't open.</p>
        <p className="mt-1 text-sm text-muted">{offline ? "You're offline and this page hasn't been saved for offline use yet." : 'Something went wrong while loading it.'} Your logged data is safe.</p>
        <button type="button" className="mt-4 rounded-lg border border-border px-4 py-2 text-sm font-medium cursor-pointer" onClick={() => location.reload()}>Reload</button>
      </div>
    )
  }
}
