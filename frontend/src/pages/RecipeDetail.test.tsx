import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import RecipeDetail from './RecipeDetail'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPut = vi.fn()
const mockDelete = vi.fn()
const mockPush = vi.fn()
const mockOpenAddSheet = vi.fn()

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    put: (...args: unknown[]) => mockPut(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, username: 'owner', email: 'o@example.com', role: 'reader' },
    isAdmin: false,
    isGuest: false,
  }),
}))

vi.mock('../context/FavoritesContext', () => ({
  useFavorites: () => ({
    isFavorite: () => false,
    toggleFavorite: vi.fn(),
  }),
}))

vi.mock('../context/CollectionsContext', () => ({
  useCollections: () => ({
    openAddSheet: mockOpenAddSheet,
  }),
}))

vi.mock('../components/ui/Toast', () => ({
  useToast: () => ({ push: mockPush }),
}))

vi.mock('../components/AdminFeatures', () => ({
  default: () => null,
  RecipeInteractions: () => null,
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    useParams: () => ({ id: '1' }),
  }
})

const baseRecipe = {
  id: 1,
  title: 'Lentil Soup',
  cover_image: null,
  description: 'A cosy soup.',
  ingredients: [{ name: 'lentils', quantity: 200, unit: 'g' }],
  instructions: '1. Simmer the lentils.',
  prep_time_minutes: 10,
  cook_time_minutes: 25,
  servings: 4,
  difficulty: 'Easy',
  calories: 320,
  source_url: null,
  is_private: false,
  created_by: 1,
  author_username: 'owner',
  tags: ['Vegetarian', 'Soup'],
  rating_average: null,
  rating_count: 0,
  is_favorited: false,
}

function renderDetail() {
  return render(
    <MemoryRouter>
      <RecipeDetail />
    </MemoryRouter>
  )
}

describe('RecipeDetail tags', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
  })

  it('lets the recipe owner re-tag with AI', async () => {
    mockGet.mockResolvedValueOnce({ data: baseRecipe })
    mockPost.mockResolvedValueOnce({
      data: { ...baseRecipe, tags: ['High protein', 'One pot', 'Dinner'] },
    })
    renderDetail()

    expect(await screen.findByText('Lentil Soup')).toBeInTheDocument()
    expect(screen.getByText('By')).toBeInTheDocument()
    expect(screen.getByText('owner')).toBeInTheDocument()
    expect(screen.getAllByText('Vegetarian').length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Re-tag recipe with AI' }))

    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/recipes/1/retag'))
    await waitFor(() => expect(screen.getAllByText('High protein').length).toBeGreaterThan(0))
    expect(screen.getByText('One pot')).toBeInTheDocument()
    expect(screen.queryByText('Vegetarian')).not.toBeInTheDocument()
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'success', title: 'Tags updated' })
    )
  })

  it('lets the recipe owner remove a tag directly from the recipe page', async () => {
    mockGet.mockResolvedValueOnce({ data: baseRecipe })
    mockPut.mockResolvedValueOnce({ data: { ...baseRecipe, tags: ['Soup'] } })
    renderDetail()

    expect(await screen.findByText('Lentil Soup')).toBeInTheDocument()
    const removeButton = screen.getByRole('button', { name: 'Remove tag Vegetarian' })
    await userEvent.click(removeButton)

    await waitFor(() => {
      expect(mockPut).toHaveBeenCalledWith('/recipes/1', { tags: ['Soup'] })
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove tag Vegetarian' })).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Remove tag Soup' })).toBeInTheDocument()
  })

  it('shows an error toast and keeps tags if removal fails', async () => {
    mockGet.mockResolvedValueOnce({ data: baseRecipe })
    mockPut.mockRejectedValueOnce({ response: { data: { detail: 'Could not save' } } })
    renderDetail()

    expect(await screen.findByText('Lentil Soup')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove tag Soup' }))

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'error',
          title: 'Could not remove tag',
          message: 'Could not save',
        })
      )
    })
    expect(screen.getByRole('button', { name: 'Remove tag Soup' })).toBeInTheDocument()
  })
})
