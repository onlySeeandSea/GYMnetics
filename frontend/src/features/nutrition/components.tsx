import { useMemo, useState } from 'react'
import { Search, Star } from 'lucide-react'
import { formatNutrient, MACRO_KEYS, MICRO_KEYS, NUTRIENT_META, scaleNutrients, type Food, type NutrientKey, type NutrientValues } from '@/domain/nutrients'
import { useApp, type Meal } from '@/store/useApp'
import { allFoods } from '@/store/selectors'
import { Badge, Button, Field, Input, Select } from '@/components/ui'
import { cn } from '@/lib/utils'

export const MEALS: { id: Meal; label: string }[] = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snack', label: 'Snacks' },
]

export function SourceBadge({ food }: { food: Food }) {
  if (food.custom) return <Badge tone="info" title="Entered by you">User-entered</Badge>
  if (food.source.origin === 'database') return <Badge tone="accent" title={food.source.label}>Verified DB</Badge>
  return <Badge tone="warning" title={food.source.label}>Illustrative</Badge>
}

export function FoodSearchList({ onPick, selectedId }: { onPick: (f: Food) => void; selectedId?: string }) {
  const customFoods = useApp((s) => s.customFoods)
  const favorites = useApp((s) => s.personalization.favoriteFoods)
  const setP = useApp((s) => s.setPersonalization)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<'all' | 'favorites' | Food['category']>('all')
  const foods = useMemo(() => allFoods({ customFoods }), [customFoods])
  const list = foods.filter((f) => {
    const t = q.trim().toLowerCase()
    const matchQ = !t || f.name.toLowerCase().includes(t) || (f.localName ?? '').toLowerCase().includes(t)
    const matchC = cat === 'all' || (cat === 'favorites' ? favorites.includes(f.id) : f.category === cat)
    return matchQ && matchC
  })
  const toggleFav = (id: string) => setP({ favoriteFoods: favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id] })

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Search foods" placeholder="Search foods (e.g. bangus, itlog, rice)" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Filter by category" value={cat} onChange={(e) => setCat(e.target.value as typeof cat)} className="w-36">
          <option value="all">All</option>
          <option value="favorites">Favorites</option>
          {['protein', 'grain', 'vegetable', 'fruit', 'legume', 'dairy', 'dish', 'fat'].map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
        </Select>
      </div>
      <ul className="max-h-80 divide-y divide-border overflow-auto rounded-lg border border-border">
        {list.length === 0 && <li className="px-3 py-6 text-center text-xs text-muted">No foods match. Try another search or create a custom food.</li>}
        {list.map((f) => (
          <li key={f.id} className={cn('flex items-center gap-2 px-3 py-2.5', selectedId === f.id && 'bg-accent-soft')}>
            <button type="button" aria-label={favorites.includes(f.id) ? `Remove ${f.name} from favorites` : `Add ${f.name} to favorites`} onClick={() => toggleFav(f.id)} className="cursor-pointer text-muted hover:text-warning">
              <Star className={cn('size-4', favorites.includes(f.id) && 'fill-warning text-warning')} />
            </button>
            <button type="button" onClick={() => onPick(f)} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left cursor-pointer">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{f.name}</span>
                <span className="block truncate text-xs text-muted">{f.localName ? `${f.localName} · ` : ''}{f.per100g.kcal ?? '—'} kcal · {f.per100g.protein ?? '—'} g protein / 100 g</span>
              </span>
              <SourceBadge food={f} />
            </button>
          </li>
        ))}
      </ul>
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

/** Full add-food flow: pick → portion → meal → preview → log. */
export function AddFoodPanel({ date, onLogged }: { date: string; onLogged?: () => void }) {
  const logFood = useApp((s) => s.logFood)
  const [food, setFood] = useState<Food | null>(null)
  const [grams, setGrams] = useState(100)
  const [servingLabel, setServingLabel] = useState('')
  const [meal, setMeal] = useState<Meal>(defaultMeal())
  const [done, setDone] = useState<string | null>(null)

  const pick = (f: Food) => { setFood(f); setGrams(f.servings[0].grams); setServingLabel(f.servings[0].label); setDone(null) }
  const preview = food && grams > 0 ? scaleNutrients(food.per100g, grams) : null
  const log = () => {
    if (!food || !(grams > 0) || grams > 3000) return
    logFood({ meal, foodId: food.id, foodName: food.name, servingLabel: servingLabel === 'custom' ? `${grams} g` : servingLabel, grams, nutrients: scaleNutrients(food.per100g, grams), sourceLabel: food.custom ? 'User-entered' : food.source.label, date })
    setDone(`${food.name} added to ${meal}.`)
    setFood(null)
    onLogged?.()
  }

  return (
    <div className="space-y-4">
      <FoodSearchList onPick={pick} selectedId={food?.id} />
      {done && <p role="status" className="text-xs text-accent">{done}</p>}
      {food && preview && (
        <div className="space-y-4 rounded-lg border border-border bg-surface-2/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium">{food.name}</div>
            <SourceBadge food={food} />
          </div>
          <PortionPicker food={food} grams={grams} setGrams={setGrams} servingLabel={servingLabel} setServingLabel={setServingLabel} />
          <Field label="Meal" htmlFor="meal">
            <div id="meal" className="flex flex-wrap gap-2">
              {MEALS.map((m) => (
                <button key={m.id} type="button" aria-pressed={meal === m.id} onClick={() => setMeal(m.id)} className={cn('rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer', meal === m.id ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted')}>{m.label}</button>
              ))}
            </div>
          </Field>
          <NutrientBreakdown values={preview} />
          <details className="text-xs">
            <summary className="cursor-pointer text-muted">Micronutrients for this portion</summary>
            <div className="mt-2"><NutrientBreakdown values={preview} keys={[...MICRO_KEYS]} /></div>
          </details>
          <p className="text-[11px] text-muted">Source: {food.custom ? 'User-entered' : food.source.label}</p>
          <Button onClick={log} disabled={!(grams > 0) || grams > 3000} className="w-full sm:w-auto">Log {Math.round(grams)} g to {MEALS.find((m) => m.id === meal)?.label}</Button>
        </div>
      )}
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
