import { useMemo, useState } from 'react'
import { Barcode, Database, Loader2, Search, Star } from 'lucide-react'
import {
  formatNutrient, MACRO_KEYS, MICRO_KEYS, NUTRIENT_META, scaleNutrients, TAG_ALLERGENS_NOT_PROVIDED, TAG_INCOMPLETE, TAG_MAY_CONTAIN,
  type Food, type NutrientKey, type NutrientValues,
} from '@/domain/nutrients'
import { normalizeGtin } from '@/domain/barcode'
import { describeStatus, lookupBarcode, searchFoodDatabases, type SourceStatus } from '@/services/foodCatalog'
import { useApp, type Meal } from '@/store/useApp'
import { allFoods } from '@/store/selectors'
import { Badge, Button, Field, Input, Notice, Select } from '@/components/ui'
import { cn } from '@/lib/utils'

export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
]

export function SourceBadge({ food }: { food: Food }) {
  if (food.custom) return <Badge tone="info" title="Entered by you">User-entered</Badge>
  const p = food.source.provider
  if (p === 'usda_fdc') return <Badge tone="accent" title={food.source.label}>USDA</Badge>
  if (p === 'fnri') return <Badge tone="accent" title={food.source.label}>FNRI</Badge>
  if (p === 'open_food_facts') return <Badge tone="info" title={`${food.source.label}. Crowd-sourced: check the package label.`}>Open Food Facts</Badge>
  return <Badge tone="warning" title={food.source.label}>Illustrative</Badge>
}

/** Caveats that travel with a food record. Shown before logging. */
export function FoodWarnings({ food }: { food: Food }) {
  const notes: string[] = []
  if (food.source.provider === 'open_food_facts') notes.push('Open Food Facts is crowd-sourced. Check values against the package label.')
  if (food.tags.includes(TAG_ALLERGENS_NOT_PROVIDED)) notes.push('This record has no allergen information. Check the label or ingredients if you have allergies.')
  if (food.tags.includes(TAG_MAY_CONTAIN)) notes.push('The label lists possible traces, included in the allergens above.')
  if (food.tags.includes(TAG_INCOMPLETE)) notes.push('This record has no calorie value. Totals will show it as unknown.')
  if (notes.length === 0) return null
  return <Notice tone="warning"><ul className="list-disc space-y-0.5 pl-4">{notes.map((n) => <li key={n}>{n}</li>)}</ul></Notice>
}

function FoodRow({ f, selected, favorite, onPick, onToggleFav }: { f: Food; selected: boolean; favorite: boolean; onPick: (f: Food) => void; onToggleFav?: (id: string) => void }) {
  return (
    <li className={cn('flex items-center gap-2 px-3 py-2.5', selected && 'bg-accent-soft')}>
      {onToggleFav && (
        <button type="button" aria-label={favorite ? `Remove ${f.name} from favorites` : `Add ${f.name} to favorites`} onClick={() => onToggleFav(f.id)} className="cursor-pointer text-muted hover:text-warning">
          <Star className={cn('size-4', favorite && 'fill-warning text-warning')} />
        </button>
      )}
      <button type="button" onClick={() => onPick(f)} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer">
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{f.name}</span>
          <span className="block truncate text-xs text-muted">{f.localName ? `${f.localName} · ` : ''}{f.per100g.kcal != null ? Math.round(f.per100g.kcal) : '—'} kcal · {f.per100g.protein != null ? formatNutrient(f.per100g.protein, 'g') : '—'} g protein / 100 g</span>
        </span>
        <SourceBadge food={f} />
      </button>
    </li>
  )
}

