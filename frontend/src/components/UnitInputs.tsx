import { useEffect, useState } from 'react'
import { cmToFtIn, ftInToCm, showLength, showWeight, toCm, toKg, type LengthUnit, type WeightUnit } from '@/domain/units'
import { useApp } from '@/store/useApp'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui'

export function useUnits() {
  return useApp((s) => s.units)
}

type NumInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

/**
 * A number field that shows a stored kg value in the user's unit and reports kg back. It keeps what was typed, so a
 * value isn't rewritten mid-typing by the conversion. Empty or invalid input reports NaN.
 */
export function WeightInput({ kg, onKg, unit, ...props }: NumInputProps & { kg: number; onKg: (kg: number) => void; unit?: WeightUnit }) {
  const own = useUnits().weight
  const u = unit ?? own
  return <ConvertedInput value={kg} onValue={onKg} show={(v) => showWeight(v, u, u === 'lb' ? 1 : 2)} store={(v) => toKg(v, u)} {...props} />
}

/** Body measurements (waist, chest...): cm or inches. */
export function LengthInput({ cm, onCm, unit, ...props }: NumInputProps & { cm: number; onCm: (cm: number) => void; unit?: LengthUnit }) {
  const own = useUnits().length
  const u = unit ?? own
  return <ConvertedInput value={cm} onValue={onCm} show={(v) => showLength(v, u)} store={(v) => toCm(v, u)} {...props} />
}

function ConvertedInput({ value, onValue, show, store, ...props }: NumInputProps & { value: number; onValue: (v: number) => void; show: (v: number) => number; store: (v: number) => number }) {
  const shown = Number.isFinite(value) ? String(show(value)) : ''
  const [text, setText] = useState(shown)
  // Follow outside changes (a reset, a unit switch) unless the text already means the same value.
  useEffect(() => {
    const typed = Number(text)
    if (text === '' ? Number.isFinite(value) : !(Number.isFinite(value) && Math.abs(store(typed) - value) < 1e-6)) setText(shown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown])
  return (
    <Input type="number" inputMode="decimal" step="any" value={text} {...props}
      onChange={(e) => { setText(e.target.value); const n = e.target.value === '' ? NaN : Number(e.target.value); onValue(Number.isFinite(n) ? store(n) : NaN) }} />
  )
}

/** Height: one cm field, or feet + inches. */
export function HeightInput({ cm, onCm, id, invalid }: { cm: number; onCm: (cm: number) => void; id?: string; invalid?: boolean }) {
  const unit = useUnits().length
  const parts = Number.isFinite(cm) ? cmToFtIn(cm) : null
  const [ft, setFt] = useState(parts ? String(parts.ft) : '')
  const [inch, setInch] = useState(parts ? String(parts.inch) : '')
  useEffect(() => {
    if (unit !== 'in') return
    const p = Number.isFinite(cm) ? cmToFtIn(cm) : null
    const typed = ftInToCm(Number(ft || 0), Number(inch || 0))
    if (!p || Math.abs(typed - cm) > 1.3) { setFt(p ? String(p.ft) : ''); setInch(p ? String(p.inch) : '') }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cm, unit])
  if (unit === 'cm') return <ConvertedInput id={id} aria-invalid={invalid} value={cm} onValue={onCm} show={(v) => Math.round(v * 10) / 10} store={(v) => v} />
  const report = (f: string, i: string) => {
    const nf = Number(f), ni = Number(i || 0)
    onCm(f !== '' && Number.isFinite(nf) && Number.isFinite(ni) ? ftInToCm(nf, ni) : NaN)
  }
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="relative">
        <Input id={id} aria-label="Height, feet" aria-invalid={invalid} type="number" inputMode="numeric" min={3} max={8} value={ft} className="pr-9"
          onChange={(e) => { setFt(e.target.value); report(e.target.value, inch) }} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">ft</span>
      </div>
      <div className="relative">
        <Input aria-label="Height, inches" aria-invalid={invalid} type="number" inputMode="numeric" min={0} max={11} value={inch} className="pr-9"
          onChange={(e) => { setInch(e.target.value); report(ft, e.target.value) }} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">in</span>
      </div>
    </div>
  )
}

/** kg/lb and cm/ft-in switches. */
export function UnitToggles({ className, only }: { className?: string; only?: 'weight' }) {
  const units = useUnits()
  const setUnits = useApp((s) => s.setUnits)
  const pill = (on: boolean) => cn('rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer', on ? 'bg-accent text-accent-fg' : 'text-muted hover:text-foreground')
  return (
    <div className={cn('flex flex-wrap gap-3', className)}>
      <div role="group" aria-label="Weight unit" className="inline-flex rounded-lg border border-border p-0.5">
        {(['kg', 'lb'] as const).map((u) => <button key={u} type="button" aria-pressed={units.weight === u} className={pill(units.weight === u)} onClick={() => setUnits({ weight: u })}>{u}</button>)}
      </div>
      {only !== 'weight' && <div role="group" aria-label="Height and measurement unit" className="inline-flex rounded-lg border border-border p-0.5">
        {([['cm', 'cm'], ['in', 'ft / in']] as const).map(([u, label]) => <button key={u} type="button" aria-pressed={units.length === u} className={pill(units.length === u)} onClick={() => setUnits({ length: u })}>{label}</button>)}
      </div>}
    </div>
  )
}
