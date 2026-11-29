import { useEffect, useMemo, useState } from 'react'
import { Bell, BellOff, Send } from 'lucide-react'
import { Badge, Button, Card, CardBody, CardHeader, Field, Notice, Select } from '@/components/ui'
import { WATER_INTERVAL_MIN } from '@/domain/reminders'
import { Capacitor } from '@capacitor/core'
import { permissionState, requestPermission, sendTestReminder, upcoming, type PermissionState } from '@/services/reminders'
import { useApp } from '@/store/useApp'

const KINDS = [
  { key: 'meals', label: 'Meals' },
  { key: 'water', label: 'Water' },
  { key: 'supplements', label: 'Supplements' },
  { key: 'workouts', label: 'Workouts' },
] as const

const timeFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })

export function RemindersCard() {
  const s = useApp()
  const p = s.personalization
  const setP = s.setPersonalization
  const [perm, setPerm] = useState<PermissionState | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const isNative = Capacitor.isNativePlatform()
  useEffect(() => { void permissionState().then(setPerm).catch(() => setPerm('unsupported')) }, [])
  const next = useMemo(() => upcoming(s).slice(0, 5), [s])

  const turnOn = async () => {
    setMsg(null)
    const r = await requestPermission().catch(() => 'unsupported' as const)
    setPerm(r)
    if (r === 'granted') { s.setNotificationsEnabled(true); setMsg('Reminders are on for this device.') }
    else if (r === 'denied') setMsg('Notifications are blocked. Allow them for GYMnetics in your browser or phone settings, then try again.')
  }
  const on = s.notificationsEnabled && perm === 'granted'

  return (
    <Card>
      <CardHeader title="Reminders" subtitle="Smart reminders skip anything you've already logged." action={on ? <Badge tone="accent" className="whitespace-nowrap">Notifications on</Badge> : <Badge className="whitespace-nowrap">Notifications off</Badge>} />
      <CardBody className="space-y-4">
        <div className="grid grid-cols-2 gap-2 text-sm">
          {KINDS.map((k) => (
            <label key={k.key} className="flex items-center gap-2"><input type="checkbox" checked={p.reminders[k.key]} onChange={(e) => setP({ reminders: { ...p.reminders, [k.key]: e.target.checked } })} className="accent-[var(--accent)]" />{k.label}</label>
          ))}
        </div>
        <Field label="Water reminder frequency" htmlFor="freq">
          <Select id="freq" value={p.reminders.frequency} onChange={(e) => setP({ reminders: { ...p.reminders, frequency: e.target.value as 'low' | 'normal' | 'high' } })}>
            <option value="low">Low (every {WATER_INTERVAL_MIN.low / 60} h)</option>
            <option value="normal">Normal (every {WATER_INTERVAL_MIN.normal / 60} h)</option>
            <option value="high">High (every {WATER_INTERVAL_MIN.high / 60} h)</option>
          </Select>
        </Field>
        <p className="text-[11px] text-muted">Times come from your meal times, workout days and time above, and each supplement's schedule.{s.hydration.fluidRestricted ? ' Water reminders are off because you have a fluid restriction.' : ''}</p>

        {perm === 'unsupported' ? (
          <Notice tone="info">This browser can’t show notifications. Install the app or use Chrome, Edge or the Android app.</Notice>
        ) : on ? (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void sendTestReminder().then(() => setMsg('Test reminder sent.')).catch(() => setMsg('Could not send a test reminder.'))}><Send />Send a test</Button>
            <Button size="sm" variant="ghost" onClick={() => { s.setNotificationsEnabled(false); setMsg('Reminders are off for this device.') }}><BellOff />Turn off on this device</Button>
          </div>
        ) : (
          <Button size="sm" onClick={() => void turnOn()}><Bell />Turn on reminders on this device</Button>
        )}
        {msg && <p className="text-xs text-muted" role="status">{msg}</p>}
        {!isNative && on && <p className="text-[11px] text-muted">On the web, reminders arrive while GYMnetics is open in a tab or as an installed app. The Android app delivers them even when closed.</p>}

        <div>
          <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Coming up</div>
          {next.length === 0 ? <p className="text-xs text-muted">No reminders in the next 48 hours.</p> : (
            <ul className="space-y-1 text-sm">
              {next.map((r) => <li key={r.id} className="flex justify-between gap-2"><span className="min-w-0 truncate">{r.title}</span><span className="shrink-0 tabular text-xs text-muted">{timeFmt.format(r.at)}</span></li>)}
            </ul>
          )}
        </div>
      </CardBody>
    </Card>
  )
}
