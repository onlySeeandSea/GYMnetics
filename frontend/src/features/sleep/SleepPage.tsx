import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BedDouble, Trash2 } from 'lucide-react'
import { formatDuration, SLEEP_REFERENCE, SLEEP_TARGET_MIN, sleepMinutes, sleepNotes, summarize } from '@/domain/sleep'
import { useApp } from '@/store/useApp'
import { Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Stat } from '@/components/ui'
import { cn, shortDate, todayISO } from '@/lib/utils'
import { AskAI } from '@/features/assistant/AskAI'
import { DateRangePicker, describeRange, lastDays, rangeDays, type DateRange } from '@/components/DateRange'

const QUALITY = ['Poor', 'Fair', 'OK', 'Good', 'Great']
const tooltipStyle = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }

export function SleepPage() {
  const logs = useApp((s) => s.sleepLogs)
  const logSleep = useApp((s) => s.logSleep)
  const remove = useApp((s) => s.removeSleepLog)
  const last = logs[0]
  const [date, setDate] = useState(todayISO())
  const [bedtime, setBedtime] = useState(last?.bedtime ?? '23:00')
  const [wakeTime, setWakeTime] = useState(last?.wakeTime ?? '07:00')
  const [quality, setQuality] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [range, setRange] = useState<DateRange>(() => lastDays(7))

  let preview: string | null = null
  try { preview = formatDuration(sleepMinutes(bedtime, wakeTime)) } catch { preview = null }

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (date > todayISO()) return setMsg({ ok: false, text: 'You can’t log a night that hasn’t happened yet.' })
    try { sleepMinutes(bedtime, wakeTime) } catch (err) { return setMsg({ ok: false, text: (err as Error).message }) }
    const replacing = logs.some((l) => l.date === date)
    logSleep({ date, bedtime, wakeTime, quality })
    setMsg({ ok: true, text: replacing ? `Updated the night ending ${shortDate(date)}.` : `Logged ${preview} for the night ending ${shortDate(date)}.` })
    setQuality(null)
  }

  const week = useMemo(() => summarize(logs.filter((l) => l.date >= range.from && l.date <= range.to)), [logs, range])
  const notes = sleepNotes(week)
  const days = rangeDays(range).length
  const chart = useMemo(() => rangeDays(range).map((d) => {
    const l = logs.find((x) => x.date === d)
    let h: number | null = null
    if (l) { try { h = Math.round((sleepMinutes(l.bedtime, l.wakeTime) / 60) * 10) / 10 } catch { h = null } }
    return { label: shortDate(d), hours: h }
  }), [logs, range])

  return (
    <div>
      <PageHeader title="Sleep" subtitle="Recovery happens while you sleep. Track it alongside training and nutrition." action={<AskAI q="How is my sleep affecting my training and recovery? What one thing should I change?" label="Ask AI about my sleep" />} />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <Card>
          <CardHeader title="Log a night" subtitle="Use the date you woke up." />
          <CardBody>
            <form onSubmit={save} className="space-y-4" noValidate>
              <Field label="Woke up on" htmlFor="sl-date"><Input id="sl-date" type="date" max={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Went to sleep" htmlFor="sl-bed"><Input id="sl-bed" type="time" value={bedtime} onChange={(e) => setBedtime(e.target.value)} /></Field>
                <Field label="Woke up" htmlFor="sl-wake"><Input id="sl-wake" type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} /></Field>
              </div>
              <p className="text-xs text-muted">{preview ? <>Time asleep: <span className="font-medium text-foreground">{preview}</span></> : 'Check the times.'}</p>
              <Field label="How did you sleep? (optional)" htmlFor="sl-q">
                <div id="sl-q" className="flex flex-wrap gap-2" role="group" aria-label="Sleep quality">
                  {QUALITY.map((q, i) => (
                    <button key={q} type="button" aria-pressed={quality === i + 1} onClick={() => setQuality(quality === i + 1 ? null : i + 1)} className={cn('rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer', quality === i + 1 ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted')}>{q}</button>
                  ))}
                </div>
              </Field>
              <Button type="submit"><BedDouble />Save night</Button>
              {msg && <p className={`text-xs ${msg.ok ? 'text-accent' : 'text-danger'}`} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p>}
            </form>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title={describeRange(range).replace(/days?$/, (m) => (m === 'day' ? 'night' : 'nights'))} subtitle={SLEEP_REFERENCE} />
            <CardBody className="space-y-4">
              <DateRangePicker value={range} onChange={setRange} unit="nights" label="Nights to show" />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Stat label="Average" value={week.avgMin != null ? (week.avgMin / 60).toFixed(1) : '—'} unit="h" />
                <Stat label="7 h or more" value={`${week.nightsMeetingTarget}/${week.nights}`} unit="nights" />
                <Stat label="Avg bedtime" value={week.avgBedtime ?? '—'} sub={week.bedtimeSpreadMin != null ? `± ${Math.round(week.bedtimeSpreadMin)} min` : undefined} />
                <Stat label="Quality" value={week.avgQuality != null ? week.avgQuality.toFixed(1) : '—'} unit="/ 5" />
              </div>
              <Notice tone="info"><ul className="list-disc space-y-0.5 pl-4">{notes.map((n) => <li key={n}>{n}</li>)}</ul></Notice>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Hours asleep" subtitle={describeRange(range).replace(/days?$/, (m) => (m === 'day' ? 'night' : 'nights'))} />
            <CardBody className="h-56">
              {chart.every((d) => d.hours == null) ? <p className="flex h-full items-center justify-center text-center text-sm text-muted">Nights you log in this range show up here.</p> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 10 }} axisLine={false} tickLine={false} interval={days <= 14 ? 1 : 'preserveStartEnd'} minTickGap={12} />
                  <YAxis domain={[0, 12]} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={tooltipStyle} formatter={(v) => [`${v} h`, 'Asleep']} />
                  <ReferenceLine y={SLEEP_TARGET_MIN / 60} stroke="var(--muted)" strokeDasharray="4 4" />
                  <Bar dataKey="hours" name="Hours asleep" fill="var(--info)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>)}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="History" />
            <CardBody>
              {logs.length === 0 ? <EmptyState icon={<BedDouble />} title="No nights logged yet" body="Log last night to start seeing patterns." /> : (
                <ul className="divide-y divide-border text-sm">
                  {logs.slice(0, 30).map((l) => {
                    let d = '—'
                    try { d = formatDuration(sleepMinutes(l.bedtime, l.wakeTime)) } catch { /* invalid synced record */ }
                    return (
                      <li key={l.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="min-w-0 truncate">{shortDate(l.date)} · {l.bedtime}–{l.wakeTime}{l.quality ? <span className="text-muted"> · {QUALITY[l.quality - 1]}</span> : null}</span>
                        <span className="flex items-center gap-1"><span className="tabular text-muted">{d}</span><Button size="icon" variant="ghost" aria-label={`Delete night ending ${shortDate(l.date)}`} onClick={() => remove(l.id)}><Trash2 /></Button></span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}
