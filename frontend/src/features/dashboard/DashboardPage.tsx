import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts'
import { ArrowDown, ArrowUp, Camera, Database, Dumbbell, Eye, EyeOff, Flame, LayoutGrid, Plus } from 'lucide-react'
import { GOAL_RULES } from '@/domain/body'
import { progress } from '@/domain/nutrients'
import { recommendNextWorkout } from '@/domain/personalization'
import { trendLine, describeChange } from '@/domain/progress'
import { sessionVolume } from '@/domain/workout'
import { buildDemoData } from '@/data/demo'
import { useApp, type WidgetId, ALL_WIDGETS } from '@/store/useApp'
import { allRoutines, dailyTotals, hydrationTargetOf, targetsOf, waterToday } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, Notice, ProgressBar, Ring, buttonVariants } from '@/components/ui'
import { Recommendations } from '../nutrition/Recommendations'
import { AiCoachCard } from '../assistant/AskAI'
import { addDays, cn, shortDate, todayISO } from '@/lib/utils'
import { useUnits } from '@/components/UnitInputs'
import { showWeight } from '@/domain/units'

/** Widgets that carry core nutrition/safety info cannot be hidden. */
const LOCKED: WidgetId[] = ['calories']
const LABELS: Record<WidgetId, string> = { calories: 'Calories', macros: 'Macros', workout: 'Today’s training', recommendations: 'Suggestions', hydration: 'Hydration', weight: 'Weight trend', habits: 'Habits' }

/** Goal-aware default emphasis, used until the user arranges widgets themselves. */
function goalOrder(goal: string, styles: string[]): WidgetId[] {
  if (goal === 'fat_loss') return ['calories', 'weight', 'macros', 'recommendations', 'workout', 'hydration', 'habits']
  if (styles[0] === 'calisthenics') return ['workout', 'calories', 'macros', 'recommendations', 'habits', 'hydration', 'weight']
  if (goal === 'muscle_gain' || goal === 'strength') return ['calories', 'macros', 'workout', 'recommendations', 'weight', 'hydration', 'habits']
  return ALL_WIDGETS
}

