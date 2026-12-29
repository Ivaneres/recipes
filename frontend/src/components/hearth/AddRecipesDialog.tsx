import { useEffect, useRef, useState } from 'react';
import api from '../../services/api';
import { useCollections } from '../../context/CollectionsContext';
import { useToast } from '../ui/Toast';
import type { Collection } from '../../types/collection';
import type { Recipe } from '../../types/recipe';
import { formatDuration, stripHtml, totalTimeMinutes } from '../../utils/recipeDisplay';
import { handleImageError, resolveImageUrl } from '../../utils/imageUrl';
import { apiErrorDetail } from '../../utils/apiError';
import { Icon } from './Icon';

interface AddRecipesDialogProps {
  collection: Collection;
  onClose: () => void;
}

export function AddRecipesDialog({ collection, onClose }: AddRecipesDialogProps) {
  const { addRecipe, removeRecipe } = useCollections();
  const { push } = useToast();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let canceled = false;
    api
      .get<Recipe[]>('/recipes')
      .then((res) => {
        if (!canceled) setRecipes(res.data);
      })
      .catch((err) => {
        console.error('Could not load recipes for picker:', err);
        if (!canceled) {
          setLoadError(apiErrorDetail(err, 'Could not load recipes. Try again in a moment.'));
        }
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const needle = query.trim().toLowerCase();
  const filtered = recipes.filter((recipe) => {
    if (!needle) return true;
    return [
      recipe.title,
      stripHtml(recipe.description),
      ...(recipe.tags ?? []),
      ...(recipe.ingredients ?? []).map((ingredient) => ingredient.name),
    ]
      .join(' ')
      .toLowerCase()
      .includes(needle);
  });

  const toggle = async (recipe: Recipe, inCollection: boolean) => {
    if (busyId != null) return;
    setBusyId(recipe.id);
    try {
      if (inCollection) await removeRecipe(collection.id, recipe.id);
      else await addRecipe(collection.id, recipe);
    } catch (err) {
      push({
        kind: 'error',
        title: 'Could not update collection',
        message: err instanceof Error ? err.message : 'Please try again in a moment.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="h-modal-back h-col-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="h-modal h-col-modal h-col-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-recipes-title"
      >
        <button type="button" className="h-modal-close" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
        <div className="h-col-modal-head">
          <span className="h-eyebrow">{collection.name}</span>
          <h2 id="add-recipes-title">Add recipes</h2>
          <p>
            Pick from all {recipes.length || 'your'} recipes. Tap add or remove — your collection
            updates straight away.
          </p>
          <div className="h-col-search">
            <Icon name="search" />
            <input
              ref={searchRef}
              type="search"
              className="h-input"
              placeholder="Search recipes or ingredients…"
              aria-label="Search recipes to add"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="h-col-modal-body h-col-picker-body">
          {loading ? (
            <p className="h-muted" style={{ fontSize: 13.5, padding: '8px 4px' }}>Loading recipes…</p>
          ) : loadError ? (
            <div className="h-error-box">{loadError}</div>
          ) : filtered.length === 0 ? (
            <p className="h-muted" style={{ fontSize: 13.5, padding: '8px 4px' }}>
              No recipes match “{query.trim()}”.
            </p>
          ) : (
            <div className="h-col-picker-list">
              {filtered.map((recipe) => {
                const inCollection = collection.recipes.some((r) => r.id === recipe.id);
                const time = formatDuration(totalTimeMinutes(recipe));
                return (
                  <div key={recipe.id} className={`h-col-picker-item ${inCollection ? 'in' : ''}`}>
                    <img
                      src={resolveImageUrl(recipe.cover_image)}
                      alt=""
                      loading="lazy"
                      onError={handleImageError}
                    />
                    <div style={{ minWidth: 0 }}>
                      <b>{recipe.title}</b>
                      <small>
                        {[time, recipe.difficulty, recipe.tags?.[0]].filter(Boolean).join(' · ') ||
                          'Recipe'}
                      </small>
                    </div>
                    <button
                      type="button"
                      className={`h-btn ${inCollection ? 'h-btn-ghost h-col-added-btn' : 'h-btn-ghost'} h-btn-sm`}
                      onClick={() => void toggle(recipe, inCollection)}
                      disabled={busyId != null}
                      aria-label={
                        inCollection
                          ? `Remove ${recipe.title} from ${collection.name}`
                          : `Add ${recipe.title} to ${collection.name}`
                      }
                    >
                      <Icon name={inCollection ? 'check' : 'plus'} />
                      {inCollection ? 'Added' : 'Add'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <div className="h-col-modal-foot" style={{ paddingTop: 14 }}>
          <button type="button" className="h-btn h-btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
