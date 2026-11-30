import { useMemo, useState } from 'react'
import { Check, Dumbbell, History, Plus, Repeat, Search, Timer, Trash2, Trophy } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { completedSets, estimate1RM, MODE_DEFAULTS, personalRecords, sessionVolume, suggestProgression, type ExerciseEntry, type SetEntry, type TrainingMode, type WorkoutSession } from '@/domain/workout'
import { CALI_SKILLS, EXERCISE_BY_ID, EXERCISES, type RoutineTemplate } from '@/data/exercises'
import { useApp } from '@/store/useApp'
import { allRoutines } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Select, Tabs } from '@/components/ui'
import { UnitToggles, WeightInput, useUnits } from '@/components/UnitInputs'
import { formatWeight, kgTextIn, showWeight } from '@/domain/units'
import { cn, shortDate, uid } from '@/lib/utils'
import { RestTimerBar, useRestTimer } from './RestTimer'
import { detectStall } from '@/domain/training'
import { AskAI } from '@/features/assistant/AskAI'
import { WeeklyVolume } from './WeeklyVolume'

type Tab = 'session' | 'routines' | 'library' | 'history'

export function WorkoutsPage() {
  const [tab, setTab] = useState<Tab>('session')
  return (
    <div>
      <PageHeader title="Workouts" subtitle="Hypertrophy, strength and calisthenics — log every set and progress on evidence." action={<AskAI q="Look at my recent workouts. What should I train next, and which lifts should I progress?" label="Ask AI what to train" />} />
      <Tabs className="mb-6" value={tab} onChange={setTab} items={[{ value: 'session', label: 'Log session' }, { value: 'routines', label: 'Routines' }, { value: 'library', label: 'Exercises' }, { value: 'history', label: 'History & PRs' }]} />
      {tab === 'session' && <SessionLogger onDone={() => setTab('history')} />}
      {tab === 'routines' && <Routines />}
      {tab === 'library' && <Library />}
      {tab === 'history' && <HistoryView />}
    </div>
  )
}

function lastEntryFor(workouts: WorkoutSession[], exerciseId: string): ExerciseEntry | undefined {
  for (const w of workouts) {
    const e = w.exercises.find((x) => x.exerciseId === exerciseId)
    if (e) return e
  }
  return undefined
}

/** This exercise's entries, oldest first. */
function historyFor(workouts: WorkoutSession[], exerciseId: string): ExerciseEntry[] {
  return [...workouts].sort((a, b) => a.date.localeCompare(b.date)).flatMap((w) => w.exercises.filter((x) => x.exerciseId === exerciseId))
}

function newEntry(exerciseId: string, workouts: WorkoutSession[], mode: TrainingMode): ExerciseEntry {
  const ex = EXERCISE_BY_ID[exerciseId]
  const last = lastEntryFor(workouts, exerciseId)
  const lastWork = last?.sets.filter((s) => s.completed && !s.warmup) ?? []
  const sug = suggestProgression(last, mode, { lowerBody: ex?.lowerBody })
  const weight = sug.nextWeightKg ?? lastWork[0]?.weightKg ?? 0
  const reps = lastWork[0]?.reps ?? MODE_DEFAULTS[mode].repRange[0]
  const loadType = last?.loadType ?? ex?.defaultLoad ?? 'weighted'
  return {
    exerciseId,
    loadType,
    sets: Array.from({ length: mode === 'strength' ? 4 : 3 }, () => ({ reps: loadType === 'timed' ? 1 : reps, weightKg: weight, durationSec: loadType === 'timed' ? 30 : undefined, rir: 2, rpe: null, completed: false })),
  }
}

