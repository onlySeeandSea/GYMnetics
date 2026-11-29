import { describe, expect, it } from 'vitest'
import { bedtimeAxis, formatDuration, sleepMinutes, sleepNotes, summarize, type SleepEntry } from '../sleep'

const night = (date: string, bedtime: string, wakeTime: string, quality: number | null = null): SleepEntry => ({ date, bedtime, wakeTime, quality })

describe('sleepMinutes', () => {
  it('handles nights that cross midnight and ones that do not', () => {
    expect(sleepMinutes('23:30', '07:00')).toBe(450)
    expect(sleepMinutes('01:15', '08:45')).toBe(450)
    expect(sleepMinutes('13:00', '14:30')).toBe(90) // a nap or a night-shift sleep
  })
  it('rejects impossible input', () => {
    expect(() => sleepMinutes('23:00', '23:30')).toThrow(/between 1 and 16 hours/)
    expect(() => sleepMinutes('07:00', '06:59')).toThrow() // 23 h 59 min
    expect(() => sleepMinutes('25:00', '07:00')).toThrow(/HH:MM/)
  })
  it('formats durations', () => {
    expect(formatDuration(450)).toBe('7 h 30 min')
    expect(formatDuration(480)).toBe('8 h')
  })
})

describe('summarize', () => {
  it('averages duration and quality, and measures bedtime regularity across midnight', () => {
    const s = summarize([night('2026-11-27', '23:30', '07:00', 4), night('2026-11-28', '00:30', '07:30', 2), night('2026-11-29', '23:30', '06:30')])
    expect(s.nights).toBe(3)
    expect(s.avgMin).toBeCloseTo((450 + 420 + 420) / 3)
    expect(s.nightsMeetingTarget).toBe(3)
    expect(s.avgQuality).toBe(3)
    expect(s.avgBedtime).toBe('23:50')
    expect(s.bedtimeSpreadMin).toBeCloseTo(28.3, 0) // not ~11 hours
    expect(bedtimeAxis('00:30') - bedtimeAxis('23:30')).toBe(60)
  })
  it('skips broken records and needs 3 nights for notes', () => {
    expect(summarize([night('2026-11-29', 'xx', '07:00')]).nights).toBe(0)
    expect(sleepNotes(summarize([night('2026-11-29', '23:00', '07:00')]))).toEqual(['Log at least 3 nights to see your patterns.'])
  })
  it('flags short, irregular or poor sleep without diagnosing', () => {
    const notes = sleepNotes(summarize([night('a', '01:00', '06:00', 1), night('b', '22:00', '04:00', 2), night('c', '03:00', '08:00', 1)]))
    expect(notes.join(' ')).toMatch(/below the 7-hour guideline/)
    expect(notes.join(' ')).toMatch(/varies by more than an hour/)
    expect(notes.join(' ')).toMatch(/talk to a doctor/)
  })
})
