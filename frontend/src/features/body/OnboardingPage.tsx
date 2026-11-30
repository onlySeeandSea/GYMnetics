import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { calculateTargets, validateProfile } from '@/domain/body'
import { useApp } from '@/store/useApp'
import { Button, Card, CardBody } from '@/components/ui'
import { Logo } from '@/components/Logo'
import { fieldErrors, GoalFields, PersonalFields, TrainingFields, useProfileDraft } from './ProfileForm'
import { TargetsSummary } from './TargetsSummary'
import { cn } from '@/lib/utils'
import { BackupButtons } from '@/features/backup/BackupButtons'

const STEPS = ['About you', 'Training', 'Goal', 'Your targets']

export function OnboardingPage() {
  const existing = useApp((s) => s.profile)
  const setProfile = useApp((s) => s.setProfile)
  const nav = useNavigate()
  const { draft, set } = useProfileDraft(existing)
  const [step, setStep] = useState(0)
  const [touched, setTouched] = useState(false)
  const units = useApp((s) => s.units)
  const errors = touched ? fieldErrors(draft, units) : {}

  const stepValid = () => {
    const e = fieldErrors(draft, units)
    if (step === 0) return !e.age && !e.heightCm && !e.weightKg && !e.targetWeightKg && !e.bodyFatPct
    if (step === 1) return !e.trainingDaysPerWeek
    return true
  }
  const next = () => {
    setTouched(true)
    if (stepValid()) { setStep((s) => s + 1); setTouched(false) }
  }
  const finish = () => {
    if (validateProfile(draft).length) return
    setProfile(draft)
    nav('/')
  }

  return (
    <div className="min-h-full bg-background">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
        <div className="mb-8 flex items-center justify-between">
          <Logo />
          <span className="font-display text-xs font-bold uppercase tracking-[0.25em] text-accent">Discipline is the key</span>
        </div>
        <h1 className="font-display text-4xl font-bold uppercase leading-none tracking-wide sm:text-5xl">
          Genetics set the starting point.<br /><span className="text-accent">Discipline builds the results.</span>
        </h1>
        <p className="mt-3 text-sm text-muted">Tell us about your body and goal. GYMnetics calculates your BMR, TDEE and macro targets from these values. Your data stays on this device unless you create an account.</p>
        <p className="mt-2 text-sm">Already have an account? <Link to="/signin" className="font-medium text-accent">Sign in</Link></p>
        <p className="mt-1 text-sm"><BackupButtons restoreOnly onRestored={() => { if (useApp.getState().profile) nav('/') }} /></p>

        <ol className="mt-8 grid grid-cols-4 gap-2" aria-label="Onboarding steps">
          {STEPS.map((s, i) => (
            <li key={s} className="space-y-1.5">
              <div className={cn('h-1 rounded-full', i <= step ? 'bg-accent' : 'bg-surface-2')} />
              <div className={cn('text-[11px] font-medium', i === step ? 'text-foreground' : 'text-muted')}>{s}</div>
            </li>
          ))}
        </ol>

        <Card className="mt-6">
          <CardBody>
            {step === 0 && <PersonalFields draft={draft} set={set} errors={errors} />}
            {step === 1 && <TrainingFields draft={draft} set={set} errors={errors} />}
            {step === 2 && <GoalFields draft={draft} set={set} />}
            {step === 3 && <TargetsSummary targets={calculateTargets(draft)} profile={draft} />}
          </CardBody>
        </Card>

        <div className="mt-6 flex justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={step === 0}><ArrowLeft />Back</Button>
          {step < 3 ? <Button onClick={next}>Continue<ArrowRight /></Button> : <Button onClick={finish}><Check />Start GYMnetics</Button>}
        </div>
      </div>
    </div>
  )
}
