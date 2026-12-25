import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import BulkPhotoImport from './BulkPhotoImport'

const mockPost = vi.fn()
const mockNavigate = vi.fn()

vi.mock('../services/api', () => ({
  default: {
    post: (...args: unknown[]) => mockPost(...args),
  },
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

const bulkResponse = {
  image_count: 2,
  recipes: [
    {
      recipe: {
        title: 'Tomato Soup',
        description: 'A cosy soup.',
        ingredients: [{ name: 'tomatoes', quantity: 4, unit: null }],
        instructions: '1. Simmer.',
        prep_time_minutes: 10,
        cook_time_minutes: 20,
        servings: 4,
        difficulty: 'Easy',
        calories: 180,
        source_url: null,
        tags: ['Vegetarian', 'Soup'],
      },
      raw_ingredient_lines: ['4 tomatoes'],
      image_urls: [],
      instructions_raw: '1. Simmer.',
      cover_crops: [],
      image_indices: [0],
    },
    {
      recipe: {
        title: 'Toast',
        description: null,
        ingredients: [{ name: 'bread', quantity: 2, unit: 'slices' }],
        instructions: '1. Toast.',
        prep_time_minutes: 2,
        cook_time_minutes: 3,
        servings: 1,
        difficulty: null,
        calories: null,
        source_url: null,
        tags: ['Breakfast'],
      },
      raw_ingredient_lines: ['2 slices bread'],
      image_urls: [],
      instructions_raw: '1. Toast.',
      cover_crops: [],
      image_indices: [1],
    },
  ],
}

function renderBulk() {
  return render(
    <MemoryRouter initialEntries={['/add/import/bulk-photos']}>
      <BulkPhotoImport />
    </MemoryRouter>
  )
}

describe('BulkPhotoImport', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:bulk-photo')
    URL.revokeObjectURL = vi.fn()
  })

  it('shows upload and repeat-camera options with the import action disabled until photos exist', () => {
    renderBulk()
    expect(screen.getByRole('heading', { name: 'Import many recipes.' })).toBeInTheDocument()
    const input = screen.getByLabelText('Recipe photos')
    expect(input).toHaveAttribute('multiple')
    expect(screen.getByRole('button', { name: /Take photos/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Next: Split into recipes/ })).toBeDisabled()
  })

  it('uploads a batch, splits it into editable drafts, and imports selected recipes', async () => {
    mockPost
      .mockResolvedValueOnce({ data: bulkResponse })
      .mockResolvedValueOnce({ data: { image_url: '/uploads/soup-cover.jpg' } })
      .mockResolvedValueOnce({ data: { id: 51 } })
    renderBulk()

    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [
      new File(['one'], 'one.jpg', { type: 'image/jpeg' }),
      new File(['two'], 'two.jpg', { type: 'image/jpeg' }),
    ])
    expect(screen.getByText('2 photos selected')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Next: Split into recipes/ }))

    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1))
    const [splitUrl, splitBody] = mockPost.mock.calls[0]
    expect(splitUrl).toBe('/recipes/import/photos/bulk')
    expect((splitBody as FormData).getAll('files')).toHaveLength(2)
    expect(await screen.findByRole('heading', { name: 'Review 2 recipes.' })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Tomato Soup')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Toast')).toBeInTheDocument()
    expect(screen.getByLabelText('Remove tag Vegetarian')).toBeInTheDocument()

    const titleInputs = screen.getAllByLabelText('Title')
    await userEvent.clear(titleInputs[0])
    await userEvent.type(titleInputs[0], 'Roast Tomato Soup')
    const importChecks = screen.getAllByRole('checkbox', { name: 'Import' })
    await userEvent.click(importChecks[1])

    await userEvent.click(screen.getByRole('button', { name: 'Import 1 recipe' }))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/recipes'))
    expect(mockPost).toHaveBeenCalledTimes(3)
    expect(mockPost.mock.calls[1][0]).toBe('/recipes/upload-image')
    expect(mockPost.mock.calls[2][0]).toBe('/recipes/import/confirm')
    expect(mockPost.mock.calls[2][1]).toMatchObject({
      cover_image_url: '/uploads/soup-cover.jpg',
      recipe: { title: 'Roast Tomato Soup', tags: ['Vegetarian', 'Soup'] },
    })
  })

  it('keeps the camera open for successive photos and stops when Done is tapped', async () => {
    const stop = vi.fn()
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [{ stop }] })
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getUserMedia } })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['captured'], { type: 'image/jpeg' }))
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 300,
      height: 400,
      right: 300,
      bottom: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)

    renderBulk()
    await userEvent.click(screen.getByRole('button', { name: /Take photos/ }))
    expect(screen.getByRole('dialog', { name: 'Take recipe photos' })).toBeInTheDocument()

    const video = document.querySelector('video') as HTMLVideoElement
    Object.defineProperty(video, 'srcObject', { writable: true, value: null })
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 1600 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 900 })
    fireEvent.loadedMetadata(video)

    const shutter = screen.getByRole('button', { name: 'Capture photo' })
    await waitFor(() => expect(shutter).toBeEnabled())
    await userEvent.click(shutter)
    expect(await screen.findByText('1 taken')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Take recipe photos' })).toBeInTheDocument()
    await waitFor(() => expect(shutter).toBeEnabled())
    await userEvent.click(shutter)
    expect(await screen.findByText('2 taken')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Take recipe photos' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Take recipe photos' })).not.toBeInTheDocument()
    )
    expect(screen.getByText('2 photos selected')).toBeInTheDocument()
    expect(stop).toHaveBeenCalled()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
})
