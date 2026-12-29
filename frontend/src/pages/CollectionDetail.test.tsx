import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import CollectionDetail from './CollectionDetail'
import type { Collection } from '../types/collection'
import type { Recipe } from '../types/recipe'

const mockPush = vi.fn()
const mockUpdateCollection = vi.fn()
const mockDeleteCollection = vi.fn()
const mockRemoveRecipe = vi.fn()
const mockAddRecipe = vi.fn()
const mockReorderCollection = vi.fn()
const mockRefresh = vi.fn()
const mockApiGet = vi.fn()
const mockApiPost = vi.fn()
const mockApiPut = vi.fn()
const mockApiDelete = vi.fn()

let collectionState: Collection | undefined
let loadingState = false
let errorState: string | null = null

vi.mock('../context/CollectionsContext', () => ({
  useCollections: () => ({
    loading: loadingState,
    error: errorState,
    refresh: mockRefresh,
    getCollection: (id: number) => (collectionState && collectionState.id === id ? collectionState : undefined),
    updateCollection: mockUpdateCollection,
    deleteCollection: mockDeleteCollection,
    removeRecipe: mockRemoveRecipe,
    addRecipe: mockAddRecipe,
    reorderCollection: mockReorderCollection,
  }),
}))

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockApiGet(...args),
    post: (...args: unknown[]) => mockApiPost(...args),
    put: (...args: unknown[]) => mockApiPut(...args),
    delete: (...args: unknown[]) => mockApiDelete(...args),
  },
}))

vi.mock('../components/ui/Toast', () => ({
  useToast: () => ({ push: mockPush }),
}))

const baseRecipe = (overrides: Partial<Recipe> = {}): Recipe => ({
  id: 1,
  title: 'Miso Salmon',
  cover_image: '/uploads/salmon.jpg',
  description: '<p>A quick dinner</p>',
  ingredients: [{ name: 'salmon', quantity: 2 }],
  instructions: '1. Cook.\n\n2. Serve.',
  prep_time_minutes: 10,
  cook_time_minutes: 15,
  servings: 2,
  difficulty: 'Easy',
  calories: 500,
  source_url: null,
  is_private: false,
  created_by: 1,
  tags: ['High protein'],
  rating_average: null,
  rating_count: 0,
  is_favorited: false,
  ...overrides,
})

const recipeOne = baseRecipe({ id: 1, title: 'Miso Salmon' })
const recipeTwo = baseRecipe({ id: 2, title: 'Harissa Beans', prep_time_minutes: 5, cook_time_minutes: 15 })
const recipeThree = baseRecipe({ id: 3, title: 'Brownies', prep_time_minutes: 15, cook_time_minutes: 25 })
const allRecipes = [recipeOne, recipeTwo, recipeThree]

