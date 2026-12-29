import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AddToCollectionSheet } from './AddToCollectionSheet'
import type { Collection } from '../../types/collection'
import type { Recipe } from '../../types/recipe'

const mockPush = vi.fn()
const mockAddRecipe = vi.fn()
const mockRemoveRecipe = vi.fn()
const mockCreateCollection = vi.fn()
const mockCloseAddSheet = vi.fn()

const recipe: Recipe = {
  id: 5,
  title: 'Brown Butter Brownies',
  cover_image: null,
  instructions: '1. Bake.',
  tags: ['Baking'],
}

let sheetRecipe: Recipe | null = recipe
let collectionsState: Collection[] = [
  { id: 1, name: 'Christmas dinner ideas', note: '', recipes: [] },
  { id: 2, name: 'Challenging bakes', note: '', recipes: [recipe] },
]

vi.mock('../../context/CollectionsContext', () => ({
  useCollections: () => ({
    addSheetRecipe: sheetRecipe,
    collections: collectionsState,
    loading: false,
    addRecipe: mockAddRecipe,
    removeRecipe: mockRemoveRecipe,
    createCollection: mockCreateCollection,
    closeAddSheet: mockCloseAddSheet,
  }),
}))

vi.mock('../ui/Toast', () => ({
  useToast: () => ({ push: mockPush }),
}))

function renderSheet() {
  return render(
    <MemoryRouter initialEntries={['/collections/1']}>
      <Routes>
        <Route path="/collections/1" element={<div>Current page</div>} />
        <Route path="/collections/:id" element={<div>Created collection page</div>} />
      </Routes>
      <AddToCollectionSheet />
    </MemoryRouter>
  )
}

describe('AddToCollectionSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sheetRecipe = recipe
    collectionsState = [
      { id: 1, name: 'Christmas dinner ideas', note: '', recipes: [] },
      { id: 2, name: 'Challenging bakes', note: '', recipes: [recipe] },
    ]
    mockAddRecipe.mockResolvedValue(undefined)
    mockRemoveRecipe.mockResolvedValue(undefined)
    mockCreateCollection.mockResolvedValue({ id: 9, name: 'New list', note: '', recipes: [] })
  })

  it('toggles membership for each collection', async () => {
    renderSheet()
    expect(screen.getByRole('heading', { name: 'Brown Butter Brownies' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Christmas dinner ideas/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /Challenging bakes/ })).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: /Christmas dinner ideas/ }))
    await waitFor(() => expect(mockAddRecipe).toHaveBeenCalledWith(1, recipe))
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ message: 'Added to “Christmas dinner ideas”' }))

    await userEvent.click(screen.getByRole('button', { name: /Challenging bakes/ }))
    await waitFor(() => expect(mockRemoveRecipe).toHaveBeenCalledWith(2, 5))
  })

  it('creates a new collection with the recipe and navigates to it', async () => {
    renderSheet()
    await userEvent.click(screen.getByRole('button', { name: /New collection with this recipe/ }))
    expect(screen.getByRole('heading', { name: 'Name your collection.' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Collection name'), 'New list')
    await userEvent.click(screen.getByRole('button', { name: 'Create collection & add recipe' }))

    await waitFor(() => expect(mockCreateCollection).toHaveBeenCalledWith({ name: 'New list', note: '' }))
    expect(mockAddRecipe).toHaveBeenCalledWith(9, recipe)
    expect(mockCloseAddSheet).toHaveBeenCalled()
    expect(await screen.findByText('Created collection page')).toBeInTheDocument()
  })
})
