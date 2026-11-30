import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Barcode, Loader2, ScanText, ShieldCheck } from 'lucide-react'
import type { Food } from '@/domain/nutrients'
import { useApp } from '@/store/useApp'
import { vendorInfo } from '@/services/aiVendor'
import { readLabel, type LabelReading } from '@/services/foodRecognition'
import { Badge, Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { BarcodeLookup } from './components'

export interface LabelFill {
  name?: string
  servingG?: number
  /** Per serving; only values that are known. */
  values: Partial<Record<'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'sodium', number>>
  source: string
}

export function fillFromReading(r: LabelReading): LabelFill {
  const p = r.perServing
  const values: LabelFill['values'] = {}
  for (const [k, from] of [['kcal', 'kcal'], ['protein', 'protein'], ['carbs', 'carbs'], ['fat', 'fat'], ['fiber', 'fiber'], ['sugar', 'sugar'], ['sodium', 'sodium_mg']] as const) {
    if (p[from] != null) values[k] = p[from]!
  }
  return { name: r.productName || undefined, servingG: r.servingSizeG ?? undefined, values, source: 'label' }
}

/** Per-serving values from a database food (per 100 g × serving grams). Unknown stays unknown. */
export function fillFromFood(f: Food): LabelFill {
  const g = f.servings[0]?.grams ?? 100
  const values: LabelFill['values'] = {}
  for (const k of ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as const) {
    const v = f.per100g[k]
    if (v != null) values[k] = Math.round(((v * g) / 100) * 10) / 10
  }
  return { name: f.name, servingG: g, values, source: f.source.label }
}

/** "Scan label (AI)" and "Barcode" shortcuts that pre-fill the custom food form. */
export function FillFromLabel({ onFill }: { onFill: (f: LabelFill) => void }) {
  const auth = useApp((s) => s.auth)
  const features = useApp((s) => s.serverFeatures)
  const consentTo = useApp((s) => s.scanConsent)
  const setConsent = useApp((s) => s.setScanConsent)
  const [mode, setMode] = useState<'none' | 'label' | 'barcode'>('none')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState<Blob | null>(null)
  const vendor = vendorInfo(features.aiProvider)
  const ai = features.foodPhotos
  const consented = !!features.aiProvider && consentTo === features.aiProvider

  const send = async (file: Blob) => {
    setBusy(true)
    setMsg(null)
    try {
      const r = await readLabel(file, { token: auth?.token, consent: true })
      if (!r.isLabel) return setMsg({ tone: 'error', text: r.message })
      onFill(fillFromReading(r))
      setMsg({ tone: 'ok', text: r.message })
      setMode('none')
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Couldn’t read the label. Type the values instead.' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }
  useEffect(() => { if (pending && consented) void send(pending) }, [pending, consented]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3 rounded-xl border border-dashed border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted">Fill in faster:</span>
        {ai && (
          <Button size="sm" variant={mode === 'label' ? 'default' : 'outline'} onClick={() => setMode(mode === 'label' ? 'none' : 'label')}>
            <ScanText />Scan label<Badge tone="accent" className={cn('ml-0.5 px-1 py-0 text-[9px]', mode === 'label' && 'bg-black/20 text-inherit')}>AI</Badge>
          </Button>
        )}
        <Button size="sm" variant={mode === 'barcode' ? 'default' : 'outline'} onClick={() => setMode(mode === 'barcode' ? 'none' : 'barcode')}><Barcode />Barcode</Button>
      </div>

      {mode === 'label' && (
        !auth ? <p className="text-xs text-muted">Label reading needs an account. <Link to="/account" className="font-medium text-accent">Sign in</Link>, or type the values below.</p> : (
          <div className="space-y-2 text-xs">
            <p className="text-muted">Take a sharp, straight-on photo of the Nutrition Facts panel. {vendor.model} copies the printed numbers; anything it can’t read is left blank.</p>
            {pending && !consented && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <p>The photo (resized, no location data) is sent to <strong>{vendor.company}</strong> to read the label. GYMnetics doesn’t keep it.</p>
                {vendor.caution && <p className="text-warning">{vendor.caution}</p>}
                <Button size="sm" onClick={() => setConsent(features.aiProvider)}><ShieldCheck />Allow on this device and read</Button>
              </div>
            )}
            <label className={cn('inline-flex cursor-pointer items-center gap-2 rounded-lg bg-accent px-3 py-2 font-semibold text-accent-fg', busy && 'pointer-events-none opacity-60')}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <ScanText className="size-4" />}{busy ? 'Reading…' : 'Choose or take a photo'}
              <input type="file" accept="image/*" className="sr-only" aria-label="Nutrition label photo" disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPending(f) }} />
            </label>
          </div>
        )
      )}
      {mode === 'barcode' && <BarcodeLookup onFound={(f) => { onFill(fillFromFood(f)); setMsg({ tone: 'ok', text: `Filled from ${f.source.label}. Check the values against the label.` }); setMode('none') }} />}
      {msg && <p className={cn('text-xs', msg.tone === 'ok' ? 'text-accent' : 'text-danger')} role={msg.tone === 'ok' ? 'status' : 'alert'}>{msg.text}</p>}
    </div>
  )
}
