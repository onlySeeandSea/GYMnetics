import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Droplets, Plus, Trash2 } from 'lucide-react'
import { useApp } from '@/store/useApp'
import { hydrationTargetOf, waterToday } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, Notice, PageHeader, Ring, Select } from '@/components/ui'
import { addDays, shortDate, todayISO } from '@/lib/utils'

export function HydrationPage() {
  const s = useApp()
  const today = todayISO()
  const target = hydrationTargetOf(s)
  const drunk = waterToday(s, today)
  const [custom, setCustom] = useState(300)
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, -6 + i)).map((d) => ({ date: shortDate(d), ml: waterToday(s, d) }))
  const h = s.hydration

  return (
    <div>
      <PageHeader title="Hydration" subtitle="A personal starting estimate you can adjust — not a universal rule." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardBody className="flex flex-col items-center gap-5">
            <Ring value={drunk} max={target.targetMl ?? 0} size={180} tone="var(--info)">
              <div>
                <Droplets className="mx-auto size-5 text-info" />
                <div className="font-display text-3xl font-bold tabular">{(drunk / 1000).toFixed(2)} L</div>
                <div className="text-[11px] text-muted">{target.targetMl ? `of ${(target.targetMl / 1000).toFixed(2)} L` : 'no target set'}</div>
              </div>
            </Ring>
            <div className="flex flex-wrap justify-center gap-2">
              {[250, 500, 750].map((ml) => <Button key={ml} variant="secondary" onClick={() => s.logWater(ml)}><Plus />{ml} ml</Button>)}
            </div>
            <div className="flex items-end gap-2">
              <Field label="Custom (ml)" htmlFor="water-custom"><Input id="water-custom" type="number" min={1} max={3000} className="w-28" value={custom} onChange={(e) => setCustom(Number(e.target.value))} /></Field>
              <Button onClick={() => custom > 0 && custom <= 3000 && s.logWater(custom)} disabled={!(custom > 0 && custom <= 3000)}>Log</Button>
            </div>
            {target.targetMl && s.hydration.fluidRestricted && drunk > target.targetMl && <Notice tone="danger">You've reached the fluid limit you entered.</Notice>}
            <ul className="w-full divide-y divide-border text-sm">
              {s.waterLogs.filter((w) => w.date === today).map((w) => (
                <li key={w.id} className="flex items-center justify-between py-1.5"><span className="tabular">{w.ml} ml <span className="text-xs text-muted">· {new Date(w.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span></span><Button size="icon" variant="ghost" aria-label="Remove entry" onClick={() => s.removeWaterLog(w.id)}><Trash2 /></Button></li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Your estimate" action={<Badge tone="info">Estimate</Badge>} />
            <CardBody className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Exercise today (min)" htmlFor="h-ex"><Input id="h-ex" type="number" min={0} max={600} value={h.exerciseMinutes} onChange={(e) => s.setHydration({ exerciseMinutes: Math.max(Number(e.target.value), 0) })} /></Field>
                <Field label="Sweat rate" htmlFor="h-sweat"><Select id="h-sweat" value={h.sweatRate} onChange={(e) => s.setHydration({ sweatRate: e.target.value as typeof h.sweatRate })}><option value="low">Low</option><option value="average">Average</option><option value="high">Heavy sweater</option></Select></Field>
                <Field label="Environment" htmlFor="h-env"><Select id="h-env" value={h.climate} onChange={(e) => s.setHydration({ climate: e.target.value as typeof h.climate })}><option value="temperate">Temperate / air-conditioned</option><option value="hot_humid">Hot & humid (e.g. PH outdoors)</option></Select></Field>
              </div>
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" checked={h.fluidRestricted} onChange={(e) => s.setHydration({ fluidRestricted: e.target.checked })} />I have a medical fluid restriction (e.g. kidney or heart condition)</label>
              {h.fluidRestricted && <Field label="Daily limit from your clinician (ml)" htmlFor="h-limit"><Input id="h-limit" type="number" value={h.restrictionMl ?? ''} onChange={(e) => s.setHydration({ restrictionMl: e.target.value === '' ? null : Number(e.target.value) })} /></Field>}
              {target.breakdown.length > 0 && (
                <dl className="space-y-1 text-xs">
                  {target.breakdown.map((b) => <div key={b.label} className="flex justify-between"><dt className="text-muted">{b.label}</dt><dd className="tabular">{b.ml} ml</dd></div>)}
                  <div className="flex justify-between border-t border-border pt-1 font-semibold"><dt>Total</dt><dd className="tabular">{target.targetMl} ml</dd></div>
                </dl>
              )}
              <p className="text-[11px] text-muted">{target.note}</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Last 7 days" />
            <CardBody className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={week} margin={{ left: -10, right: 8 }}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                  {target.targetMl && <ReferenceLine y={target.targetMl} stroke="var(--muted)" strokeDasharray="4 4" />}
                  <Bar dataKey="ml" name="Water (ml)" fill="var(--info)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardBody>
          </Card>
          <Notice tone="info">Reminders: your hydration reminder preference is saved in Personalization. Push notifications arrive with the Android app (Milestone 9).</Notice>
        </div>
      </div>
    </div>
  )
}
