import { AlertTriangle } from 'lucide-react'
import { ASSUMPTIONS, GOAL_RULES, type BodyTargets } from '@/domain/body'
import type { BodyProfile } from '@/domain/types'
import { Badge, Card, CardBody, CardHeader, Notice, Stat } from '@/components/ui'
import { useUnits } from '@/components/UnitInputs'
import { formatWeight, showWeight } from '@/domain/units'

export function TargetsSummary({ targets, profile, showAssumptions = true }: { targets: BodyTargets; profile: BodyProfile; showAssumptions?: boolean }) {
  const { weight: wu } = useUnits()
  const deltaLabel = targets.calorieDelta === 0 ? 'Maintenance' : targets.calorieDelta > 0 ? `+${targets.calorieDelta} kcal surplus` : `${targets.calorieDelta} kcal deficit`
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="Your daily targets" subtitle={`${GOAL_RULES[profile.goal].label} · calculated from your inputs`} action={<Badge tone="info">Calculated estimate</Badge>} />
        <CardBody className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <Stat label="BMR" value={targets.bmr} unit="kcal" sub="Mifflin-St Jeor" />
          <Stat label="TDEE" value={targets.tdee} unit="kcal" sub="BMR × activity" />
          <Stat label="Calorie target" value={targets.calorieTarget} unit="kcal" sub={deltaLabel} />
          <Stat label="Fiber" value={targets.fiberG} unit="g" sub="14 g / 1000 kcal" />
          <Stat label="Protein" value={targets.proteinG} unit="g" sub={`${GOAL_RULES[profile.goal].proteinPerKg} g/kg · ${targets.proteinG * 4} kcal`} />
          <Stat label="Carbs" value={targets.carbsG} unit="g" sub={`${targets.carbsG * 4} kcal`} />
          <Stat label="Fat" value={targets.fatG} unit="g" sub={`${targets.fatG * 9} kcal`} />
          <Stat label="Weight gap" value={showWeight(profile.targetWeightKg - profile.weightKg, wu).toFixed(1)} unit={wu} sub={`${formatWeight(profile.weightKg, wu)} → ${formatWeight(profile.targetWeightKg, wu)}`} />
        </CardBody>
      </Card>
      {targets.warnings.map((w) => (
        <Notice key={w} tone="warning"><AlertTriangle className="mr-1 inline size-3.5" />{w}</Notice>
      ))}
      {showAssumptions && (
        <Card>
          <CardHeader title="Calculation assumptions" subtitle="How these numbers are produced. Recalibrate any time your profile changes." />
          <CardBody>
            <ul className="space-y-1.5 text-xs text-muted">
              {ASSUMPTIONS.map((a) => <li key={a} className="flex gap-2"><span className="text-accent">•</span>{a}</li>)}
            </ul>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