function makeCollection(recipes: Recipe[] = [recipeOne, recipeTwo]): Collection {
  return {
    id: 1,
    name: 'Christmas dinner ideas',
    note: 'The shortlist for the big day.',
    recipes,
  }
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/collections/1']}>
      <Routes>
        <Route path="/collections/:id" element={<CollectionDetail />} />
        <Route path="/collections" element={<div>Collections index</div>} />
        <Route path="/recipes/:id/cook" element={<div>Cooking screen</div>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('CollectionDetail page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.scrollTo = vi.fn()
    collectionState = makeCollection()
    loadingState = false
    errorState = null
    mockApiGet.mockResolvedValue({ data: allRecipes })
    mockUpdateCollection.mockResolvedValue(collectionState)
    mockDeleteCollection.mockResolvedValue(undefined)
    mockRemoveRecipe.mockResolvedValue(undefined)
    mockAddRecipe.mockResolvedValue(undefined)
    mockReorderCollection.mockResolvedValue(undefined)
  })

  it('renders the hero, recipe grid and title-related controls', () => {
    renderDetail()
    expect(screen.getByRole('heading', { level: 1, name: 'Christmas dinner ideas' })).toBeInTheDocument()
    expect(screen.getByText('The shortlist for the big day.')).toBeInTheDocument()
    expect(screen.getByText('Collection · Yours to keep')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit collection name and note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete collection' })).toBeInTheDocument()

    // Recipe count + average time only; no total cooking stat and no group-wide cook action.
    expect(screen.getByText('Recipes')).toBeInTheDocument()
    expect(screen.getByText('Average time')).toBeInTheDocument()
    expect(screen.queryByText(/Total cooking/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cook the collection/i })).not.toBeInTheDocument()

    expect(screen.getByRole('heading', { name: 'In this collection' })).toBeInTheDocument()
    expect(screen.getByText(/Drag cards to reorder/)).toBeInTheDocument()
    expect(screen.getByTestId('collection-recipe-1')).toBeInTheDocument()
    expect(screen.getByTestId('collection-recipe-2')).toBeInTheDocument()
    expect(within(screen.getByTestId('collection-recipe-1')).getByText('Miso Salmon')).toBeInTheDocument()
    expect(within(screen.getByTestId('collection-recipe-1')).getByRole('button', { name: /Cook this|Resume cooking/ })).toBeInTheDocument()
    expect(within(screen.getByTestId('collection-recipe-1')).getByRole('button', { name: /Drag to reorder Miso Salmon/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add to collection/ })).not.toBeInTheDocument()
  })

  it('starts cooking an individual recipe and removes a recipe from the collection', async () => {
    renderDetail()
    const card = screen.getByTestId('collection-recipe-1')
    await userEvent.click(within(card).getByRole('button', { name: /Cook this|Resume cooking/ }))
    expect(await screen.findByText('Cooking screen')).toBeInTheDocument()
  })

  it('removes a recipe from the collection', async () => {
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Miso Salmon from Christmas dinner ideas' }))
    await waitFor(() => expect(mockRemoveRecipe).toHaveBeenCalledWith(1, 1))
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', message: 'Removed from “Christmas dinner ideas”' }))
  })

  it('edits the collection name and note from the title controls', async () => {
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Edit collection name and note' }))
    expect(screen.getByRole('heading', { name: 'Collection details.' })).toBeInTheDocument()
    const nameInput = screen.getByLabelText('Collection name')
    expect(nameInput).toHaveValue('Christmas dinner ideas')
    await userEvent.clear(nameInput)
    await userEvent.type(nameInput, 'Xmas dinner')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(mockUpdateCollection).toHaveBeenCalledWith(1, { name: 'Xmas dinner', note: 'The shortlist for the big day.' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Collection details.' })).not.toBeInTheDocument())
  })

  it('confirms deletion and navigates back to collections', async () => {
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Delete collection' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete “Christmas dinner ideas”?' })
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByText(/stay in your library — only the collection goes/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete collection' }))
    await waitFor(() => expect(mockDeleteCollection).toHaveBeenCalledWith(1))
    expect(await screen.findByText('Collections index')).toBeInTheDocument()
  })

  it('adds recipes through the searchable picker', async () => {
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Add recipes' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add recipes' })
    expect(await within(dialog).findByText('Brownies')).toBeInTheDocument()

    const search = within(dialog).getByLabelText('Search recipes to add')
    await userEvent.type(search, 'brown')
    expect(within(dialog).getByText('Brownies')).toBeInTheDocument()
    expect(within(dialog).queryByText('Miso Salmon')).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add Brownies to Christmas dinner ideas' }))
    await waitFor(() => expect(mockAddRecipe).toHaveBeenCalledWith(1, recipeThree))

    await userEvent.click(within(dialog).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('heading', { name: 'Add recipes' })).not.toBeInTheDocument()
  })

  it('reorders recipes with the drag handle using the keyboard', async () => {
    renderDetail()
    const handle = screen.getByRole('button', { name: /Drag to reorder Miso Salmon/ })
    handle.focus()
    await userEvent.keyboard('{ArrowRight}')
    await waitFor(() => expect(mockReorderCollection).toHaveBeenCalledWith(1, [2, 1]))
  })

  it('shows the empty state and opens the picker for an empty collection', async () => {
    collectionState = makeCollection([])
    renderDetail()
    expect(screen.getByText('This collection is waiting for its first recipe')).toBeInTheDocument()
    expect(screen.queryByTestId('collection-recipe-1')).not.toBeInTheDocument()
    await userEvent.click(screen.getAllByRole('button', { name: 'Add recipes' })[0])
    expect(await screen.findByRole('heading', { name: 'Add recipes' })).toBeInTheDocument()
  })

  it('shows not found for an unknown collection', () => {
    collectionState = undefined
    renderDetail()
    expect(screen.getByText('Collection not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All collections' })).toHaveAttribute('href', '/collections')
  })
})