function SessionLogger({ onDone }: { onDone: () => void }) {
  const s = useApp()
  const { weight: wu } = useUnits()
  const routines = allRoutines(s)
  const routine = routines.find((r) => r.id === s.activeRoutineId) ?? routines[0]
  const [mode, setMode] = useState<TrainingMode>(s.personalization.trainingStyles[0] ?? 'hypertrophy')
  const [name, setName] = useState('')
  const [entries, setEntries] = useState<ExerciseEntry[]>([])
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRestTimer()
  const rest = MODE_DEFAULTS[mode].restSec

  const startDay = (dayName: string) => {
    const day = routine.days.find((d) => d.name === dayName)
    if (!day) return
    setName(day.name)
    setEntries(day.exercises.map((id) => newEntry(id, s.workouts, mode)))
    setStartedAt(Date.now())
  }
  const startEmpty = () => { setName('Custom session'); setEntries([]); setStartedAt(Date.now()); setAdding(true) }
  const updateSet = (ei: number, si: number, patch: Partial<SetEntry>) =>
    setEntries((es) => es.map((e, i) => (i !== ei ? e : { ...e, sets: e.sets.map((x, j) => (j === si ? { ...x, ...patch } : x)) })))
  const toggleDone = (ei: number, si: number) => {
    const set = entries[ei].sets[si]
    if (!set.completed) {
      if (!(set.reps > 0) && entries[ei].loadType !== 'timed') return setError('Enter reps above 0 before completing a set.')
      if (set.weightKg < 0) return setError('Weight cannot be negative.')
      setError(null)
      timer.start(rest)
    }
    updateSet(ei, si, { completed: !set.completed })
  }
  const finish = () => {
    const done = entries.map((e) => ({ ...e, sets: e.sets.filter((x) => x.completed) })).filter((e) => e.sets.length)
    if (!done.length) return setError('Complete at least one set before finishing.')
    s.saveWorkout({ id: uid(), date: new Date().toISOString(), name: name || 'Workout', mode, durationMin: Math.max(Math.round((Date.now() - (startedAt ?? Date.now())) / 60000), 1), bodyweightKg: s.profile?.weightKg ?? 70, exercises: done })
    setEntries([]); setStartedAt(null); timer.stop(); onDone()
  }

  const draft: WorkoutSession = { id: 'draft', date: '', name, mode, durationMin: 0, bodyweightKg: s.profile?.weightKg ?? 70, exercises: entries }

  if (!startedAt) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Start a session" subtitle={`Active routine: ${routine.name}`} />
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between gap-3 text-xs text-muted"><span>Weights in</span><UnitToggles only="weight" /></div>
            <Field label="Training mode" htmlFor="mode">
              <div id="mode" className="grid grid-cols-3 gap-2">
                {(Object.keys(MODE_DEFAULTS) as TrainingMode[]).map((m) => (
                  <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn('min-w-0 rounded-lg border px-2 py-2.5 text-left cursor-pointer', mode === m ? 'border-accent bg-accent-soft' : 'border-border')}>
                    <div className="text-[13px] font-semibold leading-tight [overflow-wrap:anywhere] sm:text-sm">{MODE_DEFAULTS[m].label}</div>
                    <div className="text-[11px] text-muted tabular">{MODE_DEFAULTS[m].repRange.join('–')} reps · {MODE_DEFAULTS[m].restSec}s rest</div>
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              {routine.days.map((d) => (
                <Button key={d.name} variant="outline" className="h-auto justify-start py-3" onClick={() => startDay(d.name)}>
                  <Dumbbell className="text-accent" /><span className="text-left"><span className="block">{d.name}</span><span className="block text-[11px] font-normal text-muted">{d.exercises.length} exercises</span></span>
                </Button>
              ))}
            </div>
            <Button variant="ghost" onClick={startEmpty}><Plus />Empty session</Button>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="How progression works" />
          <CardBody className="space-y-2 text-xs text-muted">
            <p>Each exercise is pre-filled from your last performance plus a suggestion (double progression): when every working set reaches the top of the rep range with reps in reserve, the suggested load goes up. Otherwise, add reps first.</p>
            <p>Suggestions are pre-filled values only. Edit any number before you complete a set. GYMnetics never changes your routine on its own.</p>
            <p>Completing a set starts the rest timer ({rest}s for {MODE_DEFAULTS[mode].label.toLowerCase()}).</p>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-4 pb-24">
      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Input aria-label="Session name" value={name} onChange={(e) => setName(e.target.value)} className="h-9 w-56 font-semibold" />
            <div className="mt-1 text-xs text-muted tabular">{MODE_DEFAULTS[mode].label} · {completedSets(draft)} sets done · {Math.round(showWeight(sessionVolume(draft), wu, 0)).toLocaleString()} {wu} volume</div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => timer.start(rest)}><Timer />Rest</Button>
            <Button variant="ghost" onClick={() => { setStartedAt(null); setEntries([]); timer.stop() }}>Discard</Button>
            <Button onClick={finish}><Check />Finish</Button>
          </div>
        </CardBody>
      </Card>
      {error && <Notice tone="danger">{error}</Notice>}
      {entries.map((e, ei) => {
        const ex = EXERCISE_BY_ID[e.exerciseId]
        const last = lastEntryFor(s.workouts, e.exerciseId)
        const sug = suggestProgression(last, mode, { lowerBody: ex?.lowerBody })
        const stall = detectStall(historyFor(s.workouts, e.exerciseId), ex?.substitutions[0] ? EXERCISE_BY_ID[ex.substitutions[0]]?.name : undefined)
        const timed = e.loadType === 'timed'
        return (
          <Card key={ei}>
            <CardHeader title={ex?.name ?? e.exerciseId} subtitle={kgTextIn(stall.stalled ? `${sug.message} ${stall.message}` : sug.message, wu)}
              action={<Button size="icon" variant="ghost" aria-label="Remove exercise" onClick={() => setEntries((es) => es.filter((_, i) => i !== ei))}><Trash2 /></Button>} />
            <CardBody className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Select aria-label="Load type" className="h-8 min-w-0 flex-1 basis-36 text-xs" value={e.loadType} onChange={(ev) => setEntries((es) => es.map((x, i) => (i === ei ? { ...x, loadType: ev.target.value as ExerciseEntry['loadType'] } : x)))}>
                  <option value="weighted">Weighted</option>
                  <option value="bodyweight">Bodyweight</option>
                  <option value="weighted_bodyweight">Bodyweight + added load</option>
                  <option value="assisted">Assisted ({wu} of assistance)</option>
                  <option value="timed">Timed hold</option>
                </Select>
                {ex?.substitutions.length ? (
                  <Select aria-label="Substitute exercise" className="h-8 min-w-0 flex-1 basis-36 text-xs" value="" onChange={(ev) => ev.target.value && setEntries((es) => es.map((x, i) => (i === ei ? newEntry(ev.target.value, s.workouts, mode) : x)))}>
                    <option value="">Swap exercise…</option>
                    {ex.substitutions.map((id) => <option key={id} value={id}>{EXERCISE_BY_ID[id]?.name}</option>)}
                  </Select>
                ) : null}
                {last && <span className="w-full text-muted">Last: {last.sets.filter((x) => x.completed).map((x) => (timed ? `${x.durationSec}s` : `${showWeight(x.weightKg, wu)}×${x.reps}`)).join(', ')}</span>}
              </div>
              <div className="grid grid-cols-[28px_1fr_1fr_64px_40px] items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted">
                <span>Set</span><span>{timed ? 'Seconds' : e.loadType === 'assisted' ? `Assist ${wu}` : e.loadType === 'bodyweight' ? `Added ${wu}` : wu}</span><span>{timed ? '—' : 'Reps'}</span><span>RIR</span><span />
              </div>
              {e.sets.map((set, si) => (
                <div key={si} className={cn('grid grid-cols-[28px_1fr_1fr_64px_40px] items-center gap-2', set.completed && 'opacity-70')}>
                  <span className="text-center text-sm font-semibold tabular">{si + 1}</span>
                  {timed
                    ? <Input aria-label={`Set ${si + 1} seconds`} type="number" inputMode="numeric" value={set.durationSec ?? 0} onChange={(ev) => updateSet(ei, si, { durationSec: Number(ev.target.value) })} />
                    : <WeightInput aria-label={`Set ${si + 1} weight`} kg={set.weightKg} disabled={e.loadType === 'bodyweight'} onKg={(v) => updateSet(ei, si, { weightKg: Number.isFinite(v) ? v : 0 })} />}
                  {timed ? <span className="text-center text-muted">—</span> : <Input aria-label={`Set ${si + 1} reps`} type="number" inputMode="numeric" value={set.reps} onChange={(ev) => updateSet(ei, si, { reps: Number(ev.target.value) })} />}
                  <Input aria-label={`Set ${si + 1} RIR`} type="number" min={0} max={10} value={set.rir ?? ''} onChange={(ev) => updateSet(ei, si, { rir: ev.target.value === '' ? null : Number(ev.target.value), rpe: ev.target.value === '' ? null : 10 - Number(ev.target.value) })} />
                  <button type="button" aria-label={`Complete set ${si + 1}`} aria-pressed={set.completed} onClick={() => toggleDone(ei, si)} className={cn('grid size-10 place-items-center rounded-lg border cursor-pointer', set.completed ? 'border-accent bg-accent text-accent-fg' : 'border-border text-muted')}><Check className="size-4" /></button>
                </div>
              ))}
              <div className="flex gap-2 pt-1">
                <Button size="sm" variant="ghost" onClick={() => setEntries((es) => es.map((x, i) => (i === ei ? { ...x, sets: [...x.sets, { ...x.sets[x.sets.length - 1], completed: false }] } : x)))}><Plus />Set</Button>
              </div>
            </CardBody>
          </Card>
        )
      })}
      {adding ? <ExercisePicker onPick={(id) => { setEntries((es) => [...es, newEntry(id, s.workouts, mode)]); setAdding(false) }} onClose={() => setAdding(false)} /> : <Button variant="outline" onClick={() => setAdding(true)}><Plus />Add exercise</Button>}
      {timer.active && <RestTimerBar t={timer} defaultSec={rest} />}
    </div>
  )
}

