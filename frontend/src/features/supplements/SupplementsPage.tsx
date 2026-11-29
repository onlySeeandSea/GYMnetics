import { useState } from 'react'
import { Check, Pill, Plus, Trash2 } from 'lucide-react'
import { NUTRIENT_META, UPPER_LIMITS, type MicroKey, type NutrientKey, type NutrientValues } from '@/domain/nutrients'
import { SUPPLEMENT_PRESETS } from '@/data/supplements'
import { useApp } from '@/store/useApp'
import { dailyTotals } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Select } from '@/components/ui'
import { todayISO } from '@/lib/utils'

const EDITABLE: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat', 'vitD', 'vitC', 'magnesium', 'zinc', 'calcium', 'iron']

export function SupplementsPage() {
  const s = useApp()
  const today = todayISO()
  const todayLogs = s.supplementLogs.filter((l) => l.date === today)
  const totals = dailyTotals(s, today)
  const warnings = (Object.keys(UPPER_LIMITS) as MicroKey[]).filter((k) => totals[k].value > UPPER_LIMITS[k]!.value)

  return (
    <div>
      <PageHeader title="Supplements" subtitle="Register what you take and log daily doses. Nutrients from supplements count toward your daily totals once." />
      <Notice tone="info" className="mb-6">GYMnetics tracks supplements; it does not prescribe them or suggest dosages. Enter the amounts printed on your product's label. Talk to a health professional before starting or changing supplements.</Notice>
      {warnings.length > 0 && (
        <Notice tone="danger" className="mb-6">
          Today's intake is above the adult tolerable upper limit for {warnings.map((k) => `${NUTRIENT_META[k].label} (${Math.round(totals[k].value)} / ${UPPER_LIMITS[k]!.value} ${NUTRIENT_META[k].unit}${UPPER_LIMITS[k]!.note ? `, ${UPPER_LIMITS[k]!.note}` : ''})`).join(', ')}. Reference: US IOM Tolerable Upper Intake Levels.
        </Notice>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Today" subtitle={`${todayLogs.length} dose(s) logged`} />
            <CardBody className="space-y-2">
              {s.supplements.filter((x) => x.active).length === 0 && <EmptyState icon={<Pill />} title="No supplements registered" body="Register what you take under Register a supplement, then log doses here." />}
              {s.supplements.filter((x) => x.active).map((sup) => {
                const taken = todayLogs.filter((l) => l.supplementId === sup.id).reduce((a, l) => a + l.servings, 0)
                return (
                  <div key={sup.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{sup.name} {sup.brand && <span className="text-xs text-muted">· {sup.brand}</span>}</div>
                      <div className="text-xs text-muted tabular">{sup.servingLabel} · planned {sup.servingsPerDay}/day at {sup.time} · taken {taken}</div>
                    </div>
                    <Button size="sm" variant={taken >= sup.servingsPerDay ? 'secondary' : 'default'} onClick={() => s.logSupplement(sup.id)}>{taken >= sup.servingsPerDay ? <Check /> : <Plus />}Log dose</Button>
                  </div>
                )
              })}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="History" />
            <CardBody>
              {s.supplementLogs.length === 0 ? <EmptyState title="No doses logged yet" /> : (
                <ul className="divide-y divide-border text-sm">
                  {s.supplementLogs.slice(0, 20).map((l) => (
                    <li key={l.id} className="flex items-center justify-between py-2">
                      <span>{s.supplements.find((x) => x.id === l.supplementId)?.name} × {l.servings} <span className="text-xs text-muted">· {new Date(l.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></span>
                      <Button size="icon" variant="ghost" aria-label="Remove dose" onClick={() => s.removeSupplementLog(l.id)}><Trash2 /></Button>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
        <RegisterSupplement />
      </div>
    </div>
  )
}

function RegisterSupplement() {
  const add = useApp((s) => s.addSupplement)
  const supplements = useApp((s) => s.supplements)
  const update = useApp((s) => s.updateSupplement)
  const [presetId, setPresetId] = useState('whey')
  const preset = SUPPLEMENT_PRESETS.find((p) => p.id === presetId)!
  const [name, setName] = useState(preset.name)
  const [brand, setBrand] = useState('')
  const [servingLabel, setServingLabel] = useState(preset.servingLabel)
  const [perServing, setPerServing] = useState<NutrientValues>(preset.perServing)
  const [servingsPerDay, setServingsPerDay] = useState(1)
  const [time, setTime] = useState('08:00')
  const [msg, setMsg] = useState<string | null>(null)

  const choose = (id: string) => {
    const p = SUPPLEMENT_PRESETS.find((x) => x.id === id)!
    setPresetId(id); setName(p.name); setServingLabel(p.servingLabel); setPerServing(p.perServing)
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setMsg('Name is required.')
    if (!(servingsPerDay > 0)) return setMsg('Servings per day must be at least 1.')
    add({ presetId, name: name.trim(), brand: brand.trim(), servingLabel, perServing, servingsPerDay, time, active: true })
    setMsg(`${name} registered.`)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Register a supplement" subtitle="Preset values are typical labels — replace them with your product's label." />
        <CardBody>
          <form className="space-y-3" onSubmit={submit}>
            <Field label="Type" htmlFor="sup-type"><Select id="sup-type" value={presetId} onChange={(e) => choose(e.target.value)}>{SUPPLEMENT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Name" htmlFor="sup-name"><Input id="sup-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label="Brand" htmlFor="sup-brand"><Input id="sup-brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="optional" /></Field>
              <Field label="Serving" htmlFor="sup-serv"><Input id="sup-serv" value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} /></Field>
              <Field label="Servings per day" htmlFor="sup-n"><Input id="sup-n" type="number" min={1} value={servingsPerDay} onChange={(e) => setServingsPerDay(Number(e.target.value))} /></Field>
              <Field label="Scheduled time" htmlFor="sup-time"><Input id="sup-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
            </div>
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted">Nutrients per serving (from label)</div>
              <div className="grid gap-2">
                {EDITABLE.map((k) => (
                  <label key={k} className="flex items-center gap-2 text-xs">
                    <span className="w-28 shrink-0 text-muted">{NUTRIENT_META[k].label.replace('Carbohydrates', 'Carbs')}</span>
                    <Input aria-label={NUTRIENT_META[k].label} type="number" step="any" inputMode="decimal" className="h-8 min-w-0 flex-1" value={perServing[k] ?? ''} onChange={(e) => setPerServing((p) => ({ ...p, [k]: e.target.value === '' ? undefined : Number(e.target.value) }))} />
                    <span className="w-8 shrink-0 text-muted">{NUTRIENT_META[k].unit}</span>
                  </label>
                ))}
              </div>
            </div>
            {msg && <p className="text-xs text-accent" role="status">{msg}</p>}
            <Button type="submit"><Plus />Register</Button>
          </form>
        </CardBody>
      </Card>
      {supplements.length > 0 && (
        <Card>
          <CardHeader title="Registered" />
          <CardBody className="space-y-1.5">
            {supplements.map((x) => (
              <div key={x.id} className="flex items-center justify-between text-sm">
                <span>{x.name} {!x.active && <Badge>Paused</Badge>}</span>
                <Button size="sm" variant="ghost" onClick={() => update(x.id, { active: !x.active })}>{x.active ? 'Pause' : 'Resume'}</Button>
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  )
}
