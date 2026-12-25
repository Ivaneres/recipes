import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import RecipeImport from './RecipeImport'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockNavigate = vi.fn()

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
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

const preview = {
  recipe: {
    title: 'Lemon Drizzle Loaf',
    description: 'A bright loaf.',
    ingredients: [{ name: 'plain flour', quantity: 225, unit: 'g' }],
    instructions: '1. Heat the oven.',
    prep_time_minutes: 15,
    cook_time_minutes: 45,
    servings: 10,
    difficulty: 'Easy',
    calories: 310,
    source_url: null,
  },
  raw_ingredient_lines: ['225 g plain flour'],
  image_urls: [],
  instructions_raw: '1. Heat the oven.',
}

function renderPhotoImport() {
  return render(
    <MemoryRouter initialEntries={['/add/import/photo']}>
      <RecipeImport mode="photo" />
    </MemoryRouter>
  )
}

describe('RecipeImport (photo mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    URL.createObjectURL = vi.fn(() => 'blob:recipe-photo')
    URL.revokeObjectURL = vi.fn()
  })

  it('shows the photo upload step with multi-file input', () => {
    renderPhotoImport()
    expect(screen.getByRole('heading', { name: 'Import from photos.' })).toBeInTheDocument()
    const input = screen.getByLabelText('Recipe photos')
    expect(input).toHaveAttribute('type', 'file')
    expect(input).toHaveAttribute('multiple')
    expect(screen.getByRole('button', { name: /Take photo/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Next: Preview/ })).toBeDisabled()
  })

  it('takes a photo in-app through the cropped camera guide and adds it to the selection', async () => {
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

    renderPhotoImport()
    await userEvent.click(screen.getByRole('button', { name: /Take photo/ }))
    expect(screen.getByRole('dialog', { name: 'Take a recipe photo' })).toBeInTheDocument()
    expect(document.querySelector('.h-camera-guide')).toBeInTheDocument()

    const video = document.querySelector('video') as HTMLVideoElement
    Object.defineProperty(video, 'srcObject', { writable: true, value: null })
    Object.defineProperty(video, 'videoWidth', { configurable: true, value: 1600 })
    Object.defineProperty(video, 'videoHeight', { configurable: true, value: 900 })
    fireEvent.loadedMetadata(video)

    const shutter = screen.getByRole('button', { name: 'Capture photo' })
    await waitFor(() => expect(shutter).toBeEnabled())
    await userEvent.click(shutter)

    expect(await screen.findByText('1 photo selected')).toBeInTheDocument()
    expect(screen.queryByRole('dialog', { name: 'Take a recipe photo' })).not.toBeInTheDocument()
    expect(stop).toHaveBeenCalled()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('uploads multiple photos and reviews the OCR preview', async () => {
    mockPost.mockResolvedValueOnce({ data: preview })
    renderPhotoImport()

    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [
      new File(['front'], 'front.jpg', { type: 'image/jpeg' }),
      new File(['back'], 'back.jpg', { type: 'image/jpeg' }),
    ])

    expect(screen.getByText('2 photos selected')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Next: Preview/ }))

    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1))
    const [url, body] = mockPost.mock.calls[0]
    expect(url).toBe('/recipes/import/photo')
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).getAll('files')).toHaveLength(2)
    expect(screen.getByRole('heading', { name: 'Review & edit.' })).toBeInTheDocument()
    expect(screen.getByDisplayValue('Lemon Drizzle Loaf')).toBeInTheDocument()
    expect(screen.getByText('Imported from photos')).toBeInTheDocument()
  })

  it('suggests a cropped cover when the model detects a food photo', async () => {
    const croppedPreview = {
      ...preview,
      cover_crops: [{ image_index: 0, left: 0.1, top: 0.2, right: 0.9, bottom: 0.8 }],
    }
    mockPost.mockResolvedValueOnce({ data: croppedPreview })
    mockPost.mockResolvedValueOnce({ data: { image_url: '/uploads/crop.jpg' } })
    mockPost.mockResolvedValueOnce({ data: { id: 43 } })

    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['cropped'], { type: 'image/jpeg' }))
    })
    class MockImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      naturalWidth = 200
      naturalHeight = 100
      width = 200
      height = 100
      set src(_value: string) {
        window.setTimeout(() => this.onload?.(), 0)
      }
    }
    vi.stubGlobal('Image', MockImage)

    renderPhotoImport()
    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [new File(['front'], 'front.jpg', { type: 'image/jpeg' })])
    await userEvent.click(screen.getByRole('button', { name: /Next: Preview/ }))

    expect(
      await screen.findByText(
        'We found a food photo on your upload and cropped it for the cover. Choose another if you prefer.'
      )
    ).toBeInTheDocument()
    expect(screen.getByText('1 cropped')).toBeInTheDocument()
    expect(screen.getByLabelText('Use cropped cover from photo 1 (selected)')).toBeInTheDocument()
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 20, 20, 160, 60, 0, 0, 160, 60)

    await userEvent.click(screen.getByRole('button', { name: /Import recipe/ }))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/recipes/43'))
    const uploadBody = mockPost.mock.calls[1][1] as FormData
    expect((uploadBody.get('file') as File).name).toBe('front-cover.jpg')

    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('falls back to the full upload when no food photo is detected', async () => {
    mockPost.mockResolvedValueOnce({ data: { ...preview, cover_crops: [] } })
    renderPhotoImport()

    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [new File(['front'], 'front.jpg', { type: 'image/jpeg' })])
    await userEvent.click(screen.getByRole('button', { name: /Next: Preview/ }))

    expect(
      await screen.findByText('No food photo was detected on the page, so the full upload is suggested as the cover.')
    ).toBeInTheDocument()
    expect(screen.getByText('1 full')).toBeInTheDocument()
    expect(screen.getByLabelText('Use photo 1 as cover (selected)')).toBeInTheDocument()
  })

  it('shows a clear message when the upload is rejected as too large', async () => {
    mockPost.mockRejectedValueOnce({ response: { status: 413, data: '' } })
    renderPhotoImport()

    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [new File(['front'], 'front.jpg', { type: 'image/jpeg' })])
    await userEvent.click(screen.getByRole('button', { name: /Next: Preview/ }))

    expect(
      await screen.findByText('Those photos are too large to upload together. Try fewer photos or smaller images.')
    ).toBeInTheDocument()
  })

  it('shows and lets the user edit auto-suggested tags before importing', async () => {
    const taggedPreview = {
      ...preview,
      recipe: { ...preview.recipe, tags: ['Baking', 'Vegetarian'] },
    }
    mockPost
      .mockResolvedValueOnce({ data: taggedPreview })
      .mockResolvedValueOnce({ data: { image_url: '/uploads/scan.jpg' } })
      .mockResolvedValueOnce({ data: { id: 44 } })
    renderPhotoImport()

    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [new File(['front'], 'front.jpg', { type: 'image/jpeg' })])
    await userEvent.click(screen.getByRole('button', { name: /Next: Preview/ }))

    expect(await screen.findByLabelText('Remove tag Baking')).toBeInTheDocument()
    expect(screen.getByLabelText('Remove tag Vegetarian')).toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Remove tag Vegetarian'))
    await userEvent.type(screen.getByLabelText('Add tag'), 'Dessert{Enter}')
    expect(screen.getByLabelText('Remove tag Dessert')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Import recipe/ }))
    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/recipes/44'))
    const confirmBody = mockPost.mock.calls[2][1]
    expect(confirmBody).toMatchObject({
      recipe: { tags: ['Baking', 'Dessert'] },
    })
  })

  it('uploads the selected photo as cover before confirming import', async () => {
    mockPost
      .mockResolvedValueOnce({ data: preview })
      .mockResolvedValueOnce({ data: { image_url: '/uploads/scan.jpg' } })
      .mockResolvedValueOnce({ data: { id: 42 } })
    renderPhotoImport()

    const input = screen.getByLabelText('Recipe photos') as HTMLInputElement
    await userEvent.upload(input, [new File(['front'], 'front.jpg', { type: 'image/jpeg' })])
    await userEvent.click(screen.getByRole('button', { name: /Next: Preview/ }))
    await screen.findByRole('heading', { name: 'Review & edit.' })

    await userEvent.click(screen.getByRole('button', { name: /Import recipe/ }))

    await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/recipes/42'))
    expect(mockPost).toHaveBeenCalledTimes(3)
    const [uploadUrl, uploadBody] = mockPost.mock.calls[1]
    expect(uploadUrl).toBe('/recipes/upload-image')
    expect((uploadBody as FormData).get('file')).toBeInstanceOf(File)
    const [confirmUrl, confirmBody] = mockPost.mock.calls[2]
    expect(confirmUrl).toBe('/recipes/import/confirm')
    expect(confirmBody).toMatchObject({
      cover_image_url: '/uploads/scan.jpg',
      recipe: { title: 'Lemon Drizzle Loaf', source_url: null },
    })
  })
})
