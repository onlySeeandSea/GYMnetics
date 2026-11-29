import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SecurityCard } from '../SecurityCard'
import { useApp } from '@/store/useApp'

const auth = { token: 'old-token', userId: 'u1', email: 'ana@example.com', displayName: 'Ana' }
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('SecurityCard', () => {
  beforeEach(() => { localStorage.clear(); useApp.getState().resetAll(); useApp.getState().setAuth(auth) })
  afterEach(() => vi.restoreAllMocks())

  it('checks the new password locally, then changes it and keeps this device signed in with the new token', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(200, { access_token: 'new-token', token_type: 'bearer', user: { id: 'u1', email: 'ana@example.com', display_name: 'Ana' } }))
    const user = userEvent.setup()
    render(<SecurityCard />)
    await user.type(screen.getByLabelText('Current password'), 'correct-horse-9')
    await user.type(screen.getByLabelText('New password'), 'new-horse-staple-1')
    await user.type(screen.getByLabelText('Repeat new password'), 'different-123')
    await user.click(screen.getByRole('button', { name: /Change password/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('don’t match')
    expect(fetchMock).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('Repeat new password'))
    await user.type(screen.getByLabelText('Repeat new password'), 'new-horse-staple-1')
    await user.click(screen.getByRole('button', { name: /Change password/ }))
    expect(await screen.findByRole('status')).toHaveTextContent('other devices have been signed out')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/auth/change-password')
    expect((fetchMock.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe('Bearer old-token')
    expect(useApp.getState().auth?.token).toBe('new-token')
  })

  it('shows the server message when the current password is wrong or attempts are limited', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(429, { detail: 'Too many attempts. Try again in about 15 minutes.' }))
    const user = userEvent.setup()
    render(<SecurityCard />)
    await user.type(screen.getByLabelText('Current password'), 'x')
    await user.type(screen.getByLabelText('New password'), 'new-horse-staple-1')
    await user.type(screen.getByLabelText('Repeat new password'), 'new-horse-staple-1')
    await user.click(screen.getByRole('button', { name: /Change password/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts')
    expect(useApp.getState().auth?.token).toBe('old-token')
  })

  it('signs out other devices', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(200, { access_token: 'fresh', token_type: 'bearer', user: { id: 'u1', email: 'ana@example.com', display_name: 'Ana' } }))
    const user = userEvent.setup()
    render(<SecurityCard />)
    await user.click(screen.getByRole('button', { name: /Sign out other devices/ }))
    expect(await screen.findByRole('status')).toHaveTextContent('This one stays signed in')
    expect(useApp.getState().auth?.token).toBe('fresh')
  })
})
