import { useState } from 'react'
import { ACTIVITY_FACTORS, GOAL_RULES, validateProfile } from '@/domain/body'
import type { BodyProfile, FitnessGoal } from '@/domain/types'
import { Field, Input, Select } from '@/components/ui'
import { HeightInput, UnitToggles, useUnits, WeightInput } from '@/components/UnitInputs'
import { formatHeight, formatWeight, type Units } from '@/domain/units'
import { cn } from '@/lib/utils'

export const DEFAULT_PROFILE: BodyProfile = {
  name: '',
  age: 25,
  sex: 'male',
  heightCm: 170,
  weightKg: 70,
  targetWeightKg: 68,
  activityLevel: 'moderate',
  trainingDaysPerWeek: 4,
  experience: 'intermediate',
  goal: 'recomposition',
  bodyFatPct: null,
}

/** Field-level validation messages keyed by field. Mirrors domain/validateProfile. */
export function fieldErrors(p: BodyProfile, units?: Units): Partial<Record<keyof BodyProfile, string>> {
  // Limits are checked in kg/cm; the message uses the units the user typed in.
  const all = validateProfile(p).map((e) => (!units ? e
    : e.replace('between 120 and 230 cm', `between ${formatHeight(120, units.length)} and ${formatHeight(230, units.length)}`)
      .replace('between 30 and 300 kg', `between ${formatWeight(30, units.weight, 0)} and ${formatWeight(300, units.weight, 0)}`)))
  const map: Partial<Record<keyof BodyProfile, string>> = {}
  for (const e of all) {
    if (e.startsWith('Age')) map.age = e
    else if (e.startsWith('Height')) map.heightCm = e
    else if (e.startsWith('Weight')) map.weightKg = e
    else if (e.startsWith('Target')) map.targetWeightKg = e
    else if (e.startsWith('Training')) map.trainingDaysPerWeek = e
    else if (e.startsWith('Body-fat')) map.bodyFatPct = e
  }
  return map
}

const num = (v: string) => (v === '' ? NaN : Number(v))

export function useProfileDraft(initial: BodyProfile | null) {
  const [draft, setDraft] = useState<BodyProfile>(initial ?? DEFAULT_PROFILE)
  const set = <K extends keyof BodyProfile>(k: K, v: BodyProfile[K]) => setDraft((d) => ({ ...d, [k]: v }))
  return { draft, set, setDraft }
}

export function PersonalFields({ draft, set, errors }: { draft: BodyProfile; set: <K extends keyof BodyProfile>(k: K, v: BodyProfile[K]) => void; errors: ReturnType<typeof fieldErrors> }) {
  const units = useUnits()
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <p className="mb-1.5 text-xs font-medium text-muted">Units</p>
        <UnitToggles />
      </div>
      <Field label="Name (optional)" htmlFor="name">
        <Input id="name" value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="Your name" />
      </Field>
      <Field label="Sex (for the BMR equation)" htmlFor="sex" hint="Mifflin-St Jeor uses different constants by sex.">
        <Select id="sex" value={draft.sex} onChange={(e) => set('sex', e.target.value as BodyProfile['sex'])}>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </Select>
      </Field>
      <Field label="Age (years)" htmlFor="age" error={errors.age}>
        <Input id="age" type="number" inputMode="numeric" value={Number.isNaN(draft.age) ? '' : draft.age} aria-invalid={!!errors.age} onChange={(e) => set('age', num(e.target.value))} />
      </Field>
      <Field label={units.length === 'cm' ? 'Height (cm)' : 'Height (ft, in)'} htmlFor="height" error={errors.heightCm}>
        <HeightInput id="height" cm={draft.heightCm} invalid={!!errors.heightCm} onCm={(v) => set('heightCm', v)} />
      </Field>
      <Field label={`Current weight (${units.weight})`} htmlFor="weight" error={errors.weightKg}>
        <WeightInput id="weight" kg={draft.weightKg} aria-invalid={!!errors.weightKg} onKg={(v) => set('weightKg', v)} />
      </Field>
      <Field label={`Target weight (${units.weight})`} htmlFor="target" error={errors.targetWeightKg}>
        <WeightInput id="target" kg={draft.targetWeightKg} aria-invalid={!!errors.targetWeightKg} onKg={(v) => set('targetWeightKg', v)} />
      </Field>
      <Field label="Body-fat % (optional)" htmlFor="bf" error={errors.bodyFatPct} hint="Recorded for tracking. Not used in the Mifflin-St Jeor equation.">
        <Input id="bf" type="number" inputMode="decimal" value={draft.bodyFatPct ?? ''} aria-invalid={!!errors.bodyFatPct} onChange={(e) => set('bodyFatPct', e.target.value === '' ? null : Number(e.target.value))} />
      </Field>
    </div>
  )
}

export function TrainingFields({ draft, set, errors }: { draft: BodyProfile; set: <K extends keyof BodyProfile>(k: K, v: BodyProfile[K]) => void; errors: ReturnType<typeof fieldErrors> }) {
  return (
    <div className="space-y-4">
      <Field label="Activity level" htmlFor="activity">
        <div id="activity" className="grid gap-2 sm:grid-cols-2">
          {Object.entries(ACTIVITY_FACTORS).map(([k, a]) => (
            <button key={k} type="button" onClick={() => set('activityLevel', k as BodyProfile['activityLevel'])} aria-pressed={draft.activityLevel === k}
              className={cn('rounded-lg border px-3 py-2.5 text-left text-sm cursor-pointer', draft.activityLevel === k ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2')}>
              <div className="flex justify-between font-medium"><span>{a.label}</span><span className="tabular text-muted">×{a.factor}</span></div>
              <div className="text-xs text-muted">{a.description}</div>
            </button>
          ))}
        </div>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Training days per week" htmlFor="days" error={errors.trainingDaysPerWeek}>
          <Input id="days" type="number" min={0} max={7} value={Number.isNaN(draft.trainingDaysPerWeek) ? '' : draft.trainingDaysPerWeek} aria-invalid={!!errors.trainingDaysPerWeek} onChange={(e) => set('trainingDaysPerWeek', num(e.target.value))} />
        </Field>
        <Field label="Fitness experience" htmlFor="exp">
          <Select id="exp" value={draft.experience} onChange={(e) => set('experience', e.target.value as BodyProfile['experience'])}>
            <option value="beginner">Beginner (&lt; 1 year)</option>
            <option value="intermediate">Intermediate (1–3 years)</option>
            <option value="advanced">Advanced (3+ years)</option>
          </Select>
        </Field>
      </div>
    </div>
  )
}

export function GoalFields({ draft, set }: { draft: BodyProfile; set: <K extends keyof BodyProfile>(k: K, v: BodyProfile[K]) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {(Object.entries(GOAL_RULES) as [FitnessGoal, (typeof GOAL_RULES)[FitnessGoal]][]).map(([k, g]) => (
        <button key={k} type="button" aria-pressed={draft.goal === k} onClick={() => set('goal', k)}
          className={cn('rounded-lg border px-3 py-3 text-left cursor-pointer', draft.goal === k ? 'border-accent bg-accent-soft' : 'border-border hover:bg-surface-2')}>
          <div className="text-sm font-semibold">{g.label}</div>
          <div className="mt-1 text-xs text-muted tabular">
            {g.calorieAdjustment === 0 ? 'Maintenance calories' : `${g.calorieAdjustment > 0 ? '+' : ''}${Math.round(g.calorieAdjustment * 100)}% vs TDEE`} · {g.proteinPerKg} g/kg protein
          </div>
        </button>
      ))}
    </div>
  )
}