export function FoodSearchList({ onPick, selectedId, initialQuery = '' }: { onPick: (f: Food) => void; selectedId?: string; initialQuery?: string }) {
  const customFoods = useApp((s) => s.customFoods)
  const favorites = useApp((s) => s.personalization.favoriteFoods)
  const setP = useApp((s) => s.setPersonalization)
  const [q, setQ] = useState(initialQuery)
  const [cat, setCat] = useState<'all' | 'favorites' | Food['category']>('all')
  const [online, setOnline] = useState<{ query: string; foods: Food[]; sources: SourceStatus[] } | null>(null)
  const [searching, setSearching] = useState(false)
  const [onlineError, setOnlineError] = useState<string | null>(null)
  const foods = useMemo(() => allFoods({ customFoods }), [customFoods])
  const list = foods.filter((f) => {
    const t = q.trim().toLowerCase()
    const matchQ = !t || f.name.toLowerCase().includes(t) || (f.localName ?? '').toLowerCase().includes(t)
    const matchC = cat === 'all' || (cat === 'favorites' ? favorites.includes(f.id) : f.category === cat)
    return matchQ && matchC
  })
  const localIds = new Set(foods.map((f) => f.id))
  const toggleFav = (id: string) => setP({ favoriteFoods: favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id] })
  const term = q.trim()

  const searchOnline = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (term.length < 2) return
    setSearching(true)
    setOnlineError(null)
    try {
      const r = await searchFoodDatabases(term)
      setOnline({ query: term, ...r })
    } catch (err) {
      setOnline(null)
      setOnlineError(err instanceof Error ? err.message : 'Search failed.')
    } finally {
      setSearching(false)
    }
  }
  const onlineFoods = online && online.query === term ? online.foods.filter((f) => !localIds.has(f.id)) : []
  const notes = online && online.query === term ? online.sources.map(describeStatus).filter(Boolean) : []

  return (
    <div className="space-y-3">
      <form className="flex gap-2" onSubmit={searchOnline}>
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Search foods" placeholder="Search foods (e.g. bangus, itlog, rice)" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} className="w-36">
          <option value="all">All</option>
          <option value="favorites">Favorites</option>
          {['protein', 'grain', 'vegetable', 'fruit', 'legume', 'dairy', 'dish', 'fat'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
        </Select>
      </form>
      <ul className="max-h-80 divide-y divide-border overflow-auto rounded-lg border border-border">
        {list.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted">No foods match in your list. Search the food databases below, or create a custom food.</li>}
        {list.map((f) => <FoodRow key={f.id} f={f} selected={selectedId === f.id} favorite={favorites.includes(f.id)} onPick={onPick} onToggleFav={toggleFav} />)}
      </ul>
      <div className="space-y-2">
        <Button type="button" size="sm" variant="outline" className="h-auto min-h-9 w-full justify-start whitespace-normal py-2 text-left" onClick={() => searchOnline()} disabled={term.length < 2 || searching}>
          {searching ? <Loader2 className="shrink-0 animate-spin" /> : <Database className="shrink-0" />}
          <span className="min-w-0 break-words">{term.length < 2 ? 'Type 2+ letters to search food databases' : `Search USDA & Open Food Facts for “${term}”`}</span>
        </Button>
        {onlineError && <p className="text-xs text-danger" role="alert">{onlineError}</p>}
        {notes.map((n) => <p key={n} className="text-[11px] text-muted">{n}</p>)}
        {online && online.query === term && (
          <ul aria-label="Database results" className="max-h-80 divide-y divide-border overflow-auto rounded-lg border border-border">
            {onlineFoods.length === 0 && <li className="px-3 py-4 text-center text-xs text-muted">No new matches in the food databases.</li>}
            {onlineFoods.map((f) => <FoodRow key={f.id} f={f} selected={selectedId === f.id} favorite={false} onPick={onPick} />)}
          </ul>
        )}
      </div>
    </div>
  )
}

/** Look up a packaged food by its barcode. Typing the digits always works; reading from a photo needs browser support. */
export function BarcodeLookup({ onFound }: { onFound: (f: Food) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'error' | 'info'; text: string } | null>(null)
  const canDetect = typeof window !== 'undefined' && 'BarcodeDetector' in window

  const find = async (raw: string) => {
    const gtin = normalizeGtin(raw)
    if (!gtin) return setMsg({ tone: 'error', text: 'That isn’t a valid barcode. Enter the 8, 12, 13 or 14 digits under the bars.' })
    setBusy(true)
    setMsg(null)
    try {
      const r = await lookupBarcode(gtin)
      if (r.stale) setMsg({ tone: 'info', text: 'Showing a saved copy. The barcode database could not be checked just now.' })
      onFound(r.food)
    } catch (err) {
      setMsg({ tone: 'error', text: err instanceof Error ? err.message : 'Lookup failed.' })
    } finally {
      setBusy(false)
    }
  }
  const fromPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      type Detector = { detect: (src: ImageBitmap) => Promise<{ rawValue: string }[]> }
      const Ctor = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => Detector }).BarcodeDetector
      const found = await new Ctor({ formats: ['ean_13', 'ean_8', 'upc_a'] }).detect(await createImageBitmap(file))
      if (!found.length) return setMsg({ tone: 'error', text: 'No barcode found in that photo. Try a closer, sharper shot, or type the digits.' })
      setCode(found[0].rawValue)
      await find(found[0].rawValue)
    } catch {
      setMsg({ tone: 'error', text: 'Couldn’t read the photo. Type the digits instead.' })
    }
  }

  return (
    <div className="space-y-2">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(code) }}>
        <div className="relative min-w-0 flex-1">
          <Barcode className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Barcode" inputMode="numeric" placeholder="Barcode digits, e.g. 4800016644108" value={code} onChange={(e) => setCode(e.target.value)} className="pl-9" />
        </div>
        <Button type="submit" disabled={busy || code.trim().length < 8}>{busy ? <Loader2 className="animate-spin" /> : <Search />}Look up</Button>
      </form>
      {canDetect && (
        <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-accent">
          <input type="file" accept="image/*" className="sr-only" onChange={fromPhoto} aria-label="Read barcode from photo" />
          Read barcode from a photo
        </label>
      )}
      {msg && <p className={cn('text-xs', msg.tone === 'error' ? 'text-danger' : 'text-muted')} role={msg.tone === 'error' ? 'alert' : 'status'}>{msg.text}</p>}
      <p className="text-[11px] text-muted">Packaged foods come from Open Food Facts, a crowd-sourced database. Check the values against the label.</p>
    </div>
  )
}

