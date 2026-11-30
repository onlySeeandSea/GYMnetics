/**
 * Body progress analytics. Separates day-to-day fluctuation from the longer-term trend.
 */

export interface WeightPoint {
  date: string // YYYY-MM-DD
  kg: number
}

/** Exponentially weighted moving average (α = 0.1 is a common "trend weight" choice). */
export function trendLine(points: WeightPoint[], alpha = 0.1): { date: string; kg: number; trend: number }[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  let trend: number | null = null
  return sorted.map((p) => {
    trend = trend == null ? p.kg : trend + alpha * (p.kg - trend)
    return { date: p.date, kg: p.kg, trend: Math.round(trend * 100) / 100 }
  })
}

/** Least-squares slope in kg per week over the given points. Null with fewer than 2 points. */
export function weeklyRate(points: WeightPoint[]): number | null {
  if (points.length < 2) return null
  const xs = points.map((p) => new Date(p.date + 'T00:00:00Z').getTime() / 86_400_000)
  const ys = points.map((p) => p.kg)
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my)
    den += (xs[i] - mx) ** 2
  }
  if (den === 0) return null
  return (num / den) * 7
}

export function describeChange(points: WeightPoint[], unit: 'kg' | 'lb' = 'kg'): string {
  if (points.length < 7) return `Log at least 7 weigh-ins to see a reliable trend. Single readings vary by ${unit === 'lb' ? '1–4 lb' : '0.5–2 kg'} from water and food.`
  const rate = weeklyRate(points)
  if (rate == null) return 'Not enough variation to estimate a trend.'
  const abs = (Math.abs(rate) / (unit === 'lb' ? 0.45359237 : 1)).toFixed(2)
  if (Math.abs(rate) < 0.1) return `Trend is stable (${abs} ${unit}/week).`
  return `Trend is ${rate > 0 ? 'rising' : 'falling'} about ${abs} ${unit}/week.`
}
