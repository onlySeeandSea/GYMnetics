import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from '@/App'
import { useApp } from '@/store/useApp'

describe('onboarding flow', () => {
  beforeEach(() => { localStorage.clear(); useApp.getState().resetAll() })

  it('validates input, computes real targets and lands on the dashboard', async () => {
    const user = userEvent.setup()
    render(<App />)
    // The page is lazy-loaded; the first import can take a few seconds on a cold Windows machine.
    const age = await screen.findByLabelText('Age (years)', {}, { timeout: 10_000 })
    await user.clear(age)
    await user.type(age, '5')
    await user.click(screen.getByRole('button', { name: /continue/i }))
    expect(await screen.findByText(/Age must be between 15 and 100/)).toBeInTheDocument()

    await user.clear(age)
    await user.type(age, '25')
    const weight = screen.getByLabelText('Current weight (kg)')
    await user.clear(weight)
    await user.type(weight, '75')
    const height = screen.getByLabelText('Height (cm)')
    await user.clear(height)
    await user.type(height, '175')
    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /continue/i }))
    await user.click(screen.getByRole('button', { name: /^Maintenance/ }))
    await user.click(screen.getByRole('button', { name: /continue/i }))
    // BMR for 75 kg / 175 cm / 25 y male = 1723.75 → 1724
    expect(screen.getByText('1724')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /start gymnetics/i }))
    expect(await screen.findByText(/Discipline is the/i, { selector: 'h1' }, { timeout: 10_000 })).toBeInTheDocument()
    expect(useApp.getState().profile?.weightKg).toBe(75)
  }, 30_000)
})
