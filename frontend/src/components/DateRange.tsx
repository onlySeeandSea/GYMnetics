import { useState } from 'react'
import { addDays, cn, shortDate, todayISO } from '@/lib/utils'
import { Input } from '@/components/ui'

export interface DateRange { from: string; to: string }

export const PRESETS = [7, 14, 30, 90] as const

/** Days in a range, both ends included. */
export function rangeDays(r: DateRange): string[] {
  const out: string[] = []
  for (let d = r.from; d <= r.to && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

export function lastDays(n: number, today = todayISO()): DateRange {
  return { from: addDays(today, -(n - 1)), to: today }
}

export function describeRange(r: DateRange, today = todayISO()): string {
  const n = rangeDays(r).length
  if (r.to === today) return `Last ${n} ${n === 1 ? 'day' : 'days'}`
  return `${shortDate(r.from)} – ${shortDate(r.to)}`
}

/** Preset chips (7, 14, 30, 90 days) plus a custom from/to. */
export function DateRangePicker({ value, onChange, unit = 'days', label = 'Date range' }: { value: DateRange; onChange: (r: DateRange) => void; unit?: string; label?: string }) {
  const today = todayISO()
  const preset = value.to === today ? PRESETS.find((n) => value.from === addDays(today, -(n - 1))) : undefined
  const [custom, setCustom] = useState(!preset)
  const setFrom = (from: string) => from && onChange({ from: from > value.to ? value.to : from, to: value.to })
  const setTo = (to: string) => to && onChange({ from: value.from > to ? to : value.from, to: to > today ? today : to })
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {PRESETS.map((n) => (
          <button key={n} type="button" aria-pressed={!custom && preset === n} onClick={() => { setCustom(false); onChange(lastDays(n)) }}
            className={cn('rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer', !custom && preset === n ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted hover:text-foreground')}>
            {n} {unit}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => setCustom(true)}
          className={cn('rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer', custom ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted hover:text-foreground')}>
          Custom
        </button>
      </div>
      {custom && (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-[11px] text-muted">From<Input type="date" aria-label="From" max={value.to} value={value.from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="space-y-1 text-[11px] text-muted">To<Input type="date" aria-label="To" min={value.from} max={today} value={value.to} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
      )}
    </div>
  )
}
