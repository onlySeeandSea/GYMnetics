import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SleepPage } from '../SleepPage'
import { useApp } from '@/store/useApp'
import { addDays, todayISO } from '@/lib/utils'

describe('sleep page', () => {
  beforeEach(() => { localStorage.clear(); useApp.getState().resetAll() })

  it('logs a night, updates the same date instead of duplicating, and deletes with a tombstone', async () => {
    const user = userEvent.setup()
    render(<SleepPage />)
    await user.clear(screen.getByLabelText('Went to sleep'))
    await user.type(screen.getByLabelText('Went to sleep'), '23:30')
    await user.clear(screen.getByLabelText('Woke up'))
    await user.type(screen.getByLabelText('Woke up'), '06:45')
    expect(screen.getByText('7 h 15 min')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Good' }))
    await user.click(screen.getByRole('button', { name: /Save night/ }))
    expect(screen.getByRole('status')).toHaveTextContent('Logged 7 h 15 min')
    expect(useApp.getState().sleepLogs).toMatchObject([{ date: todayISO(), bedtime: '23:30', wakeTime: '06:45', quality: 4 }])

    await user.clear(screen.getByLabelText('Woke up'))
    await user.type(screen.getByLabelText('Woke up'), '07:30')
    await user.click(screen.getByRole('button', { name: /Save night/ }))
    expect(screen.getByRole('status')).toHaveTextContent('Updated')
    expect(useApp.getState().sleepLogs).toHaveLength(1)
    expect(useApp.getState().sleepLogs[0].wakeTime).toBe('07:30')

    const id = useApp.getState().sleepLogs[0].id
    await user.click(screen.getByRole('button', { name: /Delete night ending/ }))
    expect(useApp.getState().sleepLogs).toEqual([])
    expect(useApp.getState().tombstones).toContainEqual(expect.objectContaining({ collection: 'sleepLogs', id }))
  })

  it('refuses future dates and impossible times', async () => {
    const user = userEvent.setup()
    render(<SleepPage />)
    await user.clear(screen.getByLabelText('Woke up'))
    await user.type(screen.getByLabelText('Woke up'), '23:15')
    await user.clear(screen.getByLabelText('Went to sleep'))
    await user.type(screen.getByLabelText('Went to sleep'), '23:00')
    await user.click(screen.getByRole('button', { name: /Save night/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('between 1 and 16 hours')
    const date = screen.getByLabelText('Woke up on')
    await user.clear(date)
    await user.type(date, addDays(todayISO(), 2))
    await user.click(screen.getByRole('button', { name: /Save night/ }))
    expect(screen.getByRole('alert')).toHaveTextContent('hasn’t happened yet')
    expect(useApp.getState().sleepLogs).toEqual([])
  })
})
