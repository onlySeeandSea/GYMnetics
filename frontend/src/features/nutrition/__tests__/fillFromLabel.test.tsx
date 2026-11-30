import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const read = vi.fn()
vi.mock('@/services/foodRecognition', async (orig) => ({ ...(await orig<typeof import('@/services/foodRecognition')>()), readLabel: (...a: unknown[]) => read(...a) }))

import { useApp } from '@/store/useApp'
import { CustomFoodForm } from '../Library'
import { fillFromFood, fillFromReading } from '../FillFromLabel'

const reading = {
  isLabel: true, productName: 'Choco Oat Bar', servingSizeG: 40, message: 'Read from the label by AI. Check every number against the package before saving.',
  modelName: 'gemini', remainingToday: 19,
  perServing: { kcal: 180, protein: 4, carbs: 26, fat: 7, fiber: null, sugar: 11, saturated_fat: 2.5, sodium_mg: 95 },
}

describe('fill custom food from a label or barcode', () => {
  beforeEach(() => { localStorage.clear(); useApp.getState().resetAll(); useApp.getState().setAuth(null); read.mockReset() })

  it('keeps unreadable values unknown', () => {
    const f = fillFromReading(reading)
    expect(f).toMatchObject({ name: 'Choco Oat Bar', servingG: 40, values: { kcal: 180, sodium: 95 } })
    expect('fiber' in f.values).toBe(false)
    const food = fillFromFood({ id: 'x', name: 'Milk', category: 'dairy', per100g: { kcal: 60, protein: 3.2, carbs: 4.8, fat: 3.3, fiber: null }, servings: [{ label: '1 cup', grams: 250 }],
      source: { origin: 'off', label: 'Open Food Facts', verifiedAt: null }, allergens: [], tags: [], costTier: 'low' } as never)
    expect(food.values).toEqual({ kcal: 150, protein: 8, carbs: 12, fat: 8.3 })
  })

  it('asks consent, reads the label and fills the form for the user to check', async () => {
    useApp.getState().setAuth({ token: 't', userId: 'u', email: null, displayName: '' })
    useApp.getState().setServerFeatures({ assistant: true, foodPhotos: true, aiProvider: 'google' })
    read.mockResolvedValue(reading)
    render(<MemoryRouter><CustomFoodForm /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: /Scan label/ }))
    await userEvent.upload(screen.getByLabelText('Nutrition label photo'), new File([new Uint8Array([1])], 'l.jpg', { type: 'image/jpeg' }))
    expect(read).not.toHaveBeenCalled()
    expect(screen.getByText(/free tier, Google may use/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Allow on this device and read/ }))
    expect(await screen.findByText(/Check every number/)).toBeInTheDocument()
    expect(screen.getByLabelText('Food name')).toHaveValue('Choco Oat Bar')
    expect(screen.getByLabelText('Calories (kcal)')).toHaveValue(180)
    expect(screen.getByLabelText(/Fiber/)).toHaveValue(null)
    await userEvent.click(screen.getByRole('button', { name: /Save food/ }))
    const saved = useApp.getState().customFoods.at(-1)!
    expect(saved.per100g.kcal).toBe(450)
    expect(saved.per100g.fiber).toBeNull()
    expect(saved.source.label).toMatch(/label read by AI/)
  })

  it('hides the AI option when the server has no AI', () => {
    render(<MemoryRouter><CustomFoodForm /></MemoryRouter>)
    expect(screen.queryByRole('button', { name: /Scan label/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Barcode/ })).toBeInTheDocument()
  })
})