export function PortionPicker({ food, grams, setGrams, servingLabel, setServingLabel }: { food: Food; grams: number; setGrams: (g: number) => void; servingLabel: string; setServingLabel: (s: string) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Serving" htmlFor="serving">
        <Select id="serving" value={servingLabel} onChange={(e) => {
          const s = food.servings.find((x) => x.label === e.target.value)
          setServingLabel(e.target.value)
          if (s) setGrams(s.grams)
        }}>
          {food.servings.map((s) => <option key={s.label} value={s.label}>{s.label}</option>)}
          <option value="custom">Custom weight (g)</option>
        </Select>
      </Field>
      <Field label="Weight (g)" htmlFor="grams" error={!(grams > 0) ? 'Enter a weight above 0 g.' : grams > 3000 ? 'That is more than 3 kg. Check the amount.' : undefined}>
        <Input id="grams" type="number" inputMode="decimal" min={1} value={Number.isNaN(grams) ? '' : grams} onChange={(e) => { setGrams(e.target.value === '' ? NaN : Number(e.target.value)); setServingLabel('custom') }} />
      </Field>
    </div>
  )
}

export function NutrientBreakdown({ values, keys = [...MACRO_KEYS], compact = false }: { values: NutrientValues; keys?: NutrientKey[]; compact?: boolean }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-1.5 text-sm', compact ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4')}>
      {keys.map((k) => {
        const v = values[k]
        const meta = NUTRIENT_META[k]
        return (
          <div key={k} className="flex items-baseline justify-between gap-2 border-b border-border/60 py-1">
            <dt className="text-xs text-muted">{meta.label}</dt>
            <dd className="tabular text-sm font-medium">{v == null ? <span className="text-xs font-normal text-muted" title="Not in this food record — unknown, not zero">no data</span> : <>{formatNutrient(v, meta.unit)} <span className="text-[10px] text-muted">{meta.unit}</span></>}</dd>
          </div>
        )
      })}
    </dl>
  )
}

