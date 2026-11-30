import { useMemo, useState } from 'react'
import { Heart, Info, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { recommendFoods } from '@/domain/personalization'
import { useApp } from '@/store/useApp'
import { allFoods, dailyTotals, targetsOf } from '@/store/selectors'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState } from '@/components/ui'
import { todayISO } from '@/lib/utils'
import { AskAI } from '@/features/assistant/AskAI'
import { defaultMeal } from './components'

export function Recommendations({ limit = 4 }: { limit?: number }) {
  const s = useApp()
  const [why, setWhy] = useState<string | null>(null)
  const today = todayISO()
  const targets = targetsOf(s)
  const totals = dailyTotals(s, today)
  const remaining = targets
    ? { kcal: targets.calorieTarget - totals.kcal.value, protein: targets.proteinG - totals.protein.value, fiber: targets.fiberG - totals.fiber.value }
    : { kcal: 0, protein: 0, fiber: 0 }
  const recs = useMemo(
    () => recommendFoods({ foods: allFoods(s), remaining, profile: s.personalization, events: s.events, limit }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s.customFoods, s.personalization, s.events, remaining.kcal, remaining.protein, remaining.fiber, limit],
  )

  return (
    <Card>
      <CardHeader
        title="Suggested next"
        subtitle={`${Math.max(Math.round(remaining.kcal), 0)} kcal · ${Math.max(Math.round(remaining.protein), 0)} g protein left today`}
        action={<Badge tone={s.personalization.enabled ? 'accent' : 'neutral'}>{s.personalization.enabled ? 'Personalized' : 'Generic'}</Badge>}
      />
      <CardBody className="space-y-2">
        {recs.length === 0 && <EmptyState title="No suggestions" body="Your allergies, restrictions or feedback exclude every food in the current dataset." />}
        {recs.map((r) => (
          <div key={r.food.id} className="rounded-lg border border-border p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{r.food.name}</div>
                <div className="text-xs text-muted tabular">{r.servingLabel} · {Math.round(r.nutrients.kcal ?? 0)} kcal · {Math.round(r.nutrients.protein ?? 0)} g protein</div>
              </div>
              <button type="button" aria-label="Why this suggestion?" onClick={() => setWhy(why === r.food.id ? null : r.food.id)} className="cursor-pointer text-muted hover:text-foreground"><Info className="size-4" /></button>
            </div>
            {why === r.food.id && (
              <ul className="mt-2 space-y-1 rounded-md bg-surface-2 p-2 text-xs text-muted">
                {r.reasons.map((x) => <li key={x}>Recommended because: {x.charAt(0).toLowerCase() + x.slice(1)}.</li>)}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-1">
              <Button size="sm" variant="secondary" onClick={() => s.logFood({ meal: defaultMeal(), foodId: r.food.id, foodName: r.food.name, servingLabel: r.servingLabel, grams: r.grams, nutrients: r.nutrients, sourceLabel: r.food.source.label })}>Log it</Button>
              <Button size="sm" variant="ghost" aria-label="Helpful" disabled={!s.personalization.enabled} onClick={() => s.giveFeedback(r.food.id, 'more_like_this')}><ThumbsUp /></Button>
              <Button size="sm" variant="ghost" aria-label="Show fewer like this" disabled={!s.personalization.enabled} onClick={() => s.giveFeedback(r.food.id, 'fewer_like_this')}><ThumbsDown /></Button>
              <Button size="sm" variant="ghost" aria-label="Save as favorite" disabled={!s.personalization.enabled} onClick={() => s.giveFeedback(r.food.id, 'favorite')}><Heart /></Button>
              <Button size="sm" variant="ghost" aria-label="Not interested" disabled={!s.personalization.enabled} onClick={() => s.giveFeedback(r.food.id, 'not_interested')}><X /></Button>
            </div>
          </div>
        ))}
        <AskAI className="w-full" q={`I have about ${Math.max(Math.round(remaining.kcal), 0)} kcal and ${Math.max(Math.round(remaining.protein), 0)} g protein left today. Suggest a Filipino meal that fits.`} label="Ask AI for a meal that fits" />
        <p className="pt-1 text-[11px] text-muted">Suggestions use your remaining targets and saved preferences. Allergies and restrictions are always enforced. They never change your targets.</p>
      </CardBody>
    </Card>
  )
}
