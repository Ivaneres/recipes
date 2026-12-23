/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from '../components/ui/Toast';
import type { Recipe } from '../types/recipe';

const GUEST_KEY = 'hearth.guestFavorites';

function readGuestIds(): number[] {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
  } catch {
    return [];
  }
}

function writeGuestIds(ids: number[]) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable — favourites stay in memory for this session */
  }
}

interface FavoritesContextValue {
  favorites: Recipe[];
  favoriteIds: Set<number>;
  isFavorite: (id: number) => boolean;
  toggleFavorite: (recipe: Recipe) => Promise<void>;
  refresh: () => Promise<void>;
  loading: boolean;
}

const FavoritesContext = createContext<FavoritesContextValue | undefined>(undefined);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { user, isGuest, isLoading } = useAuth();
  const { push } = useToast();
  const [favorites, setFavorites] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (): Promise<Recipe[]> => {
    if (!user) return [];
    if (isGuest) {
      const ids = readGuestIds();
      if (!ids.length) return [];
      const res = await api.get<Recipe[]>('/recipes');
      return res.data.filter((r) => ids.includes(r.id));
    }

    let serverFavorites = (await api.get<Recipe[]>('/favorites')).data;
    const guestIds = readGuestIds();
    if (guestIds.length) {
      const serverIds = new Set(serverFavorites.map((r) => r.id));
      await Promise.allSettled(
        guestIds.filter((id) => !serverIds.has(id)).map((id) => api.post(`/favorites/${id}`))
      );
      writeGuestIds([]);
      serverFavorites = (await api.get<Recipe[]>('/favorites')).data;
    }
    return serverFavorites;
  }, [isGuest, user]);

  useEffect(() => {
    if (isLoading || !user) return;
    let canceled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    load()
      .then((list) => {
        if (!canceled) setFavorites(list);
      })
      .catch((err) => {
        console.error('Could not load favourites:', err);
        if (!canceled) setFavorites([]);
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [isLoading, user, load]);

  const toggleFavorite = useCallback(
    async (recipe: Recipe) => {
      const wasFavorite = favorites.some((r) => r.id === recipe.id);
      const next = wasFavorite ? favorites.filter((r) => r.id !== recipe.id) : [recipe, ...favorites];
      setFavorites(next);

      if (isGuest) {
        writeGuestIds(next.map((r) => r.id));
        return;
      }

      try {
        if (wasFavorite) await api.delete(`/favorites/${recipe.id}`);
        else await api.post(`/favorites/${recipe.id}`);
      } catch (err) {
        console.error('Could not update favourite:', err);
        setFavorites(favorites);
        push({ kind: 'error', title: 'Could not save', message: 'Please try again in a moment.' });
      }
    },
    [favorites, isGuest, push]
  );

  const favoriteIds = useMemo(() => new Set(favorites.map((r) => r.id)), [favorites]);
  const isFavorite = useCallback((id: number) => favoriteIds.has(id), [favoriteIds]);
  const refresh = useCallback(async () => {
    try {
      setFavorites(await load());
    } catch (err) {
      console.error('Could not refresh favourites:', err);
    }
  }, [load]);

  return (
    <FavoritesContext.Provider value={{ favorites, favoriteIds, isFavorite, toggleFavorite, refresh, loading }}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used within <FavoritesProvider />');
  return ctx;
}
