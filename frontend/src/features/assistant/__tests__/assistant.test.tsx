import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const status = vi.fn()
const chat = vi.fn()
vi.mock('@/services/api', async (orig) => {
  const real = await orig<typeof import('@/services/api')>()
  return { ...real, api: { ...real.api, assistantStatus: (...a: unknown[]) => status(...a), assistantChat: (...a: unknown[]) => chat(...a) } }
})
const sync = vi.fn(async () => {})
vi.mock('@/services/syncRunner', () => ({ runSync: () => sync() }))

import { ApiError } from '@/services/api'
import { useApp } from '@/store/useApp'
import { AssistantPage, historyToSend } from '../AssistantPage'

const page = () => render(<MemoryRouter><AssistantPage /></MemoryRouter>)
const signIn = () => useApp.getState().setAuth({ token: 't', userId: 'u', email: null, displayName: '' })

describe('assistant page', () => {
  beforeEach(() => {
    localStorage.clear(); useApp.getState().resetAll(); useApp.getState().setAuth(null)
    status.mockReset(); chat.mockReset(); sync.mockClear()
    status.mockResolvedValue({ enabled: true, model: 'claude-opus-5-5', provider: 'anthropic', daily_limit: 30, remaining_today: 30 })
  })

  it('needs an account', () => {
    page()
    expect(screen.getByText(/needs an account/)).toBeInTheDocument()
    expect(status).not.toHaveBeenCalled()
  })

  it('says when the server has no API key', async () => {
    signIn()
    status.mockResolvedValue({ enabled: false, model: null, daily_limit: 30, remaining_today: 30 })
    page()
    expect(await screen.findByText(/isn't set up on this server/)).toBeInTheDocument()
  })

  it('asks for consent on this device before anything is sent', async () => {
    signIn()
    page()
    expect(await screen.findByText(/sends your question and a summary of your logs to/)).toBeInTheDocument()
    expect(screen.getByText(/Not sent: your name, email, progress photos/)).toBeInTheDocument()
    expect(chat).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: /Turn on the assistant/ }))
    expect(useApp.getState().assistantConsent).toBe('anthropic')
    expect(screen.getByLabelText('Your question')).toBeInTheDocument()
  })

  it('syncs first, then shows the labelled answer and what it was based on', async () => {
    signIn(); useApp.getState().setAssistantConsent('anthropic')
    chat.mockResolvedValue({ reply: 'You averaged 92 g protein.', refused: false, model: 'claude-opus-5-5', data_used: ['food logs (last 7 days, daily totals)'], remaining_today: 29 })
    page()
    await userEvent.type(await screen.findByLabelText('Your question'), 'How is my protein?{Enter}')
    expect(await screen.findByText('You averaged 92 g protein.')).toBeInTheDocument()
    expect(sync).toHaveBeenCalledBefore(chat)
    expect(chat).toHaveBeenCalledWith('t', [{ role: 'user', content: 'How is my protein?' }])
    expect(screen.getByText('AI answer')).toBeInTheDocument()
    expect(screen.getByText(/Based on: food logs/)).toBeInTheDocument()
    expect(screen.getByText('29 messages left today')).toBeInTheDocument()
  })

  it('puts the question back and explains when it fails', async () => {
    signIn(); useApp.getState().setAssistantConsent('anthropic')
    chat.mockRejectedValue(new ApiError(429, "You've used today's assistant messages."))
    page()
    await userEvent.type(await screen.findByLabelText('Your question'), 'Plan my week{Enter}')
    expect(await screen.findByText(/used today's assistant messages/)).toBeInTheDocument()
    expect(screen.getByLabelText('Your question')).toHaveValue('Plan my week')
    expect(screen.queryByRole('list', { name: 'Conversation' })?.textContent).toBe('')
  })

  it('names Google and warns about the free tier when the server runs Gemini, and asks again after a switch', async () => {
    signIn(); useApp.getState().setAssistantConsent('anthropic')
    status.mockResolvedValue({ enabled: true, model: 'gemini-3.5-flash', provider: 'google', daily_limit: 30, remaining_today: 30 })
    page()
    expect(await screen.findByText(/sends your question and a summary of your logs to/)).toHaveTextContent('Google')
    expect(screen.getByText(/free tier, Google may use what's sent/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Gemini API terms/ })).toHaveAttribute('href', 'https://ai.google.dev/gemini-api/terms')
    await userEvent.click(screen.getByRole('button', { name: /Turn on the assistant/ }))
    expect(useApp.getState().assistantConsent).toBe('google')
  })

  it('opens with a question filled in from a shortcut, without sending it', async () => {
    signIn(); useApp.getState().setAssistantConsent('anthropic')
    render(<MemoryRouter initialEntries={['/assistant?q=Plan%20my%20next%20meal']}><AssistantPage /></MemoryRouter>)
    expect(await screen.findByLabelText('Your question')).toHaveValue('Plan my next meal')
    expect(chat).not.toHaveBeenCalled()
  })

  it('coach card gets one tip on request and keeps it for the day', async () => {
    const { AiCoachCard } = await import('../AskAI')
    signIn(); useApp.getState().setAssistantConsent('google')
    useApp.getState().setServerFeatures({ assistant: true, foodPhotos: true, aiProvider: 'google' })
    chat.mockResolvedValue({ reply: 'Add 30 g protein at breakfast.', refused: false, model: 'gemini', data_used: [], remaining_today: 29 })
    const { unmount } = render(<MemoryRouter><AiCoachCard /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: /Get today’s tip/ }))
    expect(await screen.findByText('Add 30 g protein at breakfast.')).toBeInTheDocument()
    unmount()
    render(<MemoryRouter><AiCoachCard /></MemoryRouter>)
    expect(await screen.findByText('Add 30 g protein at breakfast.')).toBeInTheDocument()
    expect(chat).toHaveBeenCalledTimes(1)
  })

  it('sends at most 20 turns, starting with the user', () => {
    const turns = Array.from({ length: 25 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: String(i) }))
    const out = historyToSend(turns)
    expect(out.length).toBeLessThanOrEqual(20)
    expect(out[0].role).toBe('user')
    expect(out.at(-1)?.content).toBe('24')
  })
})
