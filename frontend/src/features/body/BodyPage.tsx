import { useMemo, useState } from 'react'
import { RotateCcw, Save } from 'lucide-react'
import { bmi, calculateTargets, validateProfile } from '@/domain/body'
import { useApp } from '@/store/useApp'
import { Button, Card, CardBody, CardHeader, Notice, PageHeader } from '@/components/ui'
import { fieldErrors, GoalFields, PersonalFields, TrainingFields, useProfileDraft } from './ProfileForm'
import { TargetsSummary } from './TargetsSummary'

export function BodyPage() {
  const profile = useApp((s) => s.profile)!
  const setProfile = useApp((s) => s.setProfile)
  const logWeight = useApp((s) => s.logWeight)
  const { draft, set, setDraft } = useProfileDraft(profile)
  const [saved, setSaved] = useState(false)
  const units = useApp((s) => s.units)
  const errors = fieldErrors(draft, units)
  const valid = validateProfile(draft).length === 0
  const targets = useMemo(() => (valid ? calculateTargets(draft) : null), [draft, valid])
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile)

  const save = () => {
    if (!valid) return
    if (draft.weightKg !== profile.weightKg) logWeight(draft.weightKg)
    setProfile(draft)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  return (
    <div>
      <PageHeader title="Body analysis" subtitle="Your inputs drive every calorie and macro target. Targets update live as you edit." action={
        <div className="flex gap-2">
          <Button variant="outline" disabled={!dirty} onClick={() => setDraft(profile)}><RotateCcw />Reset</Button>
          <Button disabled={!dirty || !valid} onClick={save}><Save />{saved ? 'Saved' : 'Save & recalibrate'}</Button>
        </div>
      } />
      {saved && <Notice tone="accent" className="mb-4">Profile saved. All targets have been recalculated from your new values.</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-6">
          <Card><CardHeader title="Body profile" /><CardBody><PersonalFields draft={draft} set={set} errors={errors} /></CardBody></Card>
          <Card><CardHeader title="Training" /><CardBody><TrainingFields draft={draft} set={set} errors={errors} /></CardBody></Card>
          <Card><CardHeader title="Fitness goal" /><CardBody><GoalFields draft={draft} set={set} /></CardBody></Card>
        </div>
        <div className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          {targets ? <TargetsSummary targets={targets} profile={draft} /> : <Notice tone="danger">Fix the highlighted fields to see your targets.</Notice>}
          {valid && <p className="text-xs text-muted">BMI {bmi(draft.weightKg, draft.heightCm).toFixed(1)} · BMI does not distinguish muscle from fat and is shown for reference only.</p>}
        </div>
      </div>
    </div>
  )
}
