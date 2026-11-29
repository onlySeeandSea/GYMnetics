import { useEffect, useRef, useState } from 'react'
import { Minus, Pause, Play, Plus, RotateCcw, Timer, X } from 'lucide-react'
import { Button } from '@/components/ui'

/** Rest timer driven by wall-clock time so it stays accurate when the tab is throttled. */
export function useRestTimer() {
  const [endAt, setEndAt] = useState<number | null>(null)
  const [pausedLeft, setPausedLeft] = useState<number | null>(null)
  const [total, setTotal] = useState(0)
  const [, force] = useState(0)
  const raf = useRef<number | null>(null)

  useEffect(() => {
    if (endAt == null) return
    const tick = () => { force((x) => x + 1); raf.current = window.setTimeout(tick, 250) }
    tick()
    return () => { if (raf.current) clearTimeout(raf.current) }
  }, [endAt])

  const left = pausedLeft ?? (endAt ? Math.max(Math.ceil((endAt - Date.now()) / 1000), 0) : 0)
  const running = endAt != null && pausedLeft == null && left > 0
  const finished = endAt != null && left === 0 && pausedLeft == null

  useEffect(() => {
    if (finished && 'vibrate' in navigator) navigator.vibrate?.([200, 100, 200])
  }, [finished])

  return {
    left, total, running, finished, active: endAt != null || pausedLeft != null,
    start: (sec: number) => { setTotal(sec); setPausedLeft(null); setEndAt(Date.now() + sec * 1000) },
    pause: () => { if (running) { setPausedLeft(left); setEndAt(null) } },
    resume: () => { if (pausedLeft != null) { setEndAt(Date.now() + pausedLeft * 1000); setPausedLeft(null) } },
    add: (sec: number) => {
      setTotal((t) => Math.max(t + sec, 0))
      if (pausedLeft != null) setPausedLeft(Math.max(pausedLeft + sec, 0))
      else if (endAt) setEndAt(Math.max(endAt + sec * 1000, Date.now()))
    },
    stop: () => { setEndAt(null); setPausedLeft(null) },
  }
}

export type RestTimerApi = ReturnType<typeof useRestTimer>

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function RestTimerBar({ t, defaultSec }: { t: RestTimerApi; defaultSec: number }) {
  const pct = t.total ? (t.left / t.total) * 100 : 0
  return (
    <div className="fixed inset-x-3 bottom-20 z-30 rounded-xl border border-border bg-surface/95 p-3 shadow-2xl backdrop-blur lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-96" role="timer" aria-live="polite">
      <div className="flex items-center gap-3">
        <Timer className={t.finished ? 'size-5 text-accent' : 'size-5 text-muted'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-muted">{t.finished ? 'Rest complete — next set' : 'Rest'}</span>
            <span className="font-display text-2xl font-bold tabular">{fmt(t.left)}</span>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} /></div>
        </div>
      </div>
      <div className="mt-2 flex justify-between gap-1">
        <Button size="sm" variant="ghost" aria-label="Subtract 15 seconds" onClick={() => t.add(-15)}><Minus />15s</Button>
        <Button size="sm" variant="ghost" aria-label="Add 15 seconds" onClick={() => t.add(15)}><Plus />15s</Button>
        {t.running ? <Button size="sm" variant="secondary" aria-label="Pause timer" onClick={t.pause}><Pause /></Button> : !t.finished && <Button size="sm" variant="secondary" aria-label="Resume timer" onClick={t.resume}><Play /></Button>}
        <Button size="sm" variant="ghost" aria-label="Restart timer" onClick={() => t.start(defaultSec)}><RotateCcw /></Button>
        <Button size="sm" variant="ghost" aria-label="Dismiss timer" onClick={t.stop}><X /></Button>
      </div>
    </div>
  )
}
