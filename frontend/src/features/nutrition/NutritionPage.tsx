import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronLeft, ChevronRight, Plus, Trash2, UtensilsCrossed } from 'lucide-react'
import { formatNutrient, MICRO_KEYS, microTarget, NUTRIENT_META, progress, UPPER_LIMITS, type NutrientKey } from '@/domain/nutrients'
import { useApp } from '@/store/useApp'
import { dailyTotals, targetsOf } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Notice, PageHeader, ProgressBar, Ring, Tabs } from '@/components/ui'
import { addDays, shortDate, todayISO } from '@/lib/utils'
import { AddFoodPanel, MEALS } from './components'
import { Recommendations } from './Recommendations'
import { CustomFoodForm, RecipeBuilder } from './Library'

type Tab = 'diary' | 'micros' | 'reports' | 'library'

export function NutritionPage() {
  const [tab, setTab] = useState<Tab>('diary')
  const [date, setDate] = useState(todayISO())
  const isToday = date === todayISO()

  return (
    <div>
      <PageHeader title="Nutrition" subtitle="Log meals, track macros and micronutrients against your targets." action={
        <div className="flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
          <Button size="icon" variant="ghost" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><ChevronLeft /></Button>
          <span className="min-w-24 text-center text-sm font-medium tabular">{isToday ? 'Today' : shortDate(date)}</span>
          <Button size="icon" variant="ghost" aria-label="Next day" disabled={isToday} onClick={() => setDate(addDays(date, 1))}><ChevronRight /></Button>
        </div>
      } />
      <Tabs className="mb-6" value={tab} onChange={setTab} items={[{ value: 'diary', label: 'Diary' }, { value: 'micros', label: 'Micronutrients' }, { value: 'reports', label: 'Reports' }, { value: 'library', label: 'Foods & recipes' }]} />
      {tab === 'diary' && <Diary date={date} />}
      {tab === 'micros' && <Micros date={date} />}
      {tab === 'reports' && <Reports />}
      {tab === 'library' && <div className="grid gap-6 lg:grid-cols-2"><CustomFoodForm /><RecipeBuilder date={date} /></div>}
    </div>
  )
}

function MacroSummary({ date }: { date: string }) {
  const s = useApp()
  const t = targetsOf(s)!
  const totals = dailyTotals(s, date)
  const kcal = progress(totals.kcal.value, t.calorieTarget)
  const rows: { key: NutrientKey; target: number | null; tone?: 'accent' | 'info' | 'warning' }[] = [
    { key: 'protein', target: t.proteinG },
    { key: 'carbs', target: t.carbsG, tone: 'info' },
    { key: 'fat', target: t.fatG, tone: 'warning' },
    { key: 'fiber', target: t.fiberG },
  ]
  return (
    <Card>
      <CardBody className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
        <div className="flex justify-center">
          <Ring value={kcal.consumed} max={kcal.target} size={160}>
            <div>
              <div className="font-display text-3xl font-bold tabular">{Math.round(kcal.consumed)}</div>
              <div className="text-[11px] text-muted">of {kcal.target} kcal</div>
              <div className={`mt-1 text-xs font-medium ${kcal.remaining < 0 ? 'text-warning' : 'text-accent'}`}>{kcal.remaining < 0 ? `${Math.abs(Math.round(kcal.remaining))} over` : `${Math.round(kcal.remaining)} left`}</div>
            </div>
          </Ring>
        </div>
        <div className="space-y-3">
          {rows.map((r) => {
            const tot = totals[r.key]
            const p = progress(tot.value, r.target ?? 0)
            return (
              <div key={r.key}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium">{NUTRIENT_META[r.key].label}</span>
                  <span className="tabular text-muted">{Math.round(p.consumed)} / {p.target} g · {Math.round(p.pct)}% · {p.remaining >= 0 ? `${Math.round(p.remaining)} g left` : `${Math.abs(Math.round(p.remaining))} g over`}</span>
                </div>
                <ProgressBar value={p.consumed} max={p.target} tone={r.tone} label={NUTRIENT_META[r.key].label} />
                {tot.unknownCount > 0 && <div className="mt-0.5 text-[10px] text-muted">{tot.unknownCount} item(s) have no {NUTRIENT_META[r.key].label.toLowerCase()} data</div>}
              </div>
            )
          })}
          <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
            {(['satFat', 'unsatFat', 'sugar'] as const).map((k) => (
              <div key={k} className="rounded-md bg-surface-2 px-2 py-1.5">
                <div className="text-muted">{NUTRIENT_META[k].label}</div>
                <div className="font-medium tabular">{formatNutrient(totals[k].value, 'g')} g{totals[k].unknownCount > 0 && <span className="text-muted"> +?</span>}</div>
              </div>
            ))}
          </div>
        </div>
      </CardBody>
    </Card>
  )
}

