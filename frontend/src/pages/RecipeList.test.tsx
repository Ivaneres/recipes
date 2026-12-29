import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import RecipeList from './RecipeList'
import type { Recipe } from '../types/recipe'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockToggleFavorite = vi.fn()
const mockOpenAddSheet = vi.fn()
let authState: { user: { id: number; username: string; email: string; role: 'reader' | 'admin' } | null; isGuest: boolean } = {
  user: { id: 1, username: 'me', email: 'me@example.com', role: 'reader' },
  isGuest: false,
}
let favoritesState: Recipe[] = []

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}))

vi.mock('../context/AuthContext', () => ({
  useAuth: () => authState,
}))

vi.mock('../context/FavoritesContext', () => ({
  useFavorites: () => ({
    favorites: favoritesState,
    isFavorite: (id: number) => favoritesState.some((recipe) => recipe.id === id),
    toggleFavorite: mockToggleFavorite,
    loading: false,
  }),
}))

vi.mock('../context/CollectionsContext', () => ({
  useCollections: () => ({
    openAddSheet: mockOpenAddSheet,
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

function renderList(initialEntries: string[] = ['/recipes']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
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
    favoritesState = []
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

  it('keeps recipe tiles focused on opening the recipe with tags and time in the footer', async () => {
    renderList()
    const card = await screen.findByTestId('recipe-card-1')
    const cardQueries = within(card)
    expect(cardQueries.getByText('30 min')).toBeInTheDocument()
    expect(cardQueries.getByText('Dinner')).toBeInTheDocument()
    expect(cardQueries.queryByRole('button', { name: /Cook this|Start cooking|Resume cooking/ })).not.toBeInTheDocument()
    expect(cardQueries.queryByRole('link', { name: 'Details' })).not.toBeInTheDocument()
    expect(cardQueries.getAllByRole('link', { name: 'My Soup' }).length).toBeGreaterThan(0)
  })

  it('caps tile tags at three and shows an overflow count', async () => {
    mockGet.mockResolvedValue({
      data: [{ ...recipes[0], tags: ['Dinner', 'Weeknight', 'Under 30', 'Vegetarian', 'Pasta', 'Italian'] }],
    })
    renderList()
    const card = await screen.findByTestId('recipe-card-1')
    const cardQueries = within(card)
    expect(cardQueries.getByText('Dinner')).toBeInTheDocument()
    expect(cardQueries.getByText('Weeknight')).toBeInTheDocument()
    expect(cardQueries.getByText('Under 30')).toBeInTheDocument()
    expect(cardQueries.queryByText('Vegetarian')).not.toBeInTheDocument()
    expect(cardQueries.queryByText('Pasta')).not.toBeInTheDocument()
    expect(cardQueries.queryByText('Italian')).not.toBeInTheDocument()
    expect(cardQueries.getByLabelText('3 more tags: Vegetarian, Pasta, Italian')).toHaveTextContent('+3')
  })

  it('shows an empty state with an add recipe action when the user owns none', async () => {
    mockGet.mockResolvedValue({ data: [recipes[1]] })
    renderList()
    await screen.findByTestId('recipe-card-2')

    await userEvent.click(screen.getByRole('button', { name: /My recipes/ }))

    expect(await screen.findByText('No recipes of your own yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Add a recipe/ })).toHaveAttribute('href', '/add')
  })

  it('auto-tags only the user untagged recipes while in My recipes mode', async () => {
    const ownUntagged: Recipe = { ...baseRecipe, id: 3, title: 'Untagged Soup', created_by: 1, tags: [] }
    const otherUntagged: Recipe = { ...baseRecipe, id: 4, title: 'Their Untagged', created_by: 2, tags: [] }
    mockGet.mockResolvedValue({ data: [...recipes, ownUntagged, otherUntagged] })
    mockPost.mockResolvedValueOnce({
      data: { ...ownUntagged, tags: ['Vegetarian', 'Soup', 'Under 30'] },
    })
    renderList()
    await screen.findByTestId('recipe-card-3')

    expect(screen.queryByRole('button', { name: /Auto-tag/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /My recipes/ }))

    const button = await screen.findByRole('button', { name: 'Auto-tag 1 untagged' })
    await userEvent.click(button)

    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/recipes/3/retag'))
    expect(mockPost).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Tagged 1 untagged recipe.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: /Auto-tag/ })).not.toBeInTheDocument())
  })

  it('shows inline progress and keeps failed recipes available to retry', async () => {
    const first: Recipe = { ...baseRecipe, id: 3, title: 'First Soup', created_by: 1, tags: [] }
    const second: Recipe = { ...baseRecipe, id: 4, title: 'Second Soup', created_by: 1, tags: [] }
    mockGet.mockResolvedValue({ data: [first, second] })
    mockPost.mockRejectedValueOnce({ response: { status: 502, data: { detail: 'Tagging is having a moment.' } } })
    renderList()
    await screen.findByTestId('recipe-card-3')
    await userEvent.click(screen.getByRole('button', { name: /My recipes/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Auto-tag 2 untagged' }))

    expect(await screen.findByText(/Tagging is having a moment/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Auto-tag 2 untagged' })).toBeInTheDocument()
  })

  it('shows Your favourites as a selector view with only saved recipes', async () => {
    favoritesState = [recipes[1]]
    renderList()
    await screen.findByTestId('recipe-card-1')

    await userEvent.click(screen.getByRole('button', { name: /Your favourites/ }))

    await waitFor(() => expect(screen.queryByTestId('recipe-card-1')).not.toBeInTheDocument())
    expect(screen.getByTestId('recipe-card-2')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your favourites' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Your favourites/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('1 of 1 recipes')).toBeInTheDocument()
  })

  it('shows an empty favourites state with a browse action', async () => {
    renderList(['/recipes?view=favourites'])
    expect(await screen.findByText('No favourites yet')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Browse all recipes/ }))
    expect(await screen.findByTestId('recipe-card-1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All recipes/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('keeps the featured pick stable while tagging and rotates it on request', async () => {
    const first: Recipe = {
      ...baseRecipe,
      id: 5,
      title: 'First Soup',
      created_by: 1,
      cover_image: '/first.jpg',
      tags: ['Dinner', 'Weeknight', 'Under 30'],
    };
    const second: Recipe = {
      ...baseRecipe,
      id: 6,
      title: 'Second Soup',
      created_by: 1,
      cover_image: '/second.jpg',
      tags: ['Dinner', 'Weeknight', 'Under 30'],
    };
    const untagged: Recipe = {
      ...baseRecipe,
      id: 7,
      title: 'Untagged Soup',
      created_by: 1,
      cover_image: '/third.jpg',
      tags: [],
    };
    mockGet.mockResolvedValue({ data: [first, second, untagged] })
    mockPost.mockResolvedValueOnce({
      data: { ...untagged, tags: ['Dinner', 'Weeknight', 'Under 30'] },
    })
    renderList()
    await screen.findByTestId('recipe-card-5')
    await userEvent.click(screen.getByRole('button', { name: /My recipes/ }))

    const featuredTitle = () => document.getElementById('featured-title')?.textContent ?? ''
    const before = featuredTitle()
    expect(before).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: 'Show another featured recipe' }))
    const afterRotate = featuredTitle()
    expect(afterRotate).toBeTruthy()
    expect(afterRotate).not.toBe(before)

    await userEvent.click(await screen.findByRole('button', { name: 'Auto-tag 1 untagged' }))
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/recipes/7/retag'))
    expect(featuredTitle()).toBe(afterRotate)
  })

  it('shows favourites but hides My recipes for guests', async () => {
    authState = {
      user: { id: 0, username: 'Guest', email: '', role: 'reader' },
      isGuest: true,
    }
    renderList()
    await screen.findByTestId('recipe-card-1')
    expect(screen.queryByRole('button', { name: /My recipes/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All recipes/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Your favourites/ })).toBeInTheDocument()
  })
})
