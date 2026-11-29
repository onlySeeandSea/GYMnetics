import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddFoodPanel } from '../components'
import { useApp } from '@/store/useApp'
import type { FoodOut } from '@/services/foodCatalog'

// TEST FIXTURE records in the backend's response shape. Names and values are made up.
const offFood: FoodOut = {
  id: 'off-4006381333931', name: 'TEST FIXTURE crackers (Fixture Brand)', local_name: null, category: 'snack',
  nutrients_per_100g: { kcal: 450, protein: 9, carbs: 65, fat: 17, fiber: null }, servings: [{ label: '3 pieces (30 g)', grams: 30 }, { label: '100 g', grams: 100 }],
  allergens: ['dairy', 'gluten'], tags: ['diet_unknown'], cost_tier: 'medium', source: 'open_food_facts', source_ref: 'off:4006381333931',
  source_label: 'Open Food Facts (crowd-sourced, unverified), barcode 4006381333931', barcode: '4006381333931', last_verified_at: null, retrieved_at: '2026-11-29T00:00:00Z',
}

function mockFetch(handler: (url: string) => { status: number; body: unknown }) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const { status, body } = handler(String(input))
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  })
}

describe('food databases in the add-food panel', () => {
  beforeEach(() => { localStorage.clear(); useApp.getState().resetAll() })
  afterEach(() => vi.restoreAllMocks())

  it('searches the databases, shows source notes, and keeps a logged database food in My foods', async () => {
    const fetchMock = mockFetch(() => ({ status: 200, body: { query: 'crackers', results: [offFood], sources: [
      { source: 'usda_fdc', status: 'not_configured', count: 0, message: 'needs key' },
      { source: 'open_food_facts', status: 'ok', count: 1, message: null },
    ] } }))
    const user = userEvent.setup()
    render(<AddFoodPanel date="2026-11-29" />)
    await user.type(screen.getByLabelText('Search foods'), 'crackers')
    await user.click(screen.getByRole('button', { name: /Search USDA & Open Food Facts/ }))
    expect(fetchMock.mock.calls[0][0]).toContain('/foods/search?q=crackers')
    expect(await screen.findByText(/USDA FoodData Central isn't set up/)).toBeInTheDocument()
    const results = screen.getByRole('list', { name: 'Database results' })
    await user.click(within(results).getByText('TEST FIXTURE crackers (Fixture Brand)'))
    expect(screen.getByText(/crowd-sourced\. Check values against the package label/)).toBeInTheDocument()
    expect(screen.getByText('dairy, gluten')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Log 30 g/ }))
    const s = useApp.getState()
    expect(s.foodLogs[0]).toMatchObject({ foodId: 'off-4006381333931', grams: 30 })
    expect(s.foodLogs[0].nutrients.kcal).toBe(135)
    expect(s.foodLogs[0].nutrients.fiber).toBeNull()
    expect(s.customFoods.map((f) => f.id)).toEqual(['off-4006381333931'])
  })

  it('validates barcodes locally and shows server errors', async () => {
    const fetchMock = mockFetch(() => ({ status: 404, body: { detail: 'No product found for this barcode.' } }))
    const user = userEvent.setup()
    render(<AddFoodPanel date="2026-11-29" />)
    await user.click(screen.getByRole('button', { name: 'Barcode' }))
    await user.type(screen.getByLabelText('Barcode'), '4006381333932')
    await user.click(screen.getByRole('button', { name: /Look up/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/isn’t a valid barcode/)
    expect(fetchMock).not.toHaveBeenCalled()
    await user.clear(screen.getByLabelText('Barcode'))
    await user.type(screen.getByLabelText('Barcode'), '4006381333931')
    await user.click(screen.getByRole('button', { name: /Look up/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No product found')
  })
})
