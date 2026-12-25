import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import RecipeEdit from './RecipeEdit'
import { ToastProvider } from '../components/ui/Toast'

const mockGet = vi.fn()
const mockPost = vi.fn()
const mockPut = vi.fn()
const mockNavigate = vi.fn()

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    put: (...args: unknown[]) => mockPut(...args),
  },
}))

const mockUseAuth = vi.fn()
vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom')
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  }
})

vi.mock('../components/RichTextEditor', () => ({
  default: ({
    content,
    onChange,
    placeholder,
  }: {
    content: string
    onChange: (v: string) => void
    placeholder?: string
  }) => (
    <textarea
      data-testid={`richtext-${placeholder?.replace(/\s/g, '-').slice(0, 20) ?? 'editor'}`}
      value={content}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  ),
}))

const defaultRecipe = {
  id: 1,
  title: 'Existing Recipe',
  description: '<p>Existing description</p>',
  ingredients: [{ name: 'Flour', quantity: 200, unit: 'g' }],
  instructions: '<p>Mix and bake</p>',
  prep_time_minutes: 15,
  cook_time_minutes: 30,
  servings: 4,
  difficulty: 'Medium',
  calories: 410,
  source_url: 'https://example.com/recipe',
  tags: ['dessert'],
  is_private: false,
  cover_image: null,
  created_by: 1,
}

function renderCreate() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/add/manual']}>
        <Routes>
          <Route path="/add/manual" element={<RecipeEdit />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  )
}

function renderEdit(recipeId: string, recipe?: object) {
  mockGet.mockResolvedValueOnce({ data: recipe ?? defaultRecipe })
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[`/recipes/${recipeId}/edit`]}>
        <Routes>
          <Route path="/recipes/:id/edit" element={<RecipeEdit />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  )
}

describe('RecipeEdit (create)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({
      user: { id: 1, username: 'admin', email: 'a@b.com', role: 'admin' },
      isAdmin: true,
      isGuest: false,
    })
  })

  it('renders the Hearth create form', () => {
    renderCreate()
    expect(screen.getByRole('heading', { name: 'Create a recipe.' })).toBeInTheDocument()
    expect(screen.getByTestId('recipe-title')).toHaveAttribute('placeholder', 'Enter recipe title')
    expect(screen.getByRole('button', { name: 'Create recipe' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to recipes' })).toBeInTheDocument()
  })

  it('suggests tags with AI from the current form content', async () => {
    mockPost.mockResolvedValueOnce({ data: { tags: ['Baking', 'Vegetarian'] } })
    renderCreate()
    await userEvent.type(screen.getByTestId('recipe-title'), 'Lemon Cake')
    await userEvent.click(screen.getByRole('button', { name: /Suggest tags/ }))
    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/recipes/suggest-tags',
        expect.objectContaining({ title: 'Lemon Cake', ingredients: [] })
      )
    })
    expect(await screen.findByLabelText('Remove tag Baking')).toBeInTheDocument()
    expect(screen.getByLabelText('Remove tag Vegetarian')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Re-tag with AI' })).toBeInTheDocument()
  })

  it('submits a new recipe and navigates to /recipes', async () => {
    mockPost.mockResolvedValueOnce({})
    renderCreate()
    await userEvent.type(screen.getByTestId('recipe-title'), 'My New Recipe')
    await userEvent.click(screen.getByTestId('recipe-submit'))
    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/recipes',
        expect.objectContaining({
          title: 'My New Recipe',
          ingredients: [],
          tags: [],
          is_private: false,
          difficulty: null,
          calories: null,
        })
      )
      expect(mockNavigate).toHaveBeenCalledWith('/recipes')
    })
  })

  it('sends optional fields including difficulty and calories', async () => {
    mockPost.mockResolvedValueOnce({})
    renderCreate()
    await userEvent.type(screen.getByTestId('recipe-title'), 'Pasta')
    await userEvent.type(screen.getByLabelText('Prep (min)'), '10')
    await userEvent.type(screen.getByLabelText('Cook (min)'), '20')
    await userEvent.type(screen.getByLabelText('Servings'), '2')
    await userEvent.selectOptions(screen.getByLabelText('Difficulty'), 'Easy')
    await userEvent.type(screen.getByLabelText('Calories (per serving)'), '520')
    await userEvent.type(screen.getByLabelText('Source URL'), 'https://food.com/pasta')
    await userEvent.click(screen.getByRole('checkbox', { name: /private/ }))
    await userEvent.click(screen.getByTestId('recipe-submit'))
    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/recipes',
        expect.objectContaining({
          title: 'Pasta',
          prep_time_minutes: 10,
          cook_time_minutes: 20,
          servings: 2,
          difficulty: 'Easy',
          calories: 520,
          source_url: 'https://food.com/pasta',
          is_private: true,
        })
      )
    })
  })

  it('can add an ingredient and include it in the payload', async () => {
    mockPost.mockResolvedValueOnce({})
    renderCreate()
    await userEvent.type(screen.getByTestId('recipe-title'), 'Soup')
    await userEvent.click(screen.getByTestId('add-ingredient'))
    await userEvent.type(screen.getByLabelText('Ingredient 1 name'), 'Carrots')
    await userEvent.click(screen.getByTestId('recipe-submit'))
    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith(
        '/recipes',
        expect.objectContaining({
          ingredients: [{ name: 'Carrots', quantity: undefined, unit: '' }],
        })
      )
    })
  })

  it('shows an error when create fails', async () => {
    mockPost.mockRejectedValueOnce({ response: { data: { detail: 'Title already exists' } } })
    renderCreate()
    await userEvent.type(screen.getByTestId('recipe-title'), 'Duplicate')
    await userEvent.click(screen.getByTestId('recipe-submit'))
    await waitFor(() => {
      expect(screen.getByText('Title already exists')).toBeInTheDocument()
    })
    expect(mockNavigate).not.toHaveBeenCalled()
  })

  it('Cancel navigates back to /recipes', async () => {
    renderCreate()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(mockNavigate).toHaveBeenCalledWith('/recipes')
  })
})

