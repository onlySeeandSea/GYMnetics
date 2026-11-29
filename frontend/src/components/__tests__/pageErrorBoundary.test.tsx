import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageErrorBoundary } from '../Layout'

function Broken(): never { throw new Error('chunk failed') }

describe('PageErrorBoundary', () => {
  it('shows a recoverable message instead of a blank screen, and clears on navigation', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { rerender } = render(<PageErrorBoundary resetKey="/a"><Broken /></PageErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent("This page couldn't open")
    expect(screen.getByRole('alert')).toHaveTextContent('Your logged data is safe')
    rerender(<PageErrorBoundary resetKey="/b"><p>Other page</p></PageErrorBoundary>)
    expect(screen.getByText('Other page')).toBeInTheDocument()
    spy.mockRestore()
  })
})
