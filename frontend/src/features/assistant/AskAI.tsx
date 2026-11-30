import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Sparkles } from 'lucide-react'
import { useApp } from '@/store/useApp'
import { api, ApiError } from '@/services/api'
import { runSync } from '@/services/syncRunner'
import { Badge, Button, Card, CardBody, CardHeader, buttonVariants } from '@/components/ui'
import { cn, todayISO } from '@/lib/utils'

/** Opens the Assistant with a question filled in (not sent), so asking stays the user's choice. Hidden without AI. */
export function AskAI({ q, label, className }: { q: string; label: string; className?: string }) {
  const on = useApp((s) => s.serverFeatures.assistant)
  if (!on) return null
  return (
    <Link to={`/assistant?q=${encodeURIComponent(q)}`} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'border-accent/40 text-accent', className)}>
      <Sparkles />{label}
    </Link>
  )
}

const TIP_QUESTION = 'Give me one specific, practical tip for today based on my logged data. Two or three sentences.'
const tipKey = (user: string) => `gymnetics:ai-tip:${user}:${todayISO()}`

/** Dashboard card: one AI tip a day on request (cached for the day, so it doesn't use up the free allowance). */
export function AiCoachCard() {
  const on = useApp((s) => s.serverFeatures.assistant)
  const provider = useApp((s) => s.serverFeatures.aiProvider)
  const auth = useApp((s) => s.auth)
  const consented = useApp((s) => !!s.serverFeatures.aiProvider && s.assistantConsent === s.serverFeatures.aiProvider)
  const [tip, setTip] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setTip(auth ? localStorage.getItem(tipKey(auth.userId)) : null) }, [auth])
  if (!on) return null

  const ask = async () => {
    if (!auth) return
    setBusy(true)
    setError(null)
    try {
      await runSync()
      const r = await api.assistantChat(auth.token, [{ role: 'user', content: TIP_QUESTION }])
      setTip(r.reply)
      if (!r.refused) localStorage.setItem(tipKey(auth.userId), r.reply)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t get a tip right now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mb-6 border-accent/30 bg-gradient-to-br from-accent-soft/60 to-transparent">
      <CardHeader title={<span className="inline-flex items-center gap-2"><Sparkles className="size-4 text-accent" />AI coach</span>}
        subtitle="Answers use what you’ve logged. They can be wrong and aren’t medical advice." action={<Badge tone="accent">AI</Badge>} />
      <CardBody className="space-y-3">
        {!auth ? (
          <p className="text-sm text-muted">The coach reads your synced logs. <Link to="/account" className="font-medium text-accent">Sign in</Link> to get tips about your own training and eating.</p>
        ) : !consented ? (
          <p className="text-sm text-muted">Turn the coach on once on this device: it explains what is sent to {provider === 'google' ? 'Google' : 'the AI provider'} first. <Link to="/assistant" className="font-medium text-accent">Set it up</Link></p>
        ) : tip ? (
          <p className="whitespace-pre-line text-sm leading-relaxed">{tip}</p>
        ) : (
          <Button size="sm" onClick={ask} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Sparkles />}{busy ? 'Thinking…' : 'Get today’s tip'}</Button>
        )}
        {error && <p className="text-xs text-danger" role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <AskAI q="What should I eat for my next meal to hit my targets today? Filipino options please." label="Plan my next meal" />
          <AskAI q="Review my training this week. What should I change next week?" label="Review my week" />
        </div>
      </CardBody>
    </Card>
  )
}