describe('RecipeEdit (edit)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({
      user: { id: 1, username: 'admin', email: 'a@b.com', role: 'admin' },
      isAdmin: true,
      isGuest: false,
    })
  })

  it('fetches a recipe and pre-fills the edit form', async () => {
    renderEdit('1')
    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/recipes/1')
    })
    expect(screen.getByRole('heading', { name: 'Edit recipe.' })).toBeInTheDocument()
    expect(screen.getByTestId('recipe-title')).toHaveValue('Existing Recipe')
    expect(screen.getByLabelText('Difficulty')).toHaveValue('Medium')
    expect(screen.getByLabelText('Calories (per serving)')).toHaveValue(410)
    expect(screen.getByDisplayValue('https://example.com/recipe')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
  })

  it('submits updated recipe and navigates to the recipe', async () => {
    renderEdit('1')
    await waitFor(() => {
      expect(screen.getByTestId('recipe-title')).toHaveValue('Existing Recipe')
    })
    await userEvent.clear(screen.getByTestId('recipe-title'))
    await userEvent.type(screen.getByTestId('recipe-title'), 'Updated Title')
    await userEvent.click(screen.getByTestId('recipe-submit'))
    await waitFor(() => {
      expect(mockPut).toHaveBeenCalledWith(
        '/recipes/1',
        expect.objectContaining({ title: 'Updated Title' })
      )
      expect(mockNavigate).toHaveBeenCalledWith('/recipes/1')
    })
  })

  it('shows an error when fetch fails', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network error'))
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/recipes/99/edit']}>
          <Routes>
            <Route path="/recipes/:id/edit" element={<RecipeEdit />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    )
    await waitFor(() => {
      expect(screen.getByText('Failed to load recipe')).toBeInTheDocument()
    })
  })
})

describe('RecipeEdit (non-admin)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockUseAuth.mockReturnValue({
      user: { id: 1, username: 'reader', email: 'r@b.com', role: 'reader' },
      isAdmin: false,
      isGuest: false,
    })
  })

  it('still allows a reader to create their own recipe', () => {
    renderCreate()
    expect(screen.getByRole('heading', { name: 'Create a recipe.' })).toBeInTheDocument()
    expect(screen.getByTestId('recipe-title')).toBeInTheDocument()
  })
})
