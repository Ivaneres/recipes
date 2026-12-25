import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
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
    expect(screen.getByRole('button', { name: /Next: Preview/ })).toBeDisabled()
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
