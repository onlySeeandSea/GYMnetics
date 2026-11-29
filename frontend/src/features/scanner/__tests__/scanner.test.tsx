import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const status = vi.fn()
const recognize = vi.fn()
vi.mock('@/services/foodRecognition', () => ({
  scannerStatus: (...a: unknown[]) => status(...a),
  recognizeFoods: (...a: unknown[]) => recognize(...a),
}))

import { useApp } from '@/store/useApp'
import { ScannerPage } from '../ScannerPage'

const connected = { modelConnected: true, modelName: 'claude-opus-5-5', provider: 'anthropic', requiresSignIn: true, dailyLimit: 20, remainingToday: 20 }
const page = () => render(<MemoryRouter><ScannerPage /></MemoryRouter>)
const upload = async () => {
  const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'meal.jpg', { type: 'image/jpeg' })
  await userEvent.upload(screen.getByLabelText('Upload food photo'), file)
}

describe('scanner with Claude connected', () => {
  beforeEach(() => {
    localStorage.clear(); useApp.getState().resetAll(); useApp.getState().setAuth(null)
    status.mockReset(); recognize.mockReset()
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:meal')
  })

  it('stays manual and sends nothing when no model is connected', async () => {
    status.mockResolvedValue({ ...connected, modelConnected: false, modelName: null, provider: null, requiresSignIn: false })
    page()
    expect(await screen.findByText(/Use the photo as a reference/)).toBeInTheDocument()
    expect(screen.queryByText('Claude')).toBeNull()
    await upload()
    await userEvent.click(screen.getByRole('button', { name: 'Identify foods myself' }))
    expect(recognize).not.toHaveBeenCalled()
    expect(screen.getByText('Identify foods')).toBeInTheDocument()
  })

  it('needs an account before sending a photo', async () => {
    status.mockResolvedValue(connected)
    page()
    await upload()
    expect(await screen.findByText(/Photo recognition needs an account/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Allow on this device/ })).toBeNull()
  })

  it('asks consent once, then turns guesses into food records with the estimated portion', async () => {
    useApp.getState().setAuth({ token: 't', userId: 'u', email: null, displayName: '' })
    status.mockResolvedValue(connected)
    recognize.mockResolvedValue({
      modelName: 'claude-opus-5-5', modelConnected: true, isFood: true, remainingToday: 19, message: 'These are guesses from the photo.',
      items: [
        { name: 'white rice, cooked', localName: 'kanin', estimatedGrams: 180, confidence: 0.93, note: '' },
        { name: 'chicken adobo', localName: 'adobong manok', estimatedGrams: 150, confidence: 0.8, note: 'Sauce and oil not visible' },
        { name: 'beef caldereta', localName: 'kaldereta', estimatedGrams: 200, confidence: 0.6, note: '' },
      ],
    })
    page()
    await screen.findByText('Claude')
    await upload()
    expect(screen.getByText(/sent to/)).toHaveTextContent('Anthropic')
    await userEvent.click(screen.getByRole('button', { name: /Allow on this device and analyse/ }))
    expect(useApp.getState().scanConsent).toBe('anthropic')
    expect(recognize).toHaveBeenCalledWith(expect.any(Blob), { token: 't', consent: true })

    const rice = await screen.findByRole('group', { name: 'Suggested: white rice, cooked' })
    expect(within(rice).getByText(/about 180 g · 93% sure/)).toBeInTheDocument()
    await userEvent.click(within(rice).getByRole('button', { name: 'White rice, cooked' }))
    expect(screen.getAllByLabelText('Grams')[0]).toHaveValue(180)

    expect(screen.getByText('Sauce and oil not visible')).toBeInTheDocument()
    const stew = screen.getByRole('group', { name: 'Suggested: beef caldereta' })
    await userEvent.click(within(stew).getByRole('button', { name: /No match here/ }))
    expect(screen.getByLabelText('Search foods')).toHaveValue('kaldereta')
  })

  it('names Gemini and Google, with the free-tier warning, when the server runs Gemini', async () => {
    useApp.getState().setAuth({ token: 't', userId: 'u', email: null, displayName: '' })
    useApp.getState().setScanConsent('anthropic') // consent to another provider doesn't carry over
    status.mockResolvedValue({ ...connected, modelName: 'gemini-3.5-flash', provider: 'google' })
    page()
    await screen.findByText('Gemini')
    await upload()
    expect(screen.getByText(/this photo \(resized/)).toHaveTextContent('Google')
    expect(screen.getByText(/free tier, Google may use/)).toBeInTheDocument()
    expect(screen.queryByText(/Anthropic|Claude/)).toBeNull()
  })

  it('shows a failure and keeps the manual path open', async () => {
    useApp.getState().setAuth({ token: 't', userId: 'u', email: null, displayName: '' })
    useApp.getState().setScanConsent('anthropic')
    status.mockResolvedValue(connected)
    recognize.mockRejectedValue(new Error("You've used today's photo scans."))
    page()
    await screen.findByText('Claude')
    await upload()
    await userEvent.click(screen.getByRole('button', { name: 'Analyse photo' }))
    expect(await screen.findByText(/used today's photo scans. You can still add the foods yourself/)).toBeInTheDocument()
    expect(screen.getByText('Identify foods')).toBeInTheDocument()
  })
})
