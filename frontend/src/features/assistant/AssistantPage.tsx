import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Send, ShieldCheck, Sparkles, Trash2 } from 'lucide-react'
import { useApp } from '@/store/useApp'
import { api, ApiError, type AssistantStatus, type ChatTurn } from '@/services/api'
import { runSync } from '@/services/syncRunner'
import { vendorInfo } from '@/services/aiVendor'
import { Badge, Button, Card, CardBody, CardHeader, Notice, PageHeader } from '@/components/ui'
import { cn } from '@/lib/utils'

const MAX_TURNS = 20
const MAX_CHARS = 2000
const STARTERS = [
  'How did my eating go this week compared with my targets?',
  'Is my training volume enough to build muscle?',
  'Suggest a high-protein Filipino dinner that fits my remaining calories today.',
  'My bench press has stalled. What should I change?',
]

interface Shown extends ChatTurn { refused?: boolean; dataUsed?: string[] }

/** The last turns the server accepts: at most MAX_TURNS, starting with the user. */
export function historyToSend(turns: ChatTurn[]): ChatTurn[] {
  const tail = turns.slice(-MAX_TURNS)
  return tail[0]?.role === 'assistant' ? tail.slice(1) : tail
}

export function AssistantPage() {
  const auth = useApp((s) => s.auth)
  const consentedTo = useApp((s) => s.assistantConsent)
  const featuresProvider = useApp((s) => s.serverFeatures.aiProvider)
  const setConsent = useApp((s) => s.setAssistantConsent)
  const [status, setStatus] = useState<AssistantStatus | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [turns, setTurns] = useState<Shown[]>([])
  const [params] = useSearchParams()
  const [draft, setDraft] = useState(() => (params.get('q') ?? '').slice(0, MAX_CHARS))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!auth) return
    api.assistantStatus(auth.token).then(setStatus, (e) => setStatusError(e instanceof Error ? e.message : 'Could not reach the server.'))
  }, [auth])
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end' }) }, [turns.length, busy])

  const send = async (text: string) => {
    const content = text.trim()
    if (!auth || !content || busy) return
    const next: Shown[] = [...turns, { role: 'user', content }]
    setTurns(next)
    setDraft('')
    setError(null)
    setBusy(true)
    try {
      await runSync() // the answer uses what's on the server, so send the latest logs first
      const res = await api.assistantChat(auth.token, historyToSend(next.map(({ role, content }) => ({ role, content }))))
      setTurns([...next, { role: 'assistant', content: res.reply, refused: res.refused, dataUsed: res.data_used }])
      setStatus((s) => (s ? { ...s, remaining_today: res.remaining_today } : s))
    } catch (e) {
      setTurns(turns) // put the question back so it can be retried
      setDraft(content)
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const header = <PageHeader title="Assistant" subtitle="Ask about your training, eating and progress. Answers use what you've logged." />

  const provider = status?.provider ?? featuresProvider
  const vendor = vendorInfo(provider)
  const consent = !!provider && consentedTo === provider

  if (!auth) {
    return (
      <div>
        {header}
        <Notice>The assistant reads your synced logs, so it needs an account. <Link to="/account" className="font-medium text-accent">Create one or sign in</Link>.</Notice>
      </div>
    )
  }
  if (statusError) return <div>{header}<Notice tone="warning">Couldn't check the assistant: {statusError}</Notice></div>
  if (!status) return <div>{header}<p className="text-sm text-muted">Checking…</p></div>
  if (!status.enabled) {
    return (
      <div>
        {header}
        <Notice>The assistant isn't set up on this server yet. Whoever runs the server needs to add a Gemini or Anthropic API key (see docs/AI_ASSISTANT.md).</Notice>
      </div>
    )
  }

  if (!consent) {
    return (
      <div>
        {header}
        <Card className="max-w-2xl">
          <CardHeader title="Before you start" action={<ShieldCheck className="size-5 text-accent" />} />
          <CardBody className="space-y-3 text-sm">
            <p>To answer, GYMnetics sends your question and a summary of your logs to <strong>{vendor.company}</strong>, the company that makes the {vendor.model} AI model:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              <li>Body profile and calorie targets</li>
              <li>Daily food totals (last 7 days), workouts (last 4 weeks), weigh-ins (last 6 weeks), sleep and water (last 7 days), supplement list</li>
              <li>Allergies and diet restrictions, so suggestions stay safe</li>
            </ul>
            {vendor.caution && <Notice tone="warning">{vendor.caution}</Notice>}
            <p className="text-muted">Not sent: your name, email, progress photos or notes. Conversations aren't saved on the GYMnetics server and disappear when you leave this page.{vendor.policyUrl && <> See <a className="text-accent" href={vendor.policyUrl} target="_blank" rel="noreferrer">{vendor.policyLabel}</a> for how they handle data.</>}</p>
            <p className="text-muted">Answers are AI-generated and can be wrong. They aren't medical advice.</p>
            <Button onClick={() => setConsent(provider)}><Sparkles />Turn on the assistant on this device</Button>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div>
      {header}
      <Card className="max-w-3xl">
        <CardHeader
          title="Chat"
          subtitle={status.remaining_today == null ? undefined : `${status.remaining_today} message${status.remaining_today === 1 ? '' : 's'} left today`}
          action={
            <div className="flex gap-1">
              {turns.length > 0 && <Button size="sm" variant="ghost" onClick={() => { setTurns([]); setError(null) }}><Trash2 />Clear</Button>}
              <Button size="sm" variant="ghost" onClick={() => { setConsent(null); setTurns([]) }}>Turn off</Button>
            </div>
          }
        />
        <CardBody className="space-y-3">
          {turns.length === 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              {STARTERS.map((q) => (
                <button key={q} type="button" onClick={() => void send(q)} disabled={busy} className="rounded-lg border border-border p-3 text-left text-sm hover:bg-surface-2 cursor-pointer">{q}</button>
              ))}
            </div>
          )}
          <ol aria-label="Conversation" className="space-y-3">
            {turns.map((t, i) => (
              <li key={i} className={cn('rounded-lg px-3 py-2 text-sm', t.role === 'user' ? 'ml-8 bg-accent-soft' : 'mr-4 border border-border')}>
                {t.role === 'assistant' && (
                  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <Badge tone={t.refused ? 'warning' : 'info'}>AI answer</Badge>Not medical advice
                  </div>
                )}
                <p className="whitespace-pre-wrap">{t.content}</p>
                {t.dataUsed && t.dataUsed.length > 0 && <p className="mt-1 text-[11px] text-muted">Based on: {t.dataUsed.join(', ')}.</p>}
                {t.dataUsed && t.dataUsed.length === 0 && <p className="mt-1 text-[11px] text-muted">No synced logs were available, so this answer is general.</p>}
              </li>
            ))}
            {busy && <li className="mr-4 rounded-lg border border-border px-3 py-2 text-sm text-muted" aria-live="polite">Thinking…</li>}
          </ol>
          {error && <Notice tone="warning">{error}</Notice>}
          <div ref={endRef} />
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); void send(draft) }}>
            <textarea
              aria-label="Your question"
              value={draft}
              maxLength={MAX_CHARS}
              rows={2}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(draft) } }}
              placeholder="Ask about your training, food or progress"
              className="min-h-11 flex-1 resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm"
            />
            <Button type="submit" disabled={busy || !draft.trim() || status.remaining_today === 0} aria-label="Send"><Send /></Button>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}
