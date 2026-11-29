import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { MUSCLE_GROUPS, volumeStatus, WEEKLY_SETS_RANGE, weeklySets, type VolumeStatus } from '@/domain/training'
import { EXERCISE_BY_ID } from '@/data/exercises'
import { useApp } from '@/store/useApp'
import { Button, Card, CardBody, CardHeader } from '@/components/ui'
import { cn } from '@/lib/utils'

const STATUS: Record<VolumeStatus, { label: string; cls: string }> = {
  none: { label: 'not trained', cls: 'text-muted' },
  low: { label: 'below range', cls: 'text-warning' },
  in_range: { label: 'in range', cls: 'text-accent' },
  high: { label: 'high, watch recovery', cls: 'text-info' },
}
const SCALE = 26 // bar width covers 0–26 sets

/** Monday 00:00 of the week containing `d`, shifted by `offset` weeks. */
function weekStart(d: Date, offset: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7) + offset * 7)
  return x
}

export function WeeklyVolume() {
  const workouts = useApp((s) => s.workouts)
  const [offset, setOffset] = useState(0)
  const from = weekStart(new Date(), offset)
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7)
  const sets = useMemo(() => weeklySets(workouts, (id) => EXERCISE_BY_ID[id]?.muscles, from, to), [workouts, from.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const label = offset === 0 ? 'This week' : offset === -1 ? 'Last week' : `Week of ${from.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`

  return (
    <Card>
      <CardHeader
        title="Weekly sets per muscle"
        subtitle={`Hard sets (warm-ups excluded). For muscle growth, about ${WEEKLY_SETS_RANGE.low}–${WEEKLY_SETS_RANGE.high} per muscle per week works for most people. Secondary muscles count as half a set.`}
        action={
          <div className="flex items-center gap-1">
            <Button size="icon" variant="ghost" aria-label="Previous week" onClick={() => setOffset((o) => o - 1)}><ChevronLeft /></Button>
            <span className="min-w-20 text-center text-xs font-medium">{label}</span>
            <Button size="icon" variant="ghost" aria-label="Next week" disabled={offset === 0} onClick={() => setOffset((o) => o + 1)}><ChevronRight /></Button>
          </div>
        }
      />
      <CardBody>
        <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2" aria-label="Weekly sets per muscle">
          {MUSCLE_GROUPS.map((g) => {
            const n = sets[g]
            const st = volumeStatus(n)
            return (
              <li key={g} className="text-xs">
                <div className="mb-1 flex justify-between gap-2"><span className="font-medium">{g}</span><span className={cn('tabular', STATUS[st].cls)}>{n % 1 ? n.toFixed(1) : n} sets · {STATUS[st].label}</span></div>
                <div className="relative h-2 rounded-full bg-surface-2">
                  <div className="absolute inset-y-0 rounded-full bg-accent/15" style={{ left: `${(WEEKLY_SETS_RANGE.low / SCALE) * 100}%`, width: `${((WEEKLY_SETS_RANGE.high - WEEKLY_SETS_RANGE.low) / SCALE) * 100}%` }} />
                  <div className={cn('absolute inset-y-0 left-0 rounded-full', st === 'in_range' ? 'bg-accent' : st === 'high' ? 'bg-info' : 'bg-warning')} style={{ width: `${Math.min(n / SCALE, 1) * 100}%` }} />
                </div>
              </li>
            )
          })}
        </ul>
      </CardBody>
    </Card>
  )
}
