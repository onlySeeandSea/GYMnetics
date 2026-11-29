import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ProgressPhotos } from '../ProgressPhotos'
import { photoStore } from '@/services/photoStore'
import { useApp } from '@/store/useApp'

const identity = async (b: Blob) => b

describe('progress photos', () => {
  beforeEach(async () => {
    await photoStore.clear()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('stores photos on the device, compares two dates, deletes, and is cleared with the device data', async () => {
    const user = userEvent.setup()
    render(<ProgressPhotos resize={identity} />)
    expect(await screen.findByText('No photos yet')).toBeInTheDocument()
    const img = (name: string) => new File(['x'], name, { type: 'image/jpeg' })

    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2026-10-01')
    await user.upload(screen.getByLabelText('Add progress photo'), img('a.jpg'))
    expect(await screen.findByAltText('front photo from Oct 1')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Date'))
    await user.type(screen.getByLabelText('Date'), '2026-11-29')
    await user.upload(screen.getByLabelText('Add progress photo'), img('b.jpg'))
    await screen.findByAltText('front photo from Nov 29')
    expect((await photoStore.list()).map((p) => p.date)).toEqual(['2026-11-29', '2026-10-01'])

    await user.click(screen.getByRole('button', { name: 'Compare two dates' }))
    expect(screen.getAllByAltText('front photo from Oct 1')).toHaveLength(2) // comparison + grid
    await user.selectOptions(screen.getByLabelText('Compare pose'), 'side')
    expect(screen.getByText('No side photo on Oct 1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close comparison' }))

    await user.click(screen.getByRole('button', { name: 'Delete front photo from Oct 1' }))
    await waitFor(() => expect(screen.queryByAltText('front photo from Oct 1')).toBeNull())

    useApp.getState().resetAll()
    await waitFor(async () => expect(await photoStore.list()).toEqual([]))
  })

  it('rejects files that are not images', async () => {
    const user = userEvent.setup({ applyAccept: false })
    render(<ProgressPhotos resize={identity} />)
    await user.upload(await screen.findByLabelText('Add progress photo'), new File(['x'], 'notes.txt', { type: 'text/plain' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choose an image file.')
  })
})
