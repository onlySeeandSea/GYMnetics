import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { recipePerServing, type Food, type NutrientKey } from '@/domain/nutrients'
import { useApp, type Meal } from '@/store/useApp'
import { allFoods, foodById } from '@/store/selectors'
import { Button, Card, CardBody, CardHeader, Field, Input, Notice, Select } from '@/components/ui'
import { uid } from '@/lib/utils'
import { MEALS, NutrientBreakdown } from './components'
import { FillFromLabel, type LabelFill } from './FillFromLabel'

const CUSTOM_FIELDS: { key: NutrientKey; label: string; required?: boolean }[] = [
  { key: 'kcal', label: 'Calories (kcal)', required: true },
  { key: 'protein', label: 'Protein (g)', required: true },
  { key: 'carbs', label: 'Carbs (g)', required: true },
  { key: 'fat', label: 'Fat (g)', required: true },
  { key: 'fiber', label: 'Fiber (g)' },
  { key: 'sugar', label: 'Sugar (g)' },
  { key: 'sodium', label: 'Sodium (mg)' },
]

export function CustomFoodForm() {
  const add = useApp((s) => s.addCustomFood)
  const [name, setName] = useState('')
  const [serving, setServing] = useState(100)
  const [vals, setVals] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filledBy, setFilledBy] = useState<string | null>(null)

  const fill = (f: LabelFill) => {
    if (f.name) setName(f.name)
    if (f.servingG) setServing(f.servingG)
    setVals(Object.fromEntries(Object.entries(f.values).map(([k, v]) => [k, String(v)])))
    setFilledBy(f.source)
    setError(null)
    setMsg(null)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Give the food a name.')
    if (!(serving > 0)) return setError('Serving weight must be above 0 g.')
    for (const f of CUSTOM_FIELDS) {
      const v = vals[f.key]
      if (f.required && (v === undefined || v === '')) return setError(`${f.label} is required.`)
      if (v !== undefined && v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0)) return setError(`${f.label} must be a non-negative number.`)
    }
    // Values are entered per serving; store per 100 g. Blank optional fields stay unknown (null).
    const per100g: Record<string, number | null> = {}
    for (const f of CUSTOM_FIELDS) per100g[f.key] = vals[f.key] ? (Number(vals[f.key]) * 100) / serving : null
    const food: Food = {
      id: `custom-${uid()}`, name: name.trim(), category: 'dish', per100g, servings: [{ label: `1 serving (${serving} g)`, grams: serving }],
      source: { origin: 'user', label: filledBy === 'label' ? 'User-entered (label read by AI, checked by you)' : 'User-entered', verifiedAt: null },
      allergens: [], tags: [], costTier: 'medium', custom: true,
    }
    add(food)
    setMsg(`${food.name} saved to your foods.`)
    setError(null)
    setName('')
    setVals({})
    setFilledBy(null)
  }

  return (
    <Card>
      <CardHeader title="Create custom food" subtitle="Enter values from the label, per serving. Blank optional fields are stored as unknown." />
      <CardBody className="space-y-4">
        <FillFromLabel onFill={fill} />
        <form onSubmit={submit} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Food name" htmlFor="cf-name"><Input id="cf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tita's chicken tinola" /></Field>
            <Field label="Serving weight (g)" htmlFor="cf-serv"><Input id="cf-serv" type="number" value={serving} onChange={(e) => setServing(Number(e.target.value))} /></Field>
            {CUSTOM_FIELDS.map((f) => (
              <Field key={f.key} label={f.label + (f.required ? '' : ' — optional')} htmlFor={`cf-${f.key}`}>
                <Input id={`cf-${f.key}`} type="number" step="any" value={vals[f.key] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} />
              </Field>
            ))}
          </div>
          {error && <p className="text-xs text-danger" role="alert">{error}</p>}
          {msg && <p className="text-xs text-accent" role="status">{msg}</p>}
          <Button type="submit"><Plus />Save food</Button>
        </form>
      </CardBody>
    </Card>
  )
}