/** Portion → meal → preview → log, for one chosen food. Database foods are kept in My foods when logged. */
export function LogFoodForm({ food, date, onLogged }: { food: Food; date: string; onLogged?: (msg: string) => void }) {
  const logFood = useApp((s) => s.logFood)
  const rememberFood = useApp((s) => s.rememberFood)
  const customFoods = useApp((s) => s.customFoods)
  const [grams, setGrams] = useState(food.servings[0].grams)
  const [servingLabel, setServingLabel] = useState(food.servings[0].label)
  const [meal, setMeal] = useState<Meal>(defaultMeal())
  const preview = grams > 0 ? scaleNutrients(food.per100g, grams) : null
  const label = food.custom ? 'User-entered' : food.source.label

  const log = () => {
    if (!(grams > 0) || grams > 3000) return
    if (food.source.origin === 'database' && !allFoods({ customFoods }).some((f) => f.id === food.id)) rememberFood(food)
    logFood({ meal, foodId: food.id, foodName: food.name, servingLabel: servingLabel === 'custom' ? `${grams} g` : servingLabel, grams, nutrients: scaleNutrients(food.per100g, grams), sourceLabel: label, date })
    onLogged?.(`${food.name} added to ${meal}.`)
  }

  return (
    <div className="space-y-4 rounded-lg border border-border bg-surface-2/50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-medium">{food.name}</div>
        <SourceBadge food={food} />
      </div>
      {food.allergens.length > 0 && <p className="text-xs"><span className="text-muted">Allergens: </span>{food.allergens.join(', ')}</p>}
      <FoodWarnings food={food} />
      <PortionPicker food={food} grams={grams} setGrams={setGrams} servingLabel={servingLabel} setServingLabel={setServingLabel} />
      <Field label="Meal" htmlFor="meal">
        <div id="meal" className="flex flex-wrap gap-2">
          {MEALS.map((m) => (
            <button key={m.id} type="button" aria-pressed={meal === m.id} onClick={() => setMeal(m.id)} className={cn('rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer', meal === m.id ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted')}>{m.label}</button>
          ))}
        </div>
      </Field>
      {preview && <NutrientBreakdown values={preview} />}
      {preview && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted">Micronutrients for this portion</summary>
          <div className="mt-2"><NutrientBreakdown values={preview} keys={[...MICRO_KEYS]} /></div>
        </details>
      )}
      <p className="text-[11px] text-muted">Source: {label}</p>
      <Button onClick={log} disabled={!(grams > 0) || grams > 3000} className="w-full sm:w-auto">Log {Number.isFinite(grams) ? Math.round(grams) : 0} g to {MEALS.find((m) => m.id === meal)?.label}</Button>
    </div>
  )
}

/** Full add-food flow: search or barcode → pick → LogFoodForm. */
export function AddFoodPanel({ date, onLogged }: { date: string; onLogged?: () => void }) {
  const [mode, setMode] = useState<'search' | 'barcode'>('search')
  const [food, setFood] = useState<Food | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const pick = (f: Food) => { setFood(f); setDone(null) }

  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="group" aria-label="How to find the food">
        {(['search', 'barcode'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={cn('rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer', mode === m ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted')}>{m === 'search' ? 'Search' : 'Barcode'}</button>
        ))}
      </div>
      {mode === 'search' ? <FoodSearchList onPick={pick} selectedId={food?.id} /> : <BarcodeLookup onFound={pick} />}
      {done && <p role="status" className="text-xs text-accent">{done}</p>}
      {food && <LogFoodForm key={food.id} food={food} date={date} onLogged={(m) => { setDone(m); setFood(null); onLogged?.() }} />}
    </div>
  )
}

export function defaultMeal(d = new Date()): Meal {
  const h = d.getHours()
  if (h < 10) return 'breakfast'
  if (h < 15) return 'lunch'
  if (h < 17) return 'snack'
  return 'dinner'
}