export function DashboardPage() {
  const s = useApp()
  const [editing, setEditing] = useState(false)
  const profile = s.profile!
  const targets = targetsOf(s)!
  const customized = JSON.stringify(s.widgets.order) !== JSON.stringify(ALL_WIDGETS) || s.widgets.hidden.length > 0
  const order = customized ? s.widgets.order : goalOrder(profile.goal, s.personalization.trainingStyles)
  const hasDemo = s.foodLogs.some((l) => l.demo) || s.workouts.some((w) => w.demo) || s.weights.some((w) => w.demo)
  const hasAny = s.foodLogs.length + s.workouts.length + s.weights.length > 0

  const move = (id: WidgetId, dir: -1 | 1) => {
    const o = [...order]
    const i = o.indexOf(id)
    const j = i + dir
    if (j < 0 || j >= o.length) return
    ;[o[i], o[j]] = [o[j], o[i]]
    s.setWidgets({ order: o, hidden: s.widgets.hidden })
  }
  const toggle = (id: WidgetId) => s.setWidgets({ order, hidden: s.widgets.hidden.includes(id) ? s.widgets.hidden.filter((x) => x !== id) : [...s.widgets.hidden, id] })

  const hour = new Date().getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{greet}{profile.name ? `, ${profile.name}` : ''} · {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
          <h1 className="mt-1 font-display text-4xl font-bold uppercase tracking-wide">Discipline is the <span className="text-accent">key.</span></h1>
          <p className="mt-1 text-xs text-muted">Goal: {GOAL_RULES[profile.goal].label} · {targets.calorieTarget} kcal · {targets.proteinG} g protein</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/nutrition" className={buttonVariants({ size: 'sm' })}><Plus />Log food</Link>
          <Link to="/scanner" className={buttonVariants({ variant: 'outline', size: 'sm' })}><Camera />Scan meal</Link>
          <Button variant="outline" size="sm" aria-label={editing ? 'Done arranging' : 'Customize dashboard'} onClick={() => setEditing((e) => !e)}><LayoutGrid /><span className="hidden sm:inline">{editing ? 'Done' : 'Customize'}</span></Button>
        </div>
      </div>

      {!hasAny && (
        <Notice tone="info" className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <span>Your dashboard fills in as you log. Want to explore first? Load six weeks of clearly labelled demo records.</span>
          <Button size="sm" variant="secondary" onClick={() => s.loadDemo(buildDemoData(profile.weightKg + 2.5))}><Database />Load demo data</Button>
        </Notice>
      )}
      {hasDemo && (
        <Notice tone="warning" className="mb-6 flex flex-wrap items-center justify-between gap-2">
          <span>Demo records are mixed into your charts and history (tagged "Demo"). They are not your real data.</span>
          <Button size="sm" variant="ghost" onClick={s.clearDemo}>Remove demo data</Button>
        </Notice>
      )}

      {editing && (
        <Card className="mb-6">
          <CardHeader title="Arrange your dashboard" subtitle="Calories stay visible because they carry your core targets." />
          <CardBody className="grid gap-2 sm:grid-cols-2">
            {order.map((id, i) => (
              <div key={id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                <span className={cn(s.widgets.hidden.includes(id) && 'text-muted line-through')}>{LABELS[id]}</span>
                <span className="flex gap-1">
                  <Button size="icon" variant="ghost" aria-label={`Move ${LABELS[id]} up`} disabled={i === 0} onClick={() => move(id, -1)}><ArrowUp /></Button>
                  <Button size="icon" variant="ghost" aria-label={`Move ${LABELS[id]} down`} disabled={i === order.length - 1} onClick={() => move(id, 1)}><ArrowDown /></Button>
                  <Button size="icon" variant="ghost" aria-label={`${s.widgets.hidden.includes(id) ? 'Show' : 'Hide'} ${LABELS[id]}`} disabled={LOCKED.includes(id)} onClick={() => toggle(id)}>{s.widgets.hidden.includes(id) ? <EyeOff /> : <Eye />}</Button>
                </span>
              </div>
            ))}
            <Button size="sm" variant="ghost" onClick={() => s.setWidgets({ order: ALL_WIDGETS, hidden: [] })}>Reset to goal-based layout</Button>
          </CardBody>
        </Card>
      )}

      <AiCoachCard />

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {order.filter((id) => !s.widgets.hidden.includes(id)).map((id) => <Widget key={id} id={id} />)}
      </div>
    </div>
  )
}

function Widget({ id }: { id: WidgetId }) {
  switch (id) {
    case 'calories': return <CaloriesWidget />
    case 'macros': return <MacrosWidget />
    case 'workout': return <WorkoutWidget />
    case 'recommendations': return <Recommendations limit={3} />
    case 'hydration': return <HydrationWidget />
    case 'weight': return <WeightWidget />
    case 'habits': return <HabitsWidget />
  }
}

function CaloriesWidget() {
  const s = useApp()
  const t = targetsOf(s)!
  const tot = dailyTotals(s, todayISO())
  const p = progress(tot.kcal.value, t.calorieTarget)
  return (
    <Card>
      <CardHeader title="Calories today" subtitle={`BMR ${t.bmr} · TDEE ${t.tdee}`} action={<Link to="/body" className="text-xs text-accent">Targets</Link>} />
      <CardBody className="flex items-center gap-5">
        <Ring value={p.consumed} max={p.target} size={128}>
          <div><div className="font-display text-2xl font-bold tabular">{Math.round(p.consumed)}</div><div className="text-[10px] text-muted">/ {p.target}</div></div>
        </Ring>
        <div className="space-y-2 text-sm">
          <div><div className="text-xs text-muted">Remaining</div><div className={cn('font-display text-2xl font-bold tabular', p.remaining < 0 && 'text-warning')}>{Math.round(p.remaining)}</div></div>
          <div className="text-xs text-muted">{Math.round(p.pct)}% of target · {t.calorieDelta >= 0 ? `+${t.calorieDelta}` : t.calorieDelta} kcal vs TDEE</div>
        </div>
      </CardBody>
    </Card>
  )
}

function MacrosWidget() {
  const s = useApp()
  const t = targetsOf(s)!
  const tot = dailyTotals(s, todayISO())
  const rows = [
    { label: 'Protein', v: tot.protein.value, t: t.proteinG, tone: 'accent' as const },
    { label: 'Carbs', v: tot.carbs.value, t: t.carbsG, tone: 'info' as const },
    { label: 'Fat', v: tot.fat.value, t: t.fatG, tone: 'warning' as const },
    { label: 'Fiber', v: tot.fiber.value, t: t.fiberG, tone: 'accent' as const },
  ]
  return (
    <Card>
      <CardHeader title="Macros" action={<Link to="/nutrition" className="text-xs text-accent">Diary</Link>} />
      <CardBody className="space-y-3">
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1 flex justify-between text-xs"><span className="font-medium">{r.label}</span><span className="tabular text-muted">{Math.round(r.v)} / {r.t} g</span></div>
            <ProgressBar value={r.v} max={r.t} tone={r.tone} label={r.label} />
          </div>
        ))}
      </CardBody>
    </Card>
  )
}