export function RecipeBuilder({ date }: { date: string }) {
  const s = useApp()
  const foods = allFoods(s)
  const [name, setName] = useState('')
  const [servings, setServings] = useState(2)
  const [ings, setIngs] = useState<{ foodId: string; grams: number }[]>([{ foodId: 'chicken-breast', grams: 300 }, { foodId: 'malunggay', grams: 30 }])
  const [meal, setMeal] = useState<Meal>('lunch')
  const [msg, setMsg] = useState<string | null>(null)

  const valid = ings.length > 0 && ings.every((i) => i.grams > 0 && foodById(s, i.foodId)) && servings > 0
  const per = valid ? recipePerServing(ings.map((i) => ({ per100g: foodById(s, i.foodId)!.per100g, grams: i.grams })), servings) : null
  const totalGrams = ings.reduce((a, i) => a + (i.grams || 0), 0)

  const save = () => {
    if (!valid || !name.trim()) return setMsg('Name the recipe and give every ingredient a weight.')
    s.saveRecipe({ id: uid(), name: name.trim(), servings, ingredients: ings })
    setMsg(`Recipe "${name.trim()}" saved.`)
  }
  const logServing = (r: { name: string; servings: number; ingredients: { foodId: string; grams: number }[] }) => {
    const n = recipePerServing(r.ingredients.map((i) => ({ per100g: foodById(s, i.foodId)!.per100g, grams: i.grams })), r.servings)
    const grams = r.ingredients.reduce((a, i) => a + i.grams, 0) / r.servings
    s.logFood({ meal, foodId: `recipe:${r.name}`, foodName: `${r.name} (recipe)`, servingLabel: `1 of ${r.servings} servings (${Math.round(grams)} g)`, grams, nutrients: n, sourceLabel: 'Calculated from ingredients', date })
    setMsg(`Logged 1 serving of ${r.name}.`)
  }

  return (
    <Card>
      <CardHeader title="Recipe builder" subtitle="Ingredients are summed and divided per serving. Unknown nutrients stay unknown." />
      <CardBody className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
          <Field label="Recipe name" htmlFor="r-name"><Input id="r-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Chicken tinola with malunggay" /></Field>
          <Field label="Servings" htmlFor="r-serv"><Input id="r-serv" type="number" min={1} value={servings} onChange={(e) => setServings(Number(e.target.value))} /></Field>
        </div>
        <div className="space-y-2">
          {ings.map((ing, idx) => (
            <div key={idx} className="flex gap-2">
              <Select aria-label="Ingredient" value={ing.foodId} onChange={(e) => setIngs((xs) => xs.map((x, i) => (i === idx ? { ...x, foodId: e.target.value } : x)))}>
                {foods.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
              <Input aria-label="Grams" type="number" className="w-24" value={ing.grams} onChange={(e) => setIngs((xs) => xs.map((x, i) => (i === idx ? { ...x, grams: Number(e.target.value) } : x)))} />
              <Button size="icon" variant="ghost" aria-label="Remove ingredient" onClick={() => setIngs((xs) => xs.filter((_, i) => i !== idx))}><Trash2 /></Button>
            </div>
          ))}
          <Button size="sm" variant="outline" onClick={() => setIngs((xs) => [...xs, { foodId: foods[0].id, grams: 100 }])}><Plus />Ingredient</Button>
        </div>
        {per && <div><div className="mb-2 text-xs text-muted">Per serving (~{Math.round(totalGrams / servings)} g)</div><NutrientBreakdown values={per} compact /></div>}
        <div className="flex flex-wrap gap-2"><Button onClick={save}>Save recipe</Button></div>
        {msg && <p className="text-xs text-accent" role="status">{msg}</p>}
        {s.recipes.length > 0 && (
          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold uppercase tracking-wider text-muted">Saved recipes</span>
              <Select aria-label="Meal for recipe" value={meal} onChange={(e) => setMeal(e.target.value as Meal)} className="h-8 w-32 text-xs">{MEALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</Select></div>
            {s.recipes.map((r) => {
              const n = recipePerServing(r.ingredients.map((i) => ({ per100g: foodById(s, i.foodId)?.per100g ?? {}, grams: i.grams })), r.servings)
              return (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{r.name} <span className="text-xs text-muted tabular">· {Math.round(n.kcal ?? 0)} kcal / serving</span></span>
                  <span className="flex gap-1"><Button size="sm" variant="secondary" onClick={() => logServing(r)}>Log serving</Button><Button size="icon" variant="ghost" aria-label="Delete recipe" onClick={() => s.deleteRecipe(r.id)}><Trash2 /></Button></span>
                </div>
              )
            })}
          </div>
        )}
        <Notice tone="info">Recipes sync to your other devices when you are signed in. Sharing recipes with other people is planned.</Notice>
      </CardBody>
    </Card>
  )
}

