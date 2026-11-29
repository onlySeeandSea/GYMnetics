// Sleep tracking. Reference: AASM / Sleep Research Society consensus, adults 18–60 should sleep 7 hours or more per
// night on a regular basis (Watson et al., Sleep 2015). GYMnetics reports patterns; it does not diagnose sleep problems.

export const SLEEP_TARGET_MIN = 7 * 60
export const SLEEP_REFERENCE = 'Adults: 7 hours or more per night (AASM / Sleep Research Society consensus).'

export interface SleepEntry {
  /** Date you woke up (YYYY-MM-DD). One entry per date. */
  date: string
  bedtime: string // HH:MM
  wakeTime: string // HH:MM
  /** 1 (poor) to 5 (great), or null when not rated. */
  quality: number | null
}

const toMin = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  return Number(m[1]) * 60 + Number(m[2])
}

/** Minutes asleep from bedtime to wake time, crossing midnight when needed. Throws on impossible input. */
export function sleepMinutes(bedtime: string, wakeTime: string): number {
  const b = toMin(bedtime), w = toMin(wakeTime)
  if (b == null || w == null) throw new Error('Enter times as HH:MM.')
  const d = (w - b + 1440) % 1440
  if (d < 60 || d > 16 * 60) throw new Error('Sleep must be between 1 and 16 hours. Check bedtime and wake time.')
  return d
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60), m = Math.round(min % 60)
  return m ? `${h} h ${m} min` : `${h} h`
}

/** Bedtime as minutes on a noon-to-noon axis, so 23:30 and 00:30 are an hour apart, not 23 hours. */
export function bedtimeAxis(bedtime: string): number {
  const b = toMin(bedtime) ?? 0
  return b < 12 * 60 ? b + 1440 : b
}

export interface SleepSummary {
  nights: number
  avgMin: number | null
  nightsMeetingTarget: number
  avgQuality: number | null
  /** Standard deviation of bedtime in minutes; lower = more regular. Null with fewer than 3 nights. */
  bedtimeSpreadMin: number | null
  avgBedtime: string | null
}

export function summarize(entries: SleepEntry[]): SleepSummary {
  const valid = entries.flatMap((e) => {
    try { return [{ ...e, min: sleepMinutes(e.bedtime, e.wakeTime) }] } catch { return [] }
  })
  const n = valid.length
  if (!n) return { nights: 0, avgMin: null, nightsMeetingTarget: 0, avgQuality: null, bedtimeSpreadMin: null, avgBedtime: null }
  const rated = valid.filter((e) => e.quality != null)
  const axis = valid.map((e) => bedtimeAxis(e.bedtime))
  const mean = axis.reduce((a, b) => a + b, 0) / n
  const spread = n >= 3 ? Math.sqrt(axis.reduce((a, b) => a + (b - mean) ** 2, 0) / n) : null
  const meanClock = Math.round(mean) % 1440
  return {
    nights: n,
    avgMin: valid.reduce((a, e) => a + e.min, 0) / n,
    nightsMeetingTarget: valid.filter((e) => e.min >= SLEEP_TARGET_MIN).length,
    avgQuality: rated.length ? rated.reduce((a, e) => a + (e.quality ?? 0), 0) / rated.length : null,
    bedtimeSpreadMin: spread,
    avgBedtime: `${String(Math.floor(meanClock / 60)).padStart(2, '0')}:${String(meanClock % 60).padStart(2, '0')}`,
  }
}

/** Plain-language notes for the summary. Observations only, no diagnosis. */
export function sleepNotes(s: SleepSummary): string[] {
  const notes: string[] = []
  if (s.nights < 3) return ['Log at least 3 nights to see your patterns.']
  if (s.avgMin != null && s.avgMin < SLEEP_TARGET_MIN) notes.push(`You're averaging ${formatDuration(Math.round(s.avgMin))}, below the 7-hour guideline. Recovery and appetite control both suffer from short sleep.`)
  if (s.bedtimeSpreadMin != null && s.bedtimeSpreadMin > 60) notes.push('Your bedtime varies by more than an hour. A steadier schedule usually makes sleep easier.')
  if (s.avgQuality != null && s.avgQuality <= 2) notes.push('You rate most nights as poor. If that continues or you feel very sleepy during the day, talk to a doctor.')
  if (!notes.length) notes.push('Your sleep looks steady. Keep it up.')
  return notes
}
