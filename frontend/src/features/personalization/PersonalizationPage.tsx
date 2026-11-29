import { useState } from 'react'
import { api } from '@/services/api'
import { Download, RotateCcw, Sparkles, Trash2, X } from 'lucide-react'
import { learnedFoods, preferenceSuggestions, type PersonalizationProfile } from '@/domain/personalization'
import { ALLERGEN_OPTIONS, RESTRICTION_OPTIONS } from '@/data/foods'
import { MODE_DEFAULTS, type TrainingMode } from '@/domain/workout'
import { useApp } from '@/store/useApp'
import { allFoods, foodById } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Notice, PageHeader, Select } from '@/components/ui'
import { cn } from '@/lib/utils'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function Chips({ options, value, onChange, label }: { options: { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.id)
        return <button key={o.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])} className={cn('rounded-md border px-2.5 py-1 text-xs cursor-pointer', on ? 'border-accent bg-accent-soft text-accent' : 'border-border text-muted hover:text-foreground')}>{o.label}</button>
      })}
    </div>
  )
}

export function PersonalizationPage() {
  const s = useApp()
  const p = s.personalization
  const set = (patch: Partial<PersonalizationProfile>) => s.setPersonalization(patch)
  const foods = allFoods(s)
  const foodOpts = foods.map((f) => ({ id: f.id, label: f.localName ?? f.name }))
  const learned = learnedFoods(s.events, p)
  const suggestions = preferenceSuggestions(s.events, p)
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const exportData = () => {
    const { profile, foodLogs, customFoods, recipes, workouts, supplements, supplementLogs, waterLogs, weights, measurements, personalization, events } = s
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), profile, personalization, events, foodLogs, customFoods, recipes, workouts, supplements, supplementLogs, waterLogs, weights, measurements }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `gymnetics-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
  }

  return (
    <div>
      <PageHeader title="Personalization" subtitle="Your control center. See what GYMnetics knows, why it suggests things, and change or erase any of it." />

      <Card className="mb-6">
        <CardBody className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-accent" />Adaptive personalization</div>
            <p className="mt-1 max-w-2xl text-xs text-muted">When on, GYMnetics records interactions (foods logged, workouts, water, feedback) on this device to learn patterns. When off, nothing new is collected and suggestions become generic. Allergies and restrictions always apply. Learning never changes your calorie or nutrient targets.</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" role="switch" aria-label="Adaptive personalization" checked={p.enabled} onChange={(e) => set({ enabled: e.target.checked })} className="size-5 accent-[var(--accent)]" />
            {p.enabled ? 'On' : 'Off'}
          </label>
        </CardBody>
      </Card>

      {suggestions.length > 0 && (
        <Card className="mb-6 border-accent/40">
          <CardHeader title="Suggested preference updates" subtitle="Detected from repeated behavior. Nothing changes unless you confirm." />
          <CardBody className="space-y-2">
            {suggestions.map((sg) => (
              <div key={sg.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5 text-sm">
                <span>{sg.kind === 'save_favorite' ? <><b>{foodById(s, sg.payload.foodId!)?.name}</b>: </> : null}{sg.message} <Badge tone="accent">{sg.confidence} confidence</Badge></span>
                <span className="flex gap-1">
                  <Button size="sm" onClick={() => {
                    if (sg.kind === 'save_favorite') set({ favoriteFoods: [...p.favoriteFoods, sg.payload.foodId!], confirmedFoods: [...p.confirmedFoods, sg.payload.foodId!] })
                    else set({ mealTimes: { ...p.mealTimes, [sg.payload.meal!]: sg.payload.time! } })
                  }}>Yes, save</Button>
                  <Button size="sm" variant="ghost" onClick={() => set({ dismissedSuggestions: [...p.dismissedSuggestions, sg.id] })}>No thanks</Button>
                </span>
              </div>
            ))}
          </CardBody>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Food preferences" subtitle="Explicit choices always outrank anything learned." action={<Badge tone="accent">Explicit</Badge>} />
          <CardBody className="space-y-4">
            <Field label="Allergies (hard filter — never suggested)" htmlFor="allergies"><Chips label="Allergies" options={ALLERGEN_OPTIONS.map((a) => ({ id: a, label: a.replace('_', ' ') }))} value={p.allergies} onChange={(v) => set({ allergies: v })} /></Field>
            <Field label="Dietary restrictions (hard filter)" htmlFor="restr"><Chips label="Restrictions" options={RESTRICTION_OPTIONS} value={p.restrictions} onChange={(v) => set({ restrictions: v })} /></Field>
            <Field label="Favorite foods" htmlFor="fav"><Chips label="Favorite foods" options={foodOpts} value={p.favoriteFoods} onChange={(v) => set({ favoriteFoods: v, dislikedFoods: p.dislikedFoods.filter((x) => !v.includes(x)) })} /></Field>
            <Field label="Disliked foods" htmlFor="dis"><Chips label="Disliked foods" options={foodOpts} value={p.dislikedFoods} onChange={(v) => set({ dislikedFoods: v, favoriteFoods: p.favoriteFoods.filter((x) => !v.includes(x)) })} /></Field>
            <Field label="Ingredients I have available" htmlFor="avail"><Chips label="Available ingredients" options={foodOpts} value={p.availableIngredients} onChange={(v) => set({ availableIngredients: v })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Food budget" htmlFor="budget"><Select id="budget" value={p.budget} onChange={(e) => set({ budget: e.target.value as PersonalizationProfile['budget'] })}><option value="low">Budget-conscious</option><option value="medium">Moderate</option><option value="high">Flexible</option></Select></Field>
              <Field label="Preferred cuisines" htmlFor="cuisine"><Input id="cuisine" value={p.cuisines.join(', ')} onChange={(e) => set({ cuisines: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></Field>
            </div>
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Training & schedule" />
            <CardBody className="space-y-4">
              <Field label="Preferred training styles" htmlFor="styles"><Chips label="Training styles" options={(Object.keys(MODE_DEFAULTS) as TrainingMode[]).map((m) => ({ id: m, label: MODE_DEFAULTS[m].label }))} value={p.trainingStyles} onChange={(v) => set({ trainingStyles: v as TrainingMode[] })} /></Field>
              <Field label="Workout days" htmlFor="days"><Chips label="Workout days" options={DAYS.map((d, i) => ({ id: String(i), label: d }))} value={p.workoutDays.map(String)} onChange={(v) => set({ workoutDays: v.map(Number).sort() })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Workout time" htmlFor="wt"><Input id="wt" type="time" value={p.workoutTime} onChange={(e) => set({ workoutTime: e.target.value })} /></Field>
                {(['breakfast', 'lunch', 'dinner'] as const).map((m) => <Field key={m} label={`${m[0].toUpperCase()}${m.slice(1)}`} htmlFor={`mt-${m}`}><Input id={`mt-${m}`} type="time" value={p.mealTimes[m]} onChange={(e) => set({ mealTimes: { ...p.mealTimes, [m]: e.target.value } })} /></Field>)}
              </div>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Reminders" subtitle="Preferences are saved now; device notifications arrive with the Android app." />
            <CardBody className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                {(['meals', 'water', 'supplements', 'workouts'] as const).map((k) => (
                  <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={p.reminders[k]} onChange={(e) => set({ reminders: { ...p.reminders, [k]: e.target.checked } })} className="accent-[var(--accent)]" />{k[0].toUpperCase() + k.slice(1)}</label>
                ))}
              </div>
              <Field label="Frequency" htmlFor="freq"><Select id="freq" value={p.reminders.frequency} onChange={(e) => set({ reminders: { ...p.reminders, frequency: e.target.value as 'low' } })}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></Select></Field>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="What GYMnetics has learned" subtitle={`${s.events.length} interaction(s) recorded on this device`} />
            <CardBody className="space-y-2">
              {learned.length === 0 ? <EmptyState title="Nothing learned yet" body="Log foods and workouts; patterns appear after a few repetitions." /> : learned.slice(0, 8).map((l) => (
                <div key={l.foodId} className="flex items-center justify-between text-sm">
                  <span>{foodById(s, l.foodId)?.name ?? l.foodId} <span className="text-xs text-muted">· logged {l.count}×</span></span>
                  <span className="flex gap-1"><Badge tone={l.status === 'explicit' || l.status === 'confirmed' ? 'accent' : l.status === 'inferred' ? 'info' : 'neutral'}>{l.status}</Badge><Badge>{l.confidence}</Badge></span>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-muted">Low confidence: still observing. Medium: used lightly in suggestions. High: GYMnetics asks before saving it. Allergies are never inferred.</p>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title="Your data" subtitle={s.auth ? `Stored on this device and in your account (${s.auth.email}).` : 'Stored only in this browser. Create an account under Account & sync to back it up.'} />
        <CardBody className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportData}><Download />Export my data (JSON)</Button>
          {confirmReset ? (
            <span className="flex items-center gap-1"><Button variant="danger" onClick={() => { s.resetLearned(); setConfirmReset(false) }}>Confirm reset learned data</Button><Button size="icon" variant="ghost" aria-label="Cancel" onClick={() => setConfirmReset(false)}><X /></Button></span>
          ) : <Button variant="outline" onClick={() => setConfirmReset(true)}><RotateCcw />Reset learned preferences</Button>}
          {confirmDelete ? (
            <span className="flex items-center gap-1"><Button variant="danger" onClick={async () => {
              setDeleteError(null)
              if (s.auth) {
                try { await api.deleteAccount(s.auth.token) } catch (e) { setDeleteError(e instanceof Error ? e.message : 'Could not delete your account.'); return }
              }
              s.resetAll(); s.setAuth(null); localStorage.removeItem('gymnetics:v1')
            }}>{s.auth ? 'Permanently delete my account and data' : 'Permanently delete everything'}</Button><Button size="icon" variant="ghost" aria-label="Cancel" onClick={() => setConfirmDelete(false)}><X /></Button></span>
          ) : <Button variant="danger" onClick={() => setConfirmDelete(true)}><Trash2 />Delete all my data</Button>}
        </CardBody>
        {deleteError && <CardBody className="pt-0"><Notice tone="danger">{deleteError}</Notice></CardBody>}
        <CardBody className="pt-0"><Notice tone="info">Resetting learned data clears recorded interactions, confirmed suggestions and feedback. Your explicit preferences (allergies, favorites, schedule) stay until you edit them.</Notice></CardBody>
      </Card>
    </div>
  )
}
