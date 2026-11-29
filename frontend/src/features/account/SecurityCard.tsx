import { useState } from 'react'
import { KeyRound, Loader2, MonitorSmartphone } from 'lucide-react'
import { api, type AuthResponse } from '@/services/api'
import { useApp } from '@/store/useApp'
import { Button, Card, CardBody, CardHeader, Field, Input } from '@/components/ui'

/** Change password and sign out other devices. Both keep this device signed in with a fresh token. */
export function SecurityCard() {
  const auth = useApp((s) => s.auth)
  const setAuth = useApp((s) => s.setAuth)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState<'pw' | 'others' | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  if (!auth) return null

  const adopt = (r: AuthResponse) => setAuth({ ...auth, token: r.access_token })

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg(null)
    if (next.length < 8) return setMsg({ ok: false, text: 'New password must be at least 8 characters.' })
    if (next !== confirm) return setMsg({ ok: false, text: 'The new passwords don’t match.' })
    setBusy('pw')
    try {
      adopt(await api.changePassword(auth.token, current, next))
      setCurrent(''); setNext(''); setConfirm('')
      setMsg({ ok: true, text: 'Password changed. Your other devices have been signed out.' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Could not change the password.' })
    } finally {
      setBusy(null)
    }
  }

  const signOutOthers = async () => {
    setMsg(null)
    setBusy('others')
    try {
      adopt(await api.signOutOthers(auth.token))
      setMsg({ ok: true, text: 'Every other device has been signed out. This one stays signed in.' })
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Could not sign out other devices.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader title="Security" subtitle="Lost a phone or shared a password? Sign the other devices out." />
      <CardBody className="space-y-4">
        <form onSubmit={changePassword} className="space-y-3" noValidate>
          <Field label="Current password" htmlFor="sec-cur"><Input id="sec-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="New password" htmlFor="sec-new" hint="At least 8 characters."><Input id="sec-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
            <Field label="Repeat new password" htmlFor="sec-conf"><Input id="sec-conf" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          </div>
          <Button type="submit" variant="secondary" disabled={busy !== null || !current || !next}>{busy === 'pw' ? <Loader2 className="animate-spin" /> : <KeyRound />}Change password</Button>
        </form>
        <div className="border-t border-border pt-4">
          <Button variant="outline" onClick={() => void signOutOthers()} disabled={busy !== null}>{busy === 'others' ? <Loader2 className="animate-spin" /> : <MonitorSmartphone />}Sign out other devices</Button>
        </div>
        {msg && <p className={`text-xs ${msg.ok ? 'text-accent' : 'text-danger'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
      </CardBody>
    </Card>
  )
}
