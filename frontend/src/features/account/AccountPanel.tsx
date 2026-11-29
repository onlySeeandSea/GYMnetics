import { useEffect, useState } from 'react'
import { Cloud, CloudOff, Loader2, LogOut, RefreshCw } from 'lucide-react'
import { api, ApiError } from '@/services/api'
import { runSync } from '@/services/syncRunner'
import { useApp } from '@/store/useApp'
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, Notice, Tabs } from '@/components/ui'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function SyncStatus({ compact = false }: { compact?: boolean }) {
  const auth = useApp((s) => s.auth)
  const sync = useApp((s) => s.sync)
  if (!auth) return compact ? <span className="flex items-center gap-1.5 text-[11px] text-muted"><CloudOff className="size-3.5" />On this device only</span> : null
  const label = sync.status === 'syncing' ? 'Syncing…' : sync.status === 'offline' ? 'Offline — will sync later' : sync.status === 'error' ? 'Sync problem' : sync.lastSuccessAt ? `Synced ${new Date(sync.lastSuccessAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : 'Not synced yet'
  return (
    <span className={`flex items-center gap-1.5 text-[11px] ${sync.status === 'error' ? 'text-danger' : 'text-muted'}`} role="status">
      {sync.status === 'syncing' ? <Loader2 className="size-3.5 animate-spin" /> : sync.status === 'offline' ? <CloudOff className="size-3.5" /> : <Cloud className="size-3.5 text-accent" />}
      {label}
    </span>
  )
}

/** Sign in / register, sync status and sign out. Used on /signin and /account. */
export function AccountPanel({ onSignedIn }: { onSignedIn?: () => void }) {
  const auth = useApp((s) => s.auth)
  const sync = useApp((s) => s.sync)
  const setAuth = useApp((s) => s.setAuth)
  const resetAll = useApp((s) => s.resetAll)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const signedIn = !!auth
  // Opening the account screen refreshes the sync status (and finds out if this device was signed out elsewhere).
  useEffect(() => { if (signedIn) void runSync() }, [signedIn])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!EMAIL.test(email)) return setError('Enter a valid email address.')
    if (mode === 'register' && password.length < 8) return setError('Use at least 8 characters for your password.')
    if (!password) return setError('Enter your password.')
    setBusy(true)
    try {
      const r = mode === 'login' ? await api.login(email, password) : await api.register(email, password, name)
      setAuth({ token: r.access_token, userId: r.user.id, email: r.user.email, displayName: r.user.display_name })
      setPassword('')
      await runSync()
      onSignedIn?.()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (auth) {
    return (
      <Card>
        <CardHeader title="Account" subtitle={auth.email ?? auth.userId} action={<Badge tone="accent">Signed in</Badge>} />
        <CardBody className="space-y-4">
          <SyncStatus />
          {sync.error && <Notice tone={sync.status === 'error' ? 'danger' : 'warning'}>{sync.error}</Notice>}
          <p className="text-xs text-muted">Your logs, workouts, body data and preferences sync to your GYMnetics account and work offline. Changes made offline upload automatically when you reconnect. Demo records stay on this device.</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void runSync()} disabled={sync.status === 'syncing'}><RefreshCw />Sync now</Button>
            {confirmSignOut ? (
              <>
                <Button variant="outline" onClick={() => { setAuth(null); setConfirmSignOut(false) }}>Sign out, keep data here</Button>
                <Button variant="danger" onClick={() => { resetAll(); setAuth(null) }}>Sign out and clear this device</Button>
                <Button variant="ghost" onClick={() => setConfirmSignOut(false)}>Cancel</Button>
              </>
            ) : <Button variant="ghost" onClick={() => setConfirmSignOut(true)}><LogOut />Sign out</Button>}
          </div>
        </CardBody>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader title={mode === 'login' ? 'Sign in' : 'Create your account'} subtitle="Back up your data and use GYMnetics on more than one device." />
      <CardBody>
        {sync.error && <Notice tone="warning" className="mb-4">{sync.error}</Notice>}
        <Tabs className="mb-4" value={mode} onChange={(m) => { setMode(m); setError(null) }} items={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'Create account' }]} />
        <form onSubmit={submit} className="space-y-3" noValidate>
          {mode === 'register' && <Field label="Display name (optional)" htmlFor="acc-name"><Input id="acc-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></Field>}
          <Field label="Email" htmlFor="acc-email"><Input id="acc-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password" htmlFor="acc-pass" hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
            <Input id="acc-pass" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          {error && <p className="text-xs text-danger" role="alert">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full sm:w-auto">{busy && <Loader2 className="animate-spin" />}{mode === 'login' ? 'Sign in' : 'Create account'}</Button>
          <p className="text-[11px] text-muted">Anything already on this device is uploaded to the account you sign in to.</p>
        </form>
      </CardBody>
    </Card>
  )
}
