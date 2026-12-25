import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import RecipeList from './RecipeList'
import type { Recipe } from '../types/recipe'

const mockGet = vi.fn()
const mockToggleFavorite = vi.fn()
let authState: { user: { id: number; username: string; email: string; role: 'reader' | 'admin' } | null; isGuest: boolean } = {
  user: { id: 1, username: 'me', email: 'me@example.com', role: 'reader' },
  isGuest: false,
}

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
  },
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}))

vi.mock('../context/FavoritesContext', () => ({
  useFavorites: () => ({
    favorites: [],
    isFavorite: () => false,
    toggleFavorite: mockToggleFavorite,
  }),
}))

const baseRecipe = {
  cover_image: null,
  description: 'A cosy recipe.',
  ingredients: [{ name: 'salt', quantity: 1, unit: 'pinch' }],
  instructions: '1. Prep.\n\n2. Cook.\n\n3. Serve.',
  prep_time_minutes: 10,
  cook_time_minutes: 20,
  servings: 4,
  difficulty: 'Easy',
  calories: 320,
  source_url: null,
  is_private: false,
  tags: ['Dinner'],
  rating_average: null,
  rating_count: 0,
  is_favorited: false,
}

const recipes: Recipe[] = [
  { ...baseRecipe, id: 1, title: 'My Soup', created_by: 1 },
  { ...baseRecipe, id: 2, title: 'Their Soup', created_by: 2 },
]

function renderList() {
  return render(
    <MemoryRouter>
      <RecipeList />
    </MemoryRouter>
  )
}

describe('RecipeList ownership scope', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState = {
      user: { id: 1, username: 'me', email: 'me@example.com', role: 'reader' },
      isGuest: false,
    }
    mockGet.mockResolvedValue({ data: recipes })
  })

  it('switches between all recipes and only the signed-in user recipes', async () => {
    renderList()
    expect(await screen.findByTestId('recipe-card-1')).toBeInTheDocument()
    expect(screen.getByTestId('recipe-card-2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All recipes/ })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: /My recipes/ }))

    await waitFor(() => expect(screen.queryByTestId('recipe-card-2')).not.toBeInTheDocument())
    expect(screen.getByTestId('recipe-card-1')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your recipes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /My recipes/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('1 of 1 recipes')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /All recipes/ }))
    expect(await screen.findByTestId('recipe-card-2')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Find your next favourite' })).toBeInTheDocument()
  })

  it('shows an empty state with an add recipe action when the user owns none', async () => {
    mockGet.mockResolvedValue({ data: [recipes[1]] })
    renderList()
    await screen.findByTestId('recipe-card-2')

    await userEvent.click(screen.getByRole('button', { name: /My recipes/ }))

    expect(await screen.findByText('No recipes of your own yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add a recipe/ })).toHaveAttribute('href', '/add')
  })

  it('hides the ownership switch for guests', async () => {
    authState = {
      user: { id: 0, username: 'Guest', email: '', role: 'reader' },
      isGuest: true,
    }
    renderList()
    await screen.findByTestId('recipe-card-1')
    expect(screen.queryByRole('button', { name: /My recipes/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /All recipes/ })).not.toBeInTheDocument()
  })
})
