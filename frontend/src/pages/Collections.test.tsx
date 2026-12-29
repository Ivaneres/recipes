import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Collections from './Collections'
import type { Collection } from '../types/collection'
import type { Recipe } from '../types/recipe'

const mockPush = vi.fn()
const mockCreateCollection = vi.fn()
const mockRefresh = vi.fn()

let collectionsState: Collection[] = []
let loadingState = false
let errorState: string | null = null

vi.mock('../context/CollectionsContext', () => ({
  useCollections: () => ({
    collections: collectionsState,
    loading: loadingState,
    error: errorState,
    refresh: mockRefresh,
    createCollection: mockCreateCollection,
  }),
}))

vi.mock('../components/ui/Toast', () => ({
  useToast: () => ({ push: mockPush }),
}))

const baseRecipe: Recipe = {
  id: 1,
  title: 'Miso Salmon',
  cover_image: '/uploads/salmon.jpg',
  description: '<p>A quick dinner</p>',
  instructions: '1. Cook.',
  prep_time_minutes: 10,
  cook_time_minutes: 15,
  servings: 2,
  difficulty: 'Easy',
  tags: ['High protein'],
}

const collections: Collection[] = [
  {
    id: 1,
    name: 'Christmas dinner ideas',
    note: 'The shortlist for the big day.',
    recipes: [
      { ...baseRecipe, id: 1, title: 'Miso Salmon' },
      { ...baseRecipe, id: 2, title: 'Harissa Beans' },
    ],
  },
  {
    id: 2,
    name: 'Bakes',
    note: '',
    recipes: [],
  },
]

function renderCollections() {
  return render(
    <MemoryRouter>
      <Collections />
    </MemoryRouter>
  )
}

describe('Collections page', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    collectionsState = []
    loadingState = false
    errorState = null
  })

  it('shows the empty state without starter collections and can open the create form', async () => {
    renderCollections()
    expect(screen.getByRole('heading', { name: 'Recipe collections' })).toBeInTheDocument()
    expect(screen.getByText('No collections yet')).toBeInTheDocument()
    expect(screen.getByText(/Collections are yours/)).toBeInTheDocument()

    // Top action + empty state action, no pre-made template buttons.
    const newButtons = screen.getAllByRole('button', { name: /New collection/ })
    expect(newButtons).toHaveLength(2)
    expect(screen.queryByRole('button', { name: /Christmas dinner ideas/ })).not.toBeInTheDocument()

    await userEvent.click(newButtons[0])
    expect(screen.getByRole('heading', { name: 'Name your collection.' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Collection name'), 'Weekend projects')
    await userEvent.type(screen.getByLabelText(/Note/), 'Slow cooking')
    mockCreateCollection.mockResolvedValueOnce({
      id: 7,
      name: 'Weekend projects',
      note: 'Slow cooking',
      recipes: [],
    })
    await userEvent.click(screen.getByRole('button', { name: 'Create collection' }))

    await waitFor(() => expect(mockCreateCollection).toHaveBeenCalledWith({ name: 'Weekend projects', note: 'Slow cooking' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Name your collection.' })).not.toBeInTheDocument())
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ kind: 'success', title: 'Collection created' }))
  })

  it('shows validation errors from creating a collection inside the modal', async () => {
    renderCollections()
    await userEvent.click(screen.getAllByRole('button', { name: /New collection/ })[0])
    await userEvent.type(screen.getByLabelText('Collection name'), 'Christmas dinner ideas')
    mockCreateCollection.mockRejectedValueOnce(new Error('You already have a collection with that name.'))
    await userEvent.click(screen.getByRole('button', { name: 'Create collection' }))

    expect(await screen.findByText('You already have a collection with that name.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Name your collection.' })).toBeInTheDocument()
  })

  it('renders collection cards with covers, counts and average time', () => {
    collectionsState = collections
    renderCollections()

    expect(screen.getByRole('link', { name: 'Open collection Christmas dinner ideas' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Christmas dinner ideas' })).toHaveAttribute('href', '/collections/1')
    expect(screen.getByText('The shortlist for the big day.')).toBeInTheDocument()
    expect(screen.getByText('2 recipes')).toBeInTheDocument()
    expect(screen.getByText('25 min avg')).toBeInTheDocument()

    expect(screen.getByText('Bakes')).toBeInTheDocument()
    expect(screen.getByText('No note yet — add one when you edit this collection.')).toBeInTheDocument()
    expect(screen.getByText('Empty collection')).toBeInTheDocument()
  })

  it('shows an error state with retry when loading fails', async () => {
    errorState = 'Could not load collections. Check your connection and try again.'
    renderCollections()
    expect(screen.getByText('Could not load collections')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(mockRefresh).toHaveBeenCalled()
  })
})
