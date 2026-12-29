/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from '../components/ui/Toast';
import { apiErrorDetail } from '../utils/apiError';
import type { Recipe } from '../types/recipe';
import type { Collection } from '../types/collection';

const GUEST_KEY = 'hearth.guestCollections';

interface GuestCollectionRecord {
  id: number;
  name: string;
  note: string;
  recipeIds: number[];
}

export interface CollectionInput {
  name: string;
  note?: string;
}

interface CollectionsContextValue {
  collections: Collection[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  getCollection: (id: number) => Collection | undefined;
  createCollection: (input: CollectionInput) => Promise<Collection>;
  updateCollection: (id: number, input: Partial<CollectionInput>) => Promise<Collection>;
  deleteCollection: (id: number) => Promise<void>;
  addRecipe: (collectionId: number, recipe: Recipe) => Promise<void>;
  removeRecipe: (collectionId: number, recipeId: number) => Promise<void>;
  reorderCollection: (collectionId: number, recipeIds: number[]) => Promise<void>;
  addSheetRecipe: Recipe | null;
  openAddSheet: (recipe: Recipe) => void;
  closeAddSheet: () => void;
}

function readGuestCollections(): GuestCollectionRecord[] {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          !!item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'number'
      )
      .map((item) => ({
        id: item.id as number,
        name: typeof item.name === 'string' ? item.name : '',
        note: typeof item.note === 'string' ? item.note : '',
        recipeIds: Array.isArray(item.recipeIds)
          ? (item.recipeIds as unknown[]).filter((id): id is number => typeof id === 'number')
          : [],
      }))
      .filter((item) => item.name.trim().length > 0);
  } catch {
    return [];
  }
}

function writeGuestCollections(items: GuestCollectionRecord[]) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(items));
  } catch {
    /* storage unavailable — guest collections stay in memory for this session */
  }
}

function duplicateNameError(collections: { id: number; name: string }[], name: string, excludeId?: number) {
  const needle = name.trim().toLowerCase();
  return collections.some(
    (collection) => collection.id !== excludeId && collection.name.trim().toLowerCase() === needle
  );
}

const CollectionsContext = createContext<CollectionsContextValue | undefined>(undefined);