function ExercisePicker({ onPick, onClose }: { onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const list = EXERCISES.filter((e) => e.name.toLowerCase().includes(q.toLowerCase()) || e.primary.toLowerCase().includes(q.toLowerCase()))
  return (
    <Card>
      <CardHeader title="Add exercise" action={<Button size="sm" variant="ghost" onClick={onClose}>Close</Button>} />
      <CardBody className="space-y-2">
        <Input aria-label="Search exercises" placeholder="Search by name or muscle" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid max-h-72 gap-1 overflow-auto sm:grid-cols-2">
          {list.map((e) => <button key={e.id} type="button" onClick={() => onPick(e.id)} className="rounded-md px-3 py-2 text-left text-sm hover:bg-surface-2 cursor-pointer">{e.name} <span className="text-xs text-muted">· {e.primary}</span></button>)}
        </div>
      </CardBody>
    </Card>
  )
}

function Routines() {
  const s = useApp()
  const routines = allRoutines(s)
  const [name, setName] = useState('My program')
  const [days, setDays] = useState<RoutineTemplate['days']>([{ name: 'Day 1', exercises: ['squat', 'bench-press', 'barbell-row'] }])
  const [msg, setMsg] = useState<string | null>(null)

  const save = () => {
    if (!name.trim() || !days.length || days.some((d) => !d.name.trim() || !d.exercises.length)) return setMsg('Each day needs a name and at least one exercise.')
    const r: RoutineTemplate = { id: `custom-${uid()}`, name: name.trim(), split: 'custom', days, custom: true }
    s.saveRoutine(r)
    s.setActiveRoutine(r.id)
    setMsg(`"${r.name}" saved and set as your active routine.`)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        {routines.map((r) => (
          <Card key={r.id} className={cn(s.activeRoutineId === r.id && 'border-accent')}>
            <CardHeader title={r.name} subtitle={r.days.map((d) => d.name).join(' · ')} action={s.activeRoutineId === r.id ? <Badge tone="accent">Active</Badge> : <Button size="sm" variant="outline" onClick={() => s.setActiveRoutine(r.id)}>Use</Button>} />
            <CardBody className="grid gap-2 pt-3 text-xs text-muted sm:grid-cols-2">
              {r.days.map((d) => <div key={d.name}><span className="font-medium text-foreground">{d.name}:</span> {d.exercises.map((id) => EXERCISE_BY_ID[id]?.name).join(', ')}</div>)}
            </CardBody>
          </Card>
        ))}
      </div>
      <Card className="self-start">
        <CardHeader title="Build a custom program" subtitle="Adjust days and exercises. Your routine only changes when you save it." />
        <CardBody className="space-y-3">
          <Field label="Program name" htmlFor="rname"><Input id="rname" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {days.map((d, di) => (
            <div key={di} className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex gap-2"><Input aria-label="Day name" value={d.name} onChange={(e) => setDays((ds) => ds.map((x, i) => (i === di ? { ...x, name: e.target.value } : x)))} /><Button size="icon" variant="ghost" aria-label="Remove day" onClick={() => setDays((ds) => ds.filter((_, i) => i !== di))}><Trash2 /></Button></div>
              <div className="flex flex-wrap gap-1">
                {d.exercises.map((id, xi) => <button key={xi} type="button" onClick={() => setDays((ds) => ds.map((x, i) => (i === di ? { ...x, exercises: x.exercises.filter((_, j) => j !== xi) } : x)))} className="rounded-md bg-surface-2 px-2 py-1 text-xs hover:line-through cursor-pointer" title="Remove">{EXERCISE_BY_ID[id]?.name} ×</button>)}
              </div>
              <Select aria-label="Add exercise to day" value="" onChange={(e) => e.target.value && setDays((ds) => ds.map((x, i) => (i === di ? { ...x, exercises: [...x.exercises, e.target.value] } : x)))}>
                <option value="">+ Add exercise…</option>
                {EXERCISES.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </Select>
            </div>
          ))}
          <div className="flex gap-2"><Button variant="outline" onClick={() => setDays((ds) => [...ds, { name: `Day ${ds.length + 1}`, exercises: [] }])}><Plus />Day</Button><Button onClick={save}>Save program</Button></div>
          {msg && <p className="text-xs text-accent" role="status">{msg}</p>}
        </CardBody>
      </Card>
    </div>
  )
}

function Library() {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'all' | 'gym' | 'calisthenics'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const list = EXERCISES.filter((e) => (kind === 'all' || e.kind === kind) && (e.name + e.primary + e.muscles.join(' ')).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input aria-label="Search exercises" className="pl-9" placeholder="Search exercises or muscles" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Tabs value={kind} onChange={setKind} items={[{ value: 'all', label: 'All' }, { value: 'gym', label: 'Gym' }, { value: 'calisthenics', label: 'Calisthenics' }]} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((e) => (
          <Card key={e.id} className="cursor-pointer" onClick={() => setOpen(open === e.id ? null : e.id)}>
            <CardBody className="space-y-2">
              <div className="flex items-start justify-between gap-2"><span className="text-sm font-semibold">{e.name}</span><Badge tone={e.kind === 'calisthenics' ? 'info' : 'neutral'}>{e.kind}</Badge></div>
              <div className="text-xs text-muted">{e.muscles.join(', ')} · {e.equipment}</div>
              {open === e.id && (
                <div className="space-y-2 border-t border-border pt-2 text-xs">
                  <div><div className="font-medium">Form cues</div><ul className="mt-1 list-inside list-disc text-muted">{e.cues.map((c) => <li key={c}>{c}</li>)}</ul></div>
                  {e.substitutions.length > 0 && <div><div className="font-medium">Substitutions</div><div className="mt-1 flex flex-wrap gap-1">{e.substitutions.map((id) => <span key={id} className="rounded bg-surface-2 px-1.5 py-0.5"><Repeat className="mr-1 inline size-3" />{EXERCISE_BY_ID[id]?.name}</span>)}</div></div>}
                  <p className="text-[11px] text-muted">Video demonstrations: planned.</p>
                </div>
              )}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  )
}

function HistoryView() {
  const workouts = useApp((s) => s.workouts)
  const del = useApp((s) => s.deleteWorkout)
  const { weight: wu } = useUnits()
  const prs = useMemo(() => personalRecords(workouts), [workouts])
  const tracked = Object.keys(prs).filter((id) => EXERCISE_BY_ID[id]?.kind === 'gym').slice(0, 8)
  const [exId, setExId] = useState<string>(tracked[0] ?? 'bench-press')
  const series = [...workouts].reverse().flatMap((w) => {
    const e = w.exercises.find((x) => x.exerciseId === exId)
    if (!e) return []
    const best = Math.max(...e.sets.filter((x) => x.completed).map((x) => estimate1RM(x.weightKg, x.reps)))
    return [{ date: shortDate(w.date), e1rm: showWeight(best, wu) }]
  })

  if (!workouts.length) return <EmptyState icon={<History />} title="No workouts logged yet" body="Finish a session to see history, volume and personal records. You can also load demo data from the dashboard." />

  return (
    <div className="space-y-6">
      <WeeklyVolume />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Strength progression" subtitle="Best estimated 1RM per session (Epley)" action={<Select aria-label="Exercise" className="h-8 w-44 text-xs" value={exId} onChange={(e) => setExId(e.target.value)}>{Object.keys(prs).map((id) => <option key={id} value={id}>{EXERCISE_BY_ID[id]?.name ?? id}</option>)}</Select>} />
          <CardBody className="h-64">
            {series.length < 2 ? <EmptyState title="Log this exercise twice to see a trend" /> : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} margin={{ left: -16, right: 8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={['auto', 'auto']} tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                  <Line dataKey="e1rm" name={`e1RM (${wu})`} stroke="var(--accent)" strokeWidth={2} dot={{ r: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Personal records" action={<Trophy className="size-4 text-warning" />} />
          <CardBody className="space-y-1.5 text-sm">
            {Object.values(prs).slice(0, 10).map((p) => (
              <div key={p.exerciseId} className="flex justify-between gap-2 border-b border-border/60 py-1">
                <span className="truncate">{EXERCISE_BY_ID[p.exerciseId]?.name ?? p.exerciseId}</span>
                <span className="tabular text-muted">{p.longestHoldSec ? `${p.longestHoldSec}s` : p.heaviestKg ? `${formatWeight(p.heaviestKg, wu)} · e1RM ${Math.round(showWeight(p.bestE1RM, wu, 0))}` : `${p.mostReps} reps`}</span>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>
      <Card>
        <CardHeader title="Calisthenics skill board" subtitle="Best recorded performance per skill" />
        <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CALI_SKILLS.map((id) => {
            const p = prs[id]
            return (
              <div key={id} className="rounded-lg border border-border p-3">
                <div className="text-xs text-muted">{EXERCISE_BY_ID[id]?.name}</div>
                <div className="font-display text-2xl font-bold tabular">{p ? (p.longestHoldSec ? `${p.longestHoldSec}s` : `${p.mostReps}`) : '—'}</div>
                <div className="text-[10px] text-muted">{p ? (p.longestHoldSec ? 'longest hold' : 'max reps') : 'not logged'}</div>
              </div>
            )
          })}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Workout history" />
        <CardBody>
          <ul className="divide-y divide-border">
            {workouts.map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium">{w.name}<Badge>{MODE_DEFAULTS[w.mode].label}</Badge>{w.demo && <Badge>Demo</Badge>}</div>
                  <div className="text-xs text-muted tabular">{shortDate(w.date)} · {w.durationMin} min · {completedSets(w)} sets · {Math.round(showWeight(sessionVolume(w), wu, 0)).toLocaleString()} {wu} volume</div>
                </div>
                <Button size="icon" variant="ghost" aria-label={`Delete ${w.name}`} onClick={() => del(w.id)}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  )
}