function WorkoutWidget() {
  const s = useApp()
  const { weight: wu } = useUnits()
  const routine = allRoutines(s).find((r) => r.id === s.activeRoutineId) ?? null
  const last = s.workouts[0]
  const rec = recommendNextWorkout({ routine, lastSessionName: last?.name ?? null, profile: s.personalization, today: new Date() })
  const weekVol = s.workouts.filter((w) => w.date.slice(0, 10) >= addDays(todayISO(), -6)).reduce((a, w) => a + sessionVolume(w), 0)
  return (
    <Card>
      <CardHeader title="Today’s training" subtitle={routine?.name} action={<Dumbbell className="size-4 text-accent" />} />
      <CardBody className="space-y-3">
        <div><div className="font-display text-2xl font-bold">{rec.title}</div><p className="text-xs text-muted">{rec.reason}</p></div>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg bg-surface-2 p-2.5"><div className="text-muted">Last session</div><div className="font-medium">{last ? `${last.name} · ${shortDate(last.date)}` : '—'}</div></div>
          <div className="rounded-lg bg-surface-2 p-2.5"><div className="text-muted">7-day volume</div><div className="font-medium tabular">{Math.round(showWeight(weekVol, wu, 0)).toLocaleString()} {wu}</div></div>
        </div>
        <Link to="/workouts" className={buttonVariants({ size: 'sm', className: 'w-full' })}>Start workout</Link>
      </CardBody>
    </Card>
  )
}

function HydrationWidget() {
  const s = useApp()
  const target = hydrationTargetOf(s)
  const ml = waterToday(s, todayISO())
  return (
    <Card>
      <CardHeader title="Hydration" subtitle={target.targetMl ? `Estimate ${(target.targetMl / 1000).toFixed(1)} L` : 'Custom limit'} action={<Link to="/hydration" className="text-xs text-accent">Details</Link>} />
      <CardBody className="space-y-3">
        <div className="flex items-baseline gap-1"><span className="font-display text-3xl font-bold tabular">{(ml / 1000).toFixed(2)}</span><span className="text-xs text-muted">L</span></div>
        <ProgressBar value={ml} max={target.targetMl ?? 0} tone="info" label="Water" />
        <div className="flex gap-2">{[250, 500].map((x) => <Button key={x} size="sm" variant="secondary" onClick={() => s.logWater(x)}><Plus />{x} ml</Button>)}</div>
      </CardBody>
    </Card>
  )
}

function WeightWidget() {
  const weights = useApp((s) => s.weights)
  const { weight: wu } = useUnits()
  const data = useMemo(() => trendLine(weights).slice(-30).map((p) => ({ ...p, kg: showWeight(p.kg, wu), trend: showWeight(p.trend, wu, 2) })), [weights, wu])
  return (
    <Card>
      <CardHeader title="Weight trend" subtitle={describeChange(weights.slice(-30), wu)} action={<Link to="/progress" className="text-xs text-accent">Progress</Link>} />
      <CardBody>
        <div className="flex items-baseline gap-1"><span className="font-display text-3xl font-bold tabular">{data.at(-1)?.trend.toFixed(1) ?? '—'}</span><span className="text-xs text-muted">{wu} trend</span></div>
        <div className="mt-2 h-20">
          {data.length > 1 && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}><YAxis hide domain={['dataMin - 0.5', 'dataMax + 0.5']} /><Line dataKey="kg" stroke="var(--muted)" strokeWidth={0} dot={{ r: 1.5 }} isAnimationActive={false} /><Line dataKey="trend" stroke="var(--accent)" strokeWidth={2} dot={false} /></LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </CardBody>
    </Card>
  )
}

function streak(dates: Set<string>): number {
  let n = 0
  let d = todayISO()
  if (!dates.has(d)) d = addDays(d, -1) // today not logged yet doesn't break the streak
  while (dates.has(d)) { n++; d = addDays(d, -1) }
  return n
}

function HabitsWidget() {
  const s = useApp()
  const habits = [
    { label: 'Food logging', dates: new Set(s.foodLogs.map((l) => l.date)) },
    { label: 'Water', dates: new Set(s.waterLogs.map((l) => l.date)) },
    { label: 'Weigh-in', dates: new Set(s.weights.map((l) => l.date)) },
    { label: 'Supplements', dates: new Set(s.supplementLogs.map((l) => l.date)) },
  ]
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(todayISO(), -6 + i))
  return (
    <Card>
      <CardHeader title="Habits" subtitle="Last 7 days" action={<Flame className="size-4 text-warning" />} />
      <CardBody className="space-y-2.5">
        {habits.map((h) => (
          <div key={h.label} className="flex items-center justify-between gap-3">
            <span className="w-24 text-xs">{h.label}</span>
            <div className="flex gap-1">{last7.map((d) => <span key={d} title={d} className={cn('size-4 rounded', h.dates.has(d) ? 'bg-accent' : 'bg-surface-2')} />)}</div>
            <Badge tone={streak(h.dates) > 0 ? 'accent' : 'neutral'}>{streak(h.dates)}d</Badge>
          </div>
        ))}
      </CardBody>
    </Card>
  )
}