export function CollectionsProvider({ children }: { children: ReactNode }) {
  const { user, isGuest, isLoading } = useAuth();
  const { push } = useToast();
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addSheetRecipe, setAddSheetRecipe] = useState<Recipe | null>(null);

  const migrateGuestCollections = useCallback(async (server: Collection[]): Promise<{
    collections: Collection[];
    migrated: boolean;
  }> => {
    const guest = readGuestCollections();
    if (!guest.length) return { collections: server, migrated: true };

    let working = [...server];
    let allOk = true;
    const findByName = (name: string) =>
      working.find((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase());

    for (const item of guest) {
      try {
        let target = findByName(item.name);
        if (!target) {
          try {
            const created = (await api.post<Collection>('/collections', {
              name: item.name,
              note: item.note,
            })).data;
            working = [created, ...working];
            target = created;
          } catch (err) {
            const status = (err as { response?: { status?: number } } | null)?.response?.status;
            if (status === 409) {
              working = (await api.get<Collection[]>('/collections')).data;
              target = findByName(item.name);
            } else {
              throw err;
            }
          }
        }
        if (!target) throw new Error('Could not find collection to migrate');

        for (const recipeId of item.recipeIds) {
          if (target.recipes.some((recipe) => recipe.id === recipeId)) continue;
          try {
            const updated = (await api.post<Collection>(
              `/collections/${target.id}/recipes/${recipeId}`
            )).data;
            target.recipes = updated.recipes;
          } catch (err) {
            const status = (err as { response?: { status?: number } } | null)?.response?.status;
            // Recipe no longer visible/exists — leave it out of the migrated collection.
            if (status !== 404) throw err;
          }
        }
      } catch (err) {
        allOk = false;
        console.error('Could not migrate guest collection:', err);
      }
    }

    if (allOk) writeGuestCollections([]);
    const refreshed = (await api.get<Collection[]>('/collections')).data;
    return { collections: refreshed, migrated: allOk };
  }, []);

  const load = useCallback(async (): Promise<Collection[]> => {
    if (!user) return [];

    if (isGuest) {
      const guest = readGuestCollections();
      if (!guest.length) return [];
      const recipesRes = await api.get<Recipe[]>('/recipes');
      const byId = new Map(recipesRes.data.map((recipe) => [recipe.id, recipe]));
      return guest.map((item) => ({
        id: item.id,
        name: item.name,
        note: item.note,
        recipes: item.recipeIds
          .map((id) => byId.get(id))
          .filter((recipe): recipe is Recipe => recipe !== undefined),
      }));
    }

    const server = (await api.get<Collection[]>('/collections')).data;
    if (readGuestCollections().length) {
      const result = await migrateGuestCollections(server);
      if (!result.migrated) {
        push({
          kind: 'error',
          title: 'Some collections could not sync',
          message: 'Your saved device collections are still here — we will try again next time.',
        });
      }
      return result.collections;
    }
    return server;
  }, [isGuest, migrateGuestCollections, push, user]);

  useEffect(() => {
    if (isLoading || !user) return;
    let canceled = false;
    setLoading(true);
    setError(null);
    load()
      .then((list) => {
        if (!canceled) setCollections(list);
      })
      .catch((err) => {
        console.error('Could not load collections:', err);
        if (!canceled) {
          setCollections([]);
          setError(apiErrorDetail(err, 'Could not load collections. Check your connection and try again.'));
        }
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [isLoading, user, load]);

  const refresh = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      setCollections(await load());
    } catch (err) {
      console.error('Could not refresh collections:', err);
      setError(apiErrorDetail(err, 'Could not load collections. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }, [load]);

  const getCollection = useCallback(
    (id: number) => collections.find((collection) => collection.id === id),
    [collections]
  );

  const createCollection = useCallback(
    async (input: CollectionInput): Promise<Collection> => {
      const name = input.name.trim();
      const note = (input.note ?? '').trim();
      if (!name) throw new Error('Give your collection a name.');
      if (duplicateNameError(collections, name)) {
        throw new Error('You already have a collection with that name.');
      }

      if (isGuest) {
        const guest = readGuestCollections();
        const id = guest.length ? Math.min(...guest.map((c) => c.id), 0) - 1 : -1;
        writeGuestCollections([{ id, name, note, recipeIds: [] }, ...guest]);
        const created: Collection = { id, name, note, recipes: [] };
        setCollections((prev) => [created, ...prev]);
        return created;
      }

      try {
        const created = (await api.post<Collection>('/collections', { name, note })).data;
        setCollections((prev) => [created, ...prev]);
        return created;
      } catch (err) {
        throw new Error(apiErrorDetail(err, 'Could not create the collection. Try again.'));
      }
    },
    [collections, isGuest]
  );

  const updateCollection = useCallback(
    async (id: number, input: Partial<CollectionInput>): Promise<Collection> => {
      const existing = collections.find((collection) => collection.id === id);
      if (!existing) throw new Error('Collection not found.');
      const nextName = input.name !== undefined ? input.name.trim() : existing.name;
      const nextNote = input.note !== undefined ? input.note.trim() : existing.note;
      if (!nextName) throw new Error('Give your collection a name.');
      if (duplicateNameError(collections, nextName, id)) {
        throw new Error('You already have a collection with that name.');
      }

      if (isGuest) {
        const guest = readGuestCollections().map((item) =>
          item.id === id ? { ...item, name: nextName, note: nextNote } : item
        );
        writeGuestCollections(guest);
        const updated: Collection = { ...existing, name: nextName, note: nextNote };
        setCollections((prev) => prev.map((c) => (c.id === id ? updated : c)));
        return updated;
      }

      try {
        const updated = (await api.put<Collection>(`/collections/${id}`, {
          name: nextName,
          note: nextNote,
        })).data;
        setCollections((prev) => prev.map((c) => (c.id === id ? updated : c)));
        return updated;
      } catch (err) {
        throw new Error(apiErrorDetail(err, 'Could not update the collection. Try again.'));
      }
    },
    [collections, isGuest]
  );

  const deleteCollection = useCallback(
    async (id: number): Promise<void> => {
      if (isGuest) {
        writeGuestCollections(readGuestCollections().filter((item) => item.id !== id));
        setCollections((prev) => prev.filter((c) => c.id !== id));
        return;
      }
      try {
        await api.delete(`/collections/${id}`);
        setCollections((prev) => prev.filter((c) => c.id !== id));
      } catch (err) {
        throw new Error(apiErrorDetail(err, 'Could not delete the collection. Try again.'));
      }
    },
    [isGuest]
  );

  const addRecipe = useCallback(
    async (collectionId: number, recipe: Recipe): Promise<void> => {
      if (isGuest) {
        // Read storage rather than the render closure: a collection may have just
        // been created in the same interaction before React has re-rendered.
        const guest = readGuestCollections();
        const target = guest.find((item) => item.id === collectionId);
        if (!target) return;
        if (!target.recipeIds.includes(recipe.id)) {
          writeGuestCollections(
            guest.map((item) =>
              item.id === collectionId
                ? { ...item, recipeIds: [...item.recipeIds, recipe.id] }
                : item
            )
          );
        }
        setCollections((prev) =>
          prev.map((c) =>
            c.id === collectionId && !c.recipes.some((r) => r.id === recipe.id)
              ? { ...c, recipes: [...c.recipes, recipe] }
              : c
          )
        );
        return;
      }

      try {
        const updated = (await api.post<Collection>(
          `/collections/${collectionId}/recipes/${recipe.id}`
        )).data;
        setCollections((prev) => prev.map((c) => (c.id === collectionId ? updated : c)));
      } catch (err) {
        throw new Error(apiErrorDetail(err, 'Could not add the recipe. Try again.'));
      }
    },
    [isGuest]
  );

  const removeRecipe = useCallback(
    async (collectionId: number, recipeId: number): Promise<void> => {
      if (isGuest) {
        writeGuestCollections(
          readGuestCollections().map((item) =>
            item.id === collectionId
              ? { ...item, recipeIds: item.recipeIds.filter((id) => id !== recipeId) }
              : item
          )
        );
        setCollections((prev) =>
          prev.map((c) =>
            c.id === collectionId
              ? { ...c, recipes: c.recipes.filter((r) => r.id !== recipeId) }
              : c
          )
        );
        return;
      }

      try {
        const updated = (await api.delete<Collection>(
          `/collections/${collectionId}/recipes/${recipeId}`
        )).data;
        setCollections((prev) => prev.map((c) => (c.id === collectionId ? updated : c)));
      } catch (err) {
        throw new Error(apiErrorDetail(err, 'Could not remove the recipe. Try again.'));
      }
    },
    [isGuest]
  );

  const reorderCollection = useCallback(
    async (collectionId: number, recipeIds: number[]): Promise<void> => {
      const existing = collections.find((c) => c.id === collectionId);
      if (!existing) return;
      const byId = new Map(existing.recipes.map((recipe) => [recipe.id, recipe]));
      const ordered = recipeIds
        .map((id) => byId.get(id))
        .filter((recipe): recipe is Recipe => recipe !== undefined);
      if (ordered.length !== existing.recipes.length) return;

      const previous = existing.recipes;
      setCollections((prev) =>
        prev.map((c) => (c.id === collectionId ? { ...c, recipes: ordered } : c))
      );

      if (isGuest) {
        writeGuestCollections(
          readGuestCollections().map((item) =>
            item.id === collectionId ? { ...item, recipeIds: [...recipeIds] } : item
          )
        );
        return;
      }

      try {
        const updated = (await api.put<Collection>(`/collections/${collectionId}/recipes`, {
          recipe_ids: recipeIds,
        })).data;
        setCollections((prev) => prev.map((c) => (c.id === collectionId ? updated : c)));
      } catch (err) {
        setCollections((prev) =>
          prev.map((c) => (c.id === collectionId ? { ...c, recipes: previous } : c))
        );
        throw new Error(apiErrorDetail(err, 'Could not save the new order. Try again.'));
      }
    },
    [collections, isGuest]
  );

  const openAddSheet = useCallback((recipe: Recipe) => setAddSheetRecipe(recipe), []);
  const closeAddSheet = useCallback(() => setAddSheetRecipe(null), []);

  const value = useMemo<CollectionsContextValue>(
    () => ({
      collections,
      loading,
      error,
      refresh,
      getCollection,
      createCollection,
      updateCollection,
      deleteCollection,
      addRecipe,
      removeRecipe,
      reorderCollection,
      addSheetRecipe,
      openAddSheet,
      closeAddSheet,
    }),
    [
      collections,
      loading,
      error,
      refresh,
      getCollection,
      createCollection,
      updateCollection,
      deleteCollection,
      addRecipe,
      removeRecipe,
      reorderCollection,
      addSheetRecipe,
      openAddSheet,
      closeAddSheet,
    ]
  );

  return <CollectionsContext.Provider value={value}>{children}</CollectionsContext.Provider>;
}

export function useCollections() {
  const ctx = useContext(CollectionsContext);
  if (!ctx) throw new Error('useCollections must be used within <CollectionsProvider />');
  return ctx;
}
