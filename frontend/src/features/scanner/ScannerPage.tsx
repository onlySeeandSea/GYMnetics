import { useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, ImageUp, Loader2, RotateCcw, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react'
import { aggregate, scaleNutrients, type Food } from '@/domain/nutrients'
import { recognizeFoods, scannerStatus, type RecognitionResult, type RecognizedItem, type ScannerStatus } from '@/services/foodRecognition'
import { vendorInfo } from '@/services/aiVendor'
import { matchFoods } from '@/domain/foodMatch'
import { Link } from 'react-router-dom'
import { useApp, type Meal } from '@/store/useApp'
import { Badge, Button, Card, CardBody, CardHeader, Input, Notice, PageHeader } from '@/components/ui'
import { cn } from '@/lib/utils'
import { allFoods } from '@/store/selectors'
import { defaultMeal, FoodSearchList, MEALS, NutrientBreakdown, SourceBadge } from '../nutrition/components'

interface ScanItem {
  food: Food
  grams: number
  portion: 'small' | 'medium' | 'large' | 'custom'
}

const STEPS = ['Photo', 'Check photo', 'Foods & portions', 'Confirm']

function portionGrams(food: Food, p: ScanItem['portion']): number {
  const base = food.servings[0].grams
  return p === 'small' ? Math.round(base * 0.6) : p === 'large' ? Math.round(base * 1.5) : base
}

export function ScannerPage() {
  const logFood = useApp((s) => s.logFood)
  const auth = useApp((s) => s.auth)
  const scanConsentTo = useApp((s) => s.scanConsent)
  const setScanConsent = useApp((s) => s.setScanConsent)
  const [status, setStatus] = useState<ScannerStatus | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const [searchFor, setSearchFor] = useState('')
  const rememberFood = useApp((s) => s.rememberFood)
  const customFoods = useApp((s) => s.customFoods)
  const [step, setStep] = useState(0)
  const [image, setImage] = useState<string | null>(null)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [result, setResult] = useState<RecognitionResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<ScanItem[]>([])
  const [meal, setMeal] = useState<Meal>(defaultMeal())
  const [confirmed, setConfirmed] = useState(false)
  const [done, setDone] = useState(false)
  const [camOn, setCamOn] = useState(false)
  const [camError, setCamError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCam = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; setCamOn(false) }
  useEffect(() => stopCam, [])
  useEffect(() => { scannerStatus(auth?.token).then(setStatus, () => setStatus(null)) }, [auth])
  const connected = !!status?.modelConnected
  const canRecognize = connected && !!auth
  const vendor = vendorInfo(status?.provider)
  const scanConsent = !!status?.provider && scanConsentTo === status.provider
  const startCam = async () => {
    setCamError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      setCamOn(true)
      requestAnimationFrame(() => { if (videoRef.current) { videoRef.current.srcObject = stream; void videoRef.current.play() } })
    } catch {
      setCamError('Camera unavailable or permission denied. Upload a photo instead.')
    }
  }
  const snap = () => {
    const v = videoRef.current
    if (!v) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob((b) => { if (b) accept(b) }, 'image/jpeg', 0.85)
    stopCam()
  }
  const accept = (b: Blob) => {
    setBlob(b)
    setImage(URL.createObjectURL(b))
    setStep(1)
  }
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (!f.type.startsWith('image/')) return setCamError('Choose an image file.')
    if (f.size > 15 * 1024 * 1024) return setCamError('Image is larger than 15 MB.')
    accept(f)
  }
  const recognize = async () => {
    if (!blob) return
    if (!canRecognize) { setStep(2); return } // identify manually
    setLoading(true)
    setScanError(null)
    try {
      const r = await recognizeFoods(blob, { token: auth?.token, consent: true })
      setResult(r)
      setStatus((st) => (st ? { ...st, remainingToday: r.remainingToday } : st))
    } catch (e) {
      setScanError(e instanceof Error ? e.message : 'Photo analysis failed.')
    } finally {
      setLoading(false)
      setStep(2)
    }
  }
  const addItem = (food: Food, grams?: number | null) =>
    setItems((xs) => (xs.some((x) => x.food.id === food.id) ? xs : [...xs, grams && grams > 0 ? { food, grams, portion: 'custom' } : { food, grams: portionGrams(food, 'medium'), portion: 'medium' }]))
  const reset = () => { setStep(0); setImage(null); setBlob(null); setResult(null); setItems([]); setConfirmed(false); setDone(false); setScanError(null); setSearchFor('') }
  const allKnownFoods = allFoods({ customFoods })

  const totals = aggregate(items.map((i) => scaleNutrients(i.food.per100g, i.grams)))
  const totalValues = Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v.knownCount === 0 ? null : v.value]))

  const logAll = () => {
    const known = new Set(allFoods({ customFoods }).map((f) => f.id))
    for (const i of items) if (i.food.source.origin === 'database' && !known.has(i.food.id)) rememberFood(i.food)
    for (const i of items) logFood({ meal, foodId: i.food.id, foodName: i.food.name, servingLabel: `${i.grams} g (estimated portion)`, grams: i.grams, nutrients: scaleNutrients(i.food.per100g, i.grams), sourceLabel: i.food.source.label, viaScanner: true })
    setDone(true)
  }

  return (
    <div>
      <PageHeader title="Scan a meal" subtitle={connected ? `Photograph a meal, let ${vendor.model} suggest what's on the plate, check the portions, then log it.` : "Photograph a meal, pick each food on the plate, set the portions, then log it."} action={connected ? <Badge tone="accent">{vendor.model}</Badge> : undefined} />
      <Notice tone={connected ? "warning" : "info"} className="mb-6">
        <TriangleAlert className="mr-1 inline size-3.5" />
        {connected
          ? `${vendor.model} suggests what foods are in the photo and roughly how much. You match each one to a food record and check the portion. `
          : 'Use the photo as a reference while you pick each food. '}
        A photo can't reliably reveal exact ingredients, cooking oil or weight, so every portion here is an estimate you confirm. Nutrients always come from food records, never from the image.
      </Notice>

      <ol className="mb-6 grid grid-cols-4 gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className="space-y-1.5"><div className={cn('h-1 rounded-full', i <= step ? 'bg-accent' : 'bg-surface-2')} /><div className={cn('text-[11px] font-medium', i === step ? 'text-foreground' : 'text-muted')}>{s}</div></li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader title="Photo" subtitle={canRecognize ? `Sent to ${vendor.company} only when you press Analyse. Not stored by GYMnetics.` : 'Stays on this device.'} action={image && <Button size="sm" variant="ghost" onClick={reset}><RotateCcw />Retake</Button>} />
          <CardBody>
            {!image && !camOn && (
              <div className="grid gap-3 sm:grid-cols-2">
                <button type="button" onClick={startCam} className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted hover:border-accent hover:text-foreground cursor-pointer"><Camera className="size-6" />Use camera</button>
                <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted hover:border-accent hover:text-foreground">
                  <ImageUp className="size-6" />Upload photo
                  <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} aria-label="Upload food photo" />
                </label>
              </div>
            )}
            {camOn && (
              <div className="space-y-3">
                <video ref={videoRef} playsInline muted className="aspect-[4/3] w-full rounded-xl bg-black object-cover" />
                <div className="flex gap-2"><Button onClick={snap}><Camera />Capture</Button><Button variant="ghost" onClick={stopCam}>Cancel</Button></div>
              </div>
            )}
            {camError && <p className="mt-3 text-xs text-danger" role="alert">{camError}</p>}
            {image && <img src={image} alt="Meal to analyse" className="aspect-[4/3] w-full rounded-xl object-cover" />}
            {step === 1 && connected && !auth && (
              <p className="mt-4 text-xs text-muted">Photo recognition needs an account. <Link to="/account" className="font-medium text-accent">Sign in</Link>, or identify the foods yourself.</p>
            )}
            {step === 1 && canRecognize && !scanConsent && (
              <div className="mt-4 space-y-2 rounded-lg border border-border p-3 text-xs">
                <p>To recognise foods, this photo (resized, without location data) is sent to <strong>{vendor.company}</strong>, which makes the {vendor.model} AI model. GYMnetics doesn't keep it. The result is a guess you check before logging.</p>
                {vendor.caution && <p className="text-warning">{vendor.caution}</p>}
                <Button size="sm" onClick={() => { setScanConsent(status?.provider ?? null); void recognize() }}><ShieldCheck />Allow on this device and analyse</Button>
              </div>
            )}
            {step === 1 && (!canRecognize || scanConsent) && (
              <Button className="mt-4 w-full" onClick={recognize} disabled={loading}>{loading ? <Loader2 className="animate-spin" /> : <ShieldCheck />}{canRecognize ? 'Analyse photo' : 'Identify foods myself'}</Button>
            )}
            {canRecognize && status?.remainingToday != null && step <= 1 && <p className="mt-2 text-[11px] text-muted">{status.remainingToday} photo scan{status.remainingToday === 1 ? '' : 's'} left today.</p>}
            {scanError && <Notice tone="warning" className="mt-4">{scanError} You can still add the foods yourself.</Notice>}
            {result && (
              <div className="mt-4 rounded-lg border border-border p-3 text-xs">
                <div className="flex items-center justify-between"><span className="font-medium">What {vendor.model} sees</span><Badge tone="info">AI guess</Badge></div>
                <p className="mt-1 text-muted">{result.message}</p>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="space-y-6">
          {step >= 2 && !done && result && result.items.length > 0 && (
            <Card>
              <CardHeader title="Suggested foods" subtitle={`Pick the food record that matches each one. The portion is ${vendor.model}'s estimate; adjust it below.`} />
              <CardBody className="space-y-2">
                {result.items.map((it) => (
                  <RecognizedRow key={it.name} item={it} matches={matchFoods(it, allKnownFoods)} added={(id) => items.some((x) => x.food.id === id)}
                    onUse={(f) => addItem(f, it.estimatedGrams)} onSearch={() => setSearchFor(it.localName || it.name)} />
                ))}
              </CardBody>
            </Card>
          )}
          {step >= 2 && !done && (
            <Card>
              <CardHeader title="Identify foods" subtitle="Search and add each food you see. These are matched to food records for nutrient values." />
              <CardBody><FoodSearchList key={searchFor} initialQuery={searchFor} onPick={(f) => addItem(f)} /></CardBody>
            </Card>
          )}
          {items.length > 0 && !done && (
            <Card>
              <CardHeader title="Ingredients & estimated portions" action={<Badge tone="warning">Estimates</Badge>} />
              <CardBody className="space-y-3">
                {items.map((it, idx) => (
                  <div key={it.food.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{it.food.name}</span><span className="flex items-center gap-1"><SourceBadge food={it.food} /><Button size="icon" variant="ghost" aria-label={`Remove ${it.food.name}`} onClick={() => setItems((xs) => xs.filter((_, i) => i !== idx))}><Trash2 /></Button></span></div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {(['small', 'medium', 'large'] as const).map((p) => (
                        <button key={p} type="button" aria-pressed={it.portion === p} onClick={() => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, portion: p, grams: portionGrams(x.food, p) } : x)))} className={cn('rounded-md border px-2.5 py-1 text-xs capitalize cursor-pointer', it.portion === p ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted')}>{p} · {portionGrams(it.food, p)} g</button>
                      ))}
                      <Input aria-label="Grams" type="number" className="h-8 w-24" value={it.grams} onChange={(e) => setItems((xs) => xs.map((x, i) => (i === idx ? { ...x, portion: 'custom', grams: Number(e.target.value) } : x)))} />
                      <span className="text-xs text-muted tabular">{Math.round(((it.food.per100g.kcal ?? 0) * it.grams) / 100)} kcal</span>
                    </div>
                  </div>
                ))}
                <p className="text-[11px] text-muted">Cooking oil, sauces and hidden ingredients aren't visible in photos. Add them as separate items if used.</p>
                {step === 2 && <Button onClick={() => setStep(3)} disabled={items.some((i) => !(i.grams > 0))}>Review nutrition</Button>}
              </CardBody>
            </Card>
          )}
          {step === 3 && !done && items.length > 0 && (
            <Card>
              <CardHeader title="Confirm nutrition" subtitle="Estimated totals for this meal, from food records × your portions." />
              <CardBody className="space-y-4">
                <NutrientBreakdown values={totalValues} />
                <div className="flex flex-wrap gap-2">
                  {MEALS.map((m) => <button key={m.id} type="button" aria-pressed={meal === m.id} onClick={() => setMeal(m.id)} className={cn('rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer', meal === m.id ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted')}>{m.label}</button>)}
                </div>
                <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />I've reviewed the foods and portions. I understand these values are estimates.</label>
                <Button disabled={!confirmed} onClick={logAll}><CheckCircle2 />Confirm & log {items.length} item(s)</Button>
              </CardBody>
            </Card>
          )}
          {done && (
            <Card><CardBody className="space-y-3 text-center"><CheckCircle2 className="mx-auto size-8 text-accent" /><p className="text-sm font-medium">Meal logged to {meal}.</p><p className="text-xs text-muted">Entries are tagged "Scanned" in your diary so you can edit them later.</p><Button variant="outline" onClick={reset}>Scan another meal</Button></CardBody></Card>
          )}
        </div>
      </div>
    </div>
  )
}

function RecognizedRow({ item, matches, added, onUse, onSearch }: { item: RecognizedItem; matches: Food[]; added: (id: string) => boolean; onUse: (f: Food) => void; onSearch: () => void }) {
  return (
    <div className="rounded-lg border border-border p-3 text-sm" aria-label={`Suggested: ${item.name}`} role="group">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{item.name}{item.localName && <span className="text-muted"> · {item.localName}</span>}</span>
        <span className="text-xs text-muted tabular">{item.estimatedGrams ? `about ${item.estimatedGrams} g · ` : ''}{Math.round(item.confidence * 100)}% sure</span>
      </div>
      {item.note && <p className="mt-1 text-xs text-warning">{item.note}</p>}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {matches.map((f) => (
          <Button key={f.id} size="sm" variant={added(f.id) ? 'default' : 'outline'} disabled={added(f.id)} onClick={() => onUse(f)}>
            {added(f.id) ? <CheckCircle2 /> : null}{f.name}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={onSearch}>{matches.length ? 'Something else' : 'No match here. Search for it'}</Button>
      </div>
    </div>
  )
}
