import { useMemo, useState } from 'react'
import { CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar, ReferenceLine } from 'recharts'
import { describeChange, trendLine, weeklyRate } from '@/domain/progress'
import { sessionVolume } from '@/domain/workout'
import { useApp } from '@/store/useApp'
import { dailyTotals, targetsOf } from '@/store/selectors'
import { Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Stat, Tabs } from '@/components/ui'
import { addDays, shortDate, todayISO } from '@/lib/utils'
import { ProgressPhotos } from './ProgressPhotos'
import { LengthInput, useUnits, WeightInput } from '@/components/UnitInputs'
import { AskAI } from '@/features/assistant/AskAI'
import { formatWeight, showLength, showWeight } from '@/domain/units'

type Range = 7 | 30 | 90 | 365

const tooltipStyle = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }
const axis = { tick: { fill: 'var(--muted)', fontSize: 11 }, axisLine: false, tickLine: false } as const

export function ProgressPage() {
  const s = useApp()
  const { weight: wu, length: lu } = useUnits()
  const [range, setRange] = useState<Range>(30)
  const since = addDays(todayISO(), -range + 1)
  const weights = s.weights.filter((w) => w.date >= since)
  const trend = useMemo(() => trendLine(s.weights).filter((p) => p.date >= since).map((p) => ({ ...p, kg: showWeight(p.kg, wu), trend: showWeight(p.trend, wu, 2), label: shortDate(p.date) })), [s.weights, since, wu])
  const rate = weeklyRate(weights)
  const t = targetsOf(s)!

  const [kg, setKg] = useState<number>(s.profile?.weightKg ?? 70)
  const blankM = { waist: NaN, chest: NaN, arms: NaN, thighs: NaN, bodyFatPct: NaN }
  const [m, setM] = useState<Record<keyof typeof blankM, number>>(blankM)
  const [msg, setMsg] = useState<string | null>(null)

  const volume = s.workouts.filter((w) => w.date.slice(0, 10) >= since).slice().reverse().map((w) => ({ label: shortDate(w.date), volume: Math.round(showWeight(sessionVolume(w), wu, 0)) }))
  const nutrition = Array.from({ length: Math.min(range, 30) }, (_, i) => addDays(todayISO(), -Math.min(range, 30) + 1 + i)).map((d) => {
    const tot = dailyTotals(s, d)
    return { label: shortDate(d), kcal: Math.round(tot.kcal.value), protein: Math.round(tot.protein.value) }
  })
  const daysLogged = nutrition.filter((n) => n.kcal > 0)
  const withinTarget = daysLogged.filter((n) => Math.abs(n.kcal - t.calorieTarget) <= t.calorieTarget * 0.1).length

  const saveWeight = () => {
    if (!(kg >= 30 && kg <= 300)) return setMsg(`Weight must be between ${formatWeight(30, wu, 0)} and ${formatWeight(300, wu, 0)}.`)
    s.logWeight(kg)
    setMsg('Weight logged for today.')
  }
  const saveMeasure = () => {
    // Stored in cm (body fat in %); rounded to 0.1 so an inch value doesn't store long decimals.
    const vals = Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Number.isFinite(v) ? Math.round(v * 10) / 10 : null]))
    if (Object.values(vals).every((v) => v == null)) return setMsg('Enter at least one measurement.')
    if (Object.values(vals).some((v) => v != null && (v <= 0 || v > 300))) return setMsg('Measurements must be positive numbers.')
    s.logMeasurement({ date: todayISO(), ...vals })
    setMsg('Measurements saved.')
    setM(blankM)
  }
  const lastM = s.measurements[s.measurements.length - 1]
  const firstM = s.measurements[0]

  return (
    <div>
      <PageHeader title="Progress" subtitle="Daily weight swings are noise. The trend line shows what's really happening." action={
        <Tabs value={String(range) as `${Range}`} onChange={(v) => setRange(Number(v) as Range)} items={[{ value: '7', label: '7D' }, { value: '30', label: '30D' }, { value: '90', label: '90D' }, { value: '365', label: '1Y' }]} />
      } />
      {msg && <Notice tone="accent" className="mb-4">{msg}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card>
          <CardHeader title="Body weight" subtitle={describeChange(weights, wu)} action={<AskAI q="Is my weight trend on track for my goal? Should I adjust my calories?" label="Ask AI" className="h-7 px-2 text-xs" />} />
          <CardBody>
            <div className="mb-4 grid grid-cols-3 gap-4">
              <Stat label="Latest" value={s.weights.at(-1) ? showWeight(s.weights.at(-1)!.kg, wu) : '—'} unit={wu} />
              <Stat label="Trend" value={trend.at(-1)?.trend.toFixed(1) ?? '—'} unit={wu} />
              <Stat label="Rate" value={rate == null ? '—' : `${rate > 0 ? '+' : ''}${showWeight(rate, wu, 2).toFixed(2)}`} unit={`${wu}/wk`} />
            </div>
            <div className="h-64">
              {trend.length < 2 ? <EmptyState title="Log your weight a few times to see the chart" /> : (
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={trend} margin={{ left: -16, right: 8 }}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="label" {...axis} minTickGap={24} />
                    <YAxis domain={['dataMin - 1', 'dataMax + 1']} {...axis} />
                    <Tooltip contentStyle={tooltipStyle} />
                    {s.profile && <ReferenceLine y={showWeight(s.profile.targetWeightKg, wu)} stroke="var(--accent)" strokeDasharray="4 4" label={{ value: 'target', fill: 'var(--muted)', fontSize: 10, position: 'insideTopRight' }} />}
                    <Line dataKey="kg" name="Daily weigh-in" stroke="var(--muted)" strokeWidth={0} dot={{ r: 2.5, fill: 'var(--muted)' }} isAnimationActive={false} />
                    <Line dataKey="trend" name="Trend" stroke="var(--accent)" strokeWidth={2.5} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Log weight" />
            <CardBody className="flex items-end gap-2">
              <Field label={`Today (${wu})`} htmlFor="w-kg"><WeightInput id="w-kg" kg={kg} onKg={setKg} /></Field>
              <Button onClick={saveWeight}>Save</Button>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Body measurements" subtitle={lastM && firstM && lastM !== firstM && lastM.waist && firstM.waist ? `Waist ${(lastM.waist - firstM.waist > 0 ? '+' : '')}${showLength(lastM.waist - firstM.waist, lu).toFixed(1)} ${lu} since ${shortDate(firstM.date)}` : lu === 'cm' ? 'Centimetres' : 'Inches'} />
            <CardBody className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(['waist', 'chest', 'arms', 'thighs', 'bodyFatPct'] as const).map((k) => (
                  <Field key={k} label={k === 'bodyFatPct' ? 'Body fat % (est.)' : `${k[0].toUpperCase()}${k.slice(1)} (${lu})`} htmlFor={`m-${k}`}>
                    {k === 'bodyFatPct'
                      ? <Input id={`m-${k}`} type="number" step="0.1" placeholder={lastM?.[k] != null ? String(lastM[k]) : ''} value={Number.isFinite(m[k]) ? m[k] : ''} onChange={(e) => setM((x) => ({ ...x, [k]: e.target.value === '' ? NaN : Number(e.target.value) }))} />
                      : <LengthInput id={`m-${k}`} placeholder={lastM?.[k] != null ? String(showLength(lastM[k]!, lu)) : ''} cm={m[k]} onCm={(v) => setM((x) => ({ ...x, [k]: v }))} />}
                  </Field>
                ))}
              </div>
              <Button onClick={saveMeasure} variant="secondary">Save measurements</Button>
            </CardBody>
          </Card>
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Training volume" subtitle={`Total ${wu} moved per session`} />
          <CardBody className="h-60">
            {volume.length === 0 ? <EmptyState title="No workouts in this range" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={volume} margin={{ left: -4, right: 8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" {...axis} minTickGap={16} />
                  <YAxis {...axis} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={tooltipStyle} />
                  <Bar dataKey="volume" name={`Volume (${wu})`} fill="var(--accent)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Nutrition consistency" subtitle={`${withinTarget} of ${daysLogged.length} logged days within ±10% of ${t.calorieTarget} kcal`} />
          <CardBody className="h-60">
            {daysLogged.length === 0 ? <EmptyState title="No food logged in this range" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={nutrition} margin={{ left: -4, right: 8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" {...axis} minTickGap={16} />
                  <YAxis {...axis} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <ReferenceLine y={t.calorieTarget} stroke="var(--muted)" strokeDasharray="4 4" />
                  <Line dataKey="kcal" name="Calories" stroke="var(--accent)" strokeWidth={2} dot={false} />
                  <Line dataKey="protein" name="Protein (g)" stroke="var(--info)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>
      <div className="mt-6"><ProgressPhotos /></div>
    </div>
  )
}