function Diary({ date }: { date: string }) {
  const logs = useApp((s) => s.foodLogs)
  const remove = useApp((s) => s.removeFoodLog)
  const allSupLogs = useApp((s) => s.supplementLogs)
  const supLogs = allSupLogs.filter((l) => l.date === date)
  const supplements = useApp((s) => s.supplements)
  const [adding, setAdding] = useState(false)
  const day = logs.filter((l) => l.date === date)

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-6">
        <MacroSummary date={date} />
        <Card>
          <CardHeader title="Food diary" action={<Button size="sm" onClick={() => setAdding((a) => !a)}><Plus />{adding ? 'Close' : 'Add food'}</Button>} />
          <CardBody className="space-y-5">
            {adding && <AddFoodPanel date={date} />}
            {day.length === 0 && !adding && <EmptyState icon={<UtensilsCrossed />} title="Nothing logged for this day" body="Add foods from the database, scan a meal, or log a recipe." action={<Button size="sm" onClick={() => setAdding(true)}><Plus />Add food</Button>} />}
            {MEALS.map((m) => {
              const items = day.filter((l) => l.meal === m.id)
              if (!items.length) return null
              const kcal = items.reduce((a, l) => a + (l.nutrients.kcal ?? 0), 0)
              return (
                <section key={m.id}>
                  <div className="mb-1.5 flex justify-between text-xs font-semibold uppercase tracking-wider text-muted"><span>{m.label}</span><span className="tabular">{Math.round(kcal)} kcal</span></div>
                  <ul className="divide-y divide-border rounded-lg border border-border">
                    {items.map((l) => (
                      <li key={l.id} className="flex items-center gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 truncate text-sm font-medium">{l.foodName}{l.demo && <Badge>Demo</Badge>}{l.viaScanner && <Badge tone="info">Scanned</Badge>}</div>
                          <div className="truncate text-xs text-muted tabular">{l.servingLabel} · P {formatNutrient(l.nutrients.protein ?? 0, 'g')} · C {formatNutrient(l.nutrients.carbs ?? 0, 'g')} · F {formatNutrient(l.nutrients.fat ?? 0, 'g')}</div>
                        </div>
                        <span className="text-sm font-medium tabular">{Math.round(l.nutrients.kcal ?? 0)}</span>
                        <Button size="icon" variant="ghost" aria-label={`Remove ${l.foodName}`} onClick={() => remove(l.id)}><Trash2 /></Button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            {supLogs.length > 0 && (
              <section>
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Supplements (counted in totals)</div>
                <ul className="divide-y divide-border rounded-lg border border-border text-sm">
                  {supLogs.map((l) => <li key={l.id} className="flex justify-between px-3 py-2"><span>{supplements.find((x) => x.id === l.supplementId)?.name ?? 'Supplement'} × {l.servings}</span><span className="tabular text-muted">{Math.round(l.nutrients.kcal ?? 0)} kcal · {Math.round(l.nutrients.protein ?? 0)} g P</span></li>)}
                </ul>
              </section>
            )}
          </CardBody>
        </Card>
      </div>
      <div className="space-y-6"><Recommendations /></div>
    </div>
  )
}

function Micros({ date }: { date: string }) {
  const s = useApp()
  const sex = s.profile!.sex
  const totals = dailyTotals(s, date)
  const dayCount = s.foodLogs.filter((l) => l.date === date).length
  return (
    <Card>
      <CardHeader title="Micronutrient overview" subtitle="Reference: US IOM/NASEM Dietary Reference Intakes, adults 19–50. Philippine PDRI support is planned." />
      <CardBody className="space-y-4">
        <Notice tone="info">Totals only include foods whose records contain that nutrient. "Unknown" counts items with no data, so the real intake may be higher. A food diary alone can't diagnose a deficiency.</Notice>
        {dayCount === 0 && <EmptyState title="No foods logged for this day" />}
        <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
          {MICRO_KEYS.map((k) => {
            const ref = microTarget(k, sex)
            const t = totals[k]
            const p = progress(t.value, ref)
            const ul = UPPER_LIMITS[k]
            const overUL = ul && t.value > ul.value
            const isLimit = k === 'sodium'
            return (
              <div key={k}>
                <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium">{NUTRIENT_META[k].label}</span>
                  <span className="tabular text-muted">{formatNutrient(t.value, NUTRIENT_META[k].unit)} / {ref} {NUTRIENT_META[k].unit} · {Math.round(p.pct)}%</span>
                </div>
                <ProgressBar value={t.value} max={ref} tone={isLimit && t.value > ref ? 'warning' : 'accent'} label={NUTRIENT_META[k].label} />
                <div className="mt-0.5 flex gap-2 text-[10px] text-muted">
                  {isLimit && <span>Upper target, not a goal</span>}
                  {t.unknownCount > 0 && <span>{t.unknownCount} item(s) unknown</span>}
                  {overUL && <span className="text-danger">Above upper limit ({ul!.value} {NUTRIENT_META[k].unit}{ul!.note ? `, ${ul!.note}` : ''})</span>}
                </div>
              </div>
            )
          })}
        </div>
      </CardBody>
    </Card>
  )
}

function Reports() {
  const s = useApp()
  const t = targetsOf(s)!
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(todayISO(), -6 + i)), [])
  const data = days.map((d) => {
    const tot = dailyTotals(s, d)
    return { date: shortDate(d), kcal: Math.round(tot.kcal.value), protein: Math.round(tot.protein.value), logged: s.foodLogs.some((l) => l.date === d) }
  })
  const loggedDays = data.filter((d) => d.logged)
  const avg = (k: 'kcal' | 'protein') => (loggedDays.length ? Math.round(loggedDays.reduce((a, d) => a + d[k], 0) / loggedDays.length) : 0)
  const history = s.foodLogs.slice(0, 25)

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardBody><div className="text-xs text-muted">Avg calories (logged days)</div><div className="font-display text-3xl font-bold tabular">{avg('kcal')}</div><div className="text-xs text-muted">target {t.calorieTarget}</div></CardBody></Card>
        <Card><CardBody><div className="text-xs text-muted">Avg protein</div><div className="font-display text-3xl font-bold tabular">{avg('protein')} g</div><div className="text-xs text-muted">target {t.proteinG} g</div></CardBody></Card>
        <Card><CardBody><div className="text-xs text-muted">Days logged this week</div><div className="font-display text-3xl font-bold tabular">{loggedDays.length}/7</div><div className="text-xs text-muted">consistency</div></CardBody></Card>
      </div>
      <Card>
        <CardHeader title="Last 7 days — calories" />
        <CardBody className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ left: -16, right: 8 }}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="date" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
              <ReferenceLine y={t.calorieTarget} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: 'target', fill: 'var(--muted)', fontSize: 10, position: 'insideTopRight' }} />
              <Bar dataKey="kcal" name="Calories" fill="var(--accent)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Food history" subtitle="Most recent entries. Each keeps the nutrient snapshot from when it was logged." />
        <CardBody>
          {history.length === 0 ? <EmptyState title="No food history yet" /> : (
            <ul className="divide-y divide-border text-sm">
              {history.map((l) => <li key={l.id} className="flex justify-between gap-2 py-2"><span className="truncate">{shortDate(l.date)} · {l.foodName} <span className="text-muted">({l.servingLabel})</span> {l.demo && <Badge>Demo</Badge>}</span><span className="tabular text-muted">{Math.round(l.nutrients.kcal ?? 0)} kcal</span></li>)}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
