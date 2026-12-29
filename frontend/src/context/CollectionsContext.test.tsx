import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { CollectionsProvider, useCollections } from './CollectionsContext'
import type { Recipe } from '../types/recipe'

const storage: Record<string, string> = {}
const localStorageMock = {
  getItem: (key: string) => storage[key] ?? null,
  setItem: (key: string, value: string) => {
    storage[key] = value
  },
  removeItem: (key: string) => {
    delete storage[key]
  },
  clear: () => {
    for (const k of Object.keys(storage)) delete storage[k]
  },
  get length() {
    return Object.keys(storage).length
  },
  key: (i: number) => Object.keys(storage)[i] ?? null,
}

const mockPush = vi.fn()
const mockApiGet = vi.fn()
const mockApiPost = vi.fn()
const mockApiPut = vi.fn()
const mockApiDelete = vi.fn()

let authState: {
  user: { id: number; username: string; email: string; role: 'reader' | 'admin' } | null
  isGuest: boolean
  isLoading: boolean
} = {
  user: { id: 0, username: 'Guest', email: '', role: 'reader' },
  isGuest: true,
  isLoading: false,
}

vi.mock('./AuthContext', () => ({
  useAuth: () => authState,
}))

vi.mock('../components/ui/Toast', () => ({
  useToast: () => ({ push: mockPush }),
}))

vi.mock('../services/api', () => ({
  default: {
    get: (...args: unknown[]) => mockApiGet(...args),
    post: (...args: unknown[]) => mockApiPost(...args),
    put: (...args: unknown[]) => mockApiPut(...args),
    delete: (...args: unknown[]) => mockApiDelete(...args),
  },
}))

const recipeOne: Recipe = {
  id: 1,
  title: 'Miso Salmon',
  cover_image: null,
  instructions: '1. Cook.',
  prep_time_minutes: 10,
  cook_time_minutes: 15,
  servings: 2,
  difficulty: 'Easy',
  tags: [],
}
const recipeTwo: Recipe = { ...recipeOne, id: 2, title: 'Harissa Beans' }

function wrapper({ children }: { children: ReactNode }) {
  return <CollectionsProvider>{children}</CollectionsProvider>
}

describe('CollectionsContext (guest)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(globalThis, { localStorage: localStorageMock })
    localStorageMock.clear()
    authState = {
      user: { id: 0, username: 'Guest', email: '', role: 'reader' },
      isGuest: true,
      isLoading: false,
    }
    mockApiGet.mockResolvedValue({ data: [] })
  })

  it('creates, updates, reorders and deletes guest collections in localStorage', async () => {
    const { result } = renderHook(() => useCollections(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.collections).toEqual([])

    let created: Awaited<ReturnType<typeof result.current.createCollection>>
    await act(async () => {
      created = await result.current.createCollection({ name: 'Chrismas dinner', note: ' Big day ' })
    })
    expect(created!.name).toBe('Chrismas dinner')
    expect(created!.note).toBe('Big day')
    expect(created!.id).toBeLessThan(0)
    expect(result.current.collections).toHaveLength(1)

    await expect(
      result.current.createCollection({ name: 'chrismas DINNER' })
    ).rejects.toThrow('You already have a collection with that name.')

    // Creating and adding in the same interaction (before a re-render) still works.
    let instant: Awaited<ReturnType<typeof result.current.createCollection>>
    await act(async () => {
      instant = await result.current.createCollection({ name: 'Instant list' })
      await result.current.addRecipe(instant.id, recipeOne)
    })
    expect(result.current.collections.find((c) => c.id === instant!.id)?.recipes.map((r) => r.id)).toEqual([1])

    await act(async () => {
      await result.current.deleteCollection(instant!.id)
    })

    await act(async () => {
      await result.current.addRecipe(created!.id, recipeOne)
      await result.current.addRecipe(created!.id, recipeTwo)
      await result.current.addRecipe(created!.id, recipeOne)
    })
    expect(result.current.collections[0].recipes.map((r) => r.id)).toEqual([1, 2])

    await act(async () => {
      await result.current.reorderCollection(created!.id, [2, 1])
    })
    expect(result.current.collections[0].recipes.map((r) => r.id)).toEqual([2, 1])
    expect(JSON.parse(localStorage.getItem('hearth.guestCollections') || '[]')[0].recipeIds).toEqual([2, 1])

    await act(async () => {
      await result.current.updateCollection(created!.id, { name: 'Christmas dinner ideas', note: 'Updated' })
    })
    expect(result.current.collections[0].name).toBe('Christmas dinner ideas')
    expect(result.current.collections[0].note).toBe('Updated')

    await act(async () => {
      await result.current.removeRecipe(created!.id, 2)
    })
    expect(result.current.collections[0].recipes.map((r) => r.id)).toEqual([1])

    act(() => {
      result.current.openAddSheet(recipeOne)
    })
    expect(result.current.addSheetRecipe?.id).toBe(1)
    act(() => {
      result.current.closeAddSheet()
    })
    expect(result.current.addSheetRecipe).toBeNull()

    await act(async () => {
      await result.current.deleteCollection(created!.id)
    })
    expect(result.current.collections).toEqual([])
    expect(JSON.parse(localStorage.getItem('hearth.guestCollections') || '[]')).toEqual([])
  })

  it('hydrates guest collections from stored recipe ids on load', async () => {
    localStorage.setItem(
      'hearth.guestCollections',
      JSON.stringify([{ id: -5, name: 'Saved shelf', note: '', recipeIds: [2, 999] }])
    )
    mockApiGet.mockResolvedValue({ data: [recipeOne, recipeTwo] })
    const { result } = renderHook(() => useCollections(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.collections).toHaveLength(1)
    expect(result.current.collections[0].recipes.map((r) => r.id)).toEqual([2])
  })
})

describe('CollectionsContext (migration on sign in)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(globalThis, { localStorage: localStorageMock })
    localStorageMock.clear()
    authState = {
      user: { id: 1, username: 'ivan', email: 'ivan@example.com', role: 'reader' },
      isGuest: false,
      isLoading: false,
    }
  })

  it('migrates guest collections to the server and clears local guest data', async () => {
    localStorage.setItem(
      'hearth.guestCollections',
      JSON.stringify([{ id: -1, name: 'Holiday bakes', note: 'Make ahead', recipeIds: [1] }])
    )
    const created = { id: 10, name: 'Holiday bakes', note: 'Make ahead', recipes: [] }
    const withRecipe = { ...created, recipes: [recipeOne] }
    mockApiGet
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValueOnce({ data: [withRecipe] })
    mockApiPost
      .mockResolvedValueOnce({ data: created })
      .mockResolvedValueOnce({ data: withRecipe })

    const { result } = renderHook(() => useCollections(), { wrapper })
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(mockApiPost).toHaveBeenCalledWith('/collections', { name: 'Holiday bakes', note: 'Make ahead' })
    expect(mockApiPost).toHaveBeenCalledWith('/collections/10/recipes/1')
    expect(result.current.collections[0].id).toBe(10)
    expect(result.current.collections[0].recipes.map((r) => r.id)).toEqual([1])
    expect(JSON.parse(localStorage.getItem('hearth.guestCollections') || '[]')).toEqual([])
  })
})
