import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useCollections } from '../context/CollectionsContext';
import AdminFeatures, { RecipeInteractions } from '../components/AdminFeatures';
import { Icon } from '../components/hearth/Icon';
import { SourceImageDialog } from '../components/hearth/SourceImageDialog';
import { Dialog } from '../components/ui/Dialog';
import { useToast } from '../components/ui/Toast';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import { clearCookProgress } from '../utils/cookStorage';
import { extractSteps } from '../utils/recipeSteps';
import {
  formatDuration,
  getCardProgress,
  parseStepTimer,
  splitIngredientDisplay,
  stripHtml,
  totalTimeMinutes,
} from '../utils/recipeDisplay';
import type { Ingredient, Recipe } from '../types/recipe';
import { findIngredientMatches } from '../utils/ingredientMatch';

/** Highlight ingredient mentions inside a plain-text step and attach scaled quantity tooltips. */
function highlightIngredients(text: string, ingredients: Ingredient[], scaleFactor: number): ReactNode[] {
  if (!ingredients.length) return [text];
  const matches = findIngredientMatches(text, ingredients);
  const segments: ReactNode[] = [];
  let last = 0;
  matches.forEach((m, keyIndex) => {
    if (m.start > last) segments.push(text.slice(last, m.start));
    const display = splitIngredientDisplay(m.ingredient, scaleFactor).amount.trim();
    const name = (m.ingredient.name || '').trim();
    const tooltipText = display || name;
    segments.push(
      <span
        key={`step-ing-${keyIndex}`}
        className="ingredient-highlight"
        data-ingredient-display={display}
        data-ingredient-name={name}
        title={tooltipText || undefined}
      >
        {text.slice(m.start, m.end)}
      </span>
    );
    last = m.end;
  });
  if (last < text.length) segments.push(text.slice(last));
  return segments;
}

export default function RecipeDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [scale, setScale] = useState(1);
  const [scaleInput, setScaleInput] = useState('1');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [retagging, setRetagging] = useState(false);
  const [removingTag, setRemovingTag] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ display: string; x: number; y: number } | null>(null);
  const { isAdmin, isGuest, user } = useAuth();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { openAddSheet } = useCollections();
  const { push } = useToast();

  useEffect(() => {
    let canceled = false;
    window.scrollTo(0, 0);
    setLoading(true);
    setLoadError(false);
    setScale(1);
    setScaleInput('1');
    api
      .get<Recipe>(`/recipes/${id}`)
      .then((res) => {
        if (!canceled) setRecipe(res.data);
      })
      .catch((err) => {
        console.error('Error fetching recipe:', err);
        if (!canceled) setLoadError(true);
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [id]);

  const applyScale = (next: number) => {
    const clamped = Math.min(10, Math.max(0.01, next));
    setScale(clamped);
    setScaleInput(clamped % 1 === 0 ? clamped.toString() : clamped.toFixed(2).replace(/\.?0+$/, ''));
  };

  const steps = useMemo(() => extractSteps(recipe?.instructions || ''), [recipe?.instructions]);
  const progress = recipe ? getCardProgress(recipe) : null;
  const time = recipe ? formatDuration(totalTimeMinutes(recipe)) : null;
  const description = stripHtml(recipe?.description);
  const isRecipeCreator = !!recipe && !!user && recipe.created_by === user.id;
  const authorName = recipe?.author_username ?? (isRecipeCreator ? user?.username : null);
  const canEdit = !isGuest && (isAdmin || isRecipeCreator);

  const goCook = () => {
    if (!recipe) return;
    if (progress?.complete) clearCookProgress(recipe.id);
    navigate(`/recipes/${recipe.id}/cook`);
  };

  const handleDelete = async () => {
    if (!recipe) return;
    try {
      await api.delete(`/recipes/${recipe.id}`);
      navigate('/recipes');
    } catch (error) {
      console.error('Error deleting recipe:', error);
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    if (!recipe || removingTag) return;
    const nextTags = (recipe.tags ?? []).filter((tag) => tag !== tagToRemove);
    setRemovingTag(tagToRemove);
    try {
      const response = await api.put<Recipe>(`/recipes/${recipe.id}`, { tags: nextTags });
      setRecipe(response.data);
    } catch (err: unknown) {
      console.error('Error removing tag:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      push({
        kind: 'error',
        title: 'Could not remove tag',
        message: typeof detail === 'string' ? detail : 'Try again in a moment.',
      });
    } finally {
      setRemovingTag(null);
    }
  };

  const handleRetag = async () => {
    if (!recipe || retagging) return;
    setRetagging(true);
    try {
      const response = await api.post<Recipe>(`/recipes/${recipe.id}/retag`);
      setRecipe(response.data);
      push({
        kind: 'success',
        title: 'Tags updated',
        message: 'Fresh tags were suggested for this recipe.',
      });
    } catch (err: unknown) {
      console.error('Error re-tagging recipe:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      push({
        kind: 'error',
        title: 'Could not re-tag recipe',
        message: typeof detail === 'string' ? detail : 'Try again in a moment.',
      });
    } finally {
      setRetagging(false);
    }
  };

  if (loading) {
    return (
      <div className="h-wrap h-page">
        <div className="h-skeleton" style={{ height: 440, borderRadius: 32 }} />
        <p className="h-muted" style={{ marginTop: 16, fontSize: 13 }}>Loading recipe…</p>
      </div>
    );
  }

  if (loadError || !recipe) {
    return (
      <div className="h-wrap h-page">
        <div className="h-empty">
          <strong>Recipe not found</strong>
          <p>It may have been removed, or the link is a little off.</p>
          <Link to="/recipes" className="h-btn h-btn-primary" style={{ marginTop: 18 }}>
            Back to recipes
          </Link>
        </div>
      </div>
    );
  }

  const fav = isFavorite(recipe.id);
  const ingredients = recipe.ingredients ?? [];
  const tags = recipe.tags ?? [];
  const cookLabel = progress?.complete ? 'Cook again' : progress ? 'Resume cooking' : 'Start cooking';

  return (
    <div className="h-wrap h-page h-page-with-cta">
      <div className="h-crumbs h-recipe-toolbar">
        <Link className="h-back" to="/recipes">
          <Icon name="chevL" />
          All recipes
        </Link>
        <div className="h-recipe-toolbar-actions">
          <button
            type="button"
            className="h-btn h-btn-ghost h-btn-sm"
            onClick={() => void toggleFavorite(recipe)}
            aria-pressed={fav}
            aria-label={fav ? 'Remove from saved recipes' : 'Save recipe'}
          >
            <Icon name="heart" />
            <span className="h-toolbar-label-long">{fav ? 'Saved' : 'Save recipe'}</span>
            <span className="h-toolbar-label-short">{fav ? 'Saved' : 'Save'}</span>
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                className="h-btn h-btn-ghost h-btn-sm"
                onClick={() => setImageDialogOpen(true)}
                title={recipe.source_url ? 'Fetch a fresh cover image from the original source' : 'No source URL saved for this recipe'}
                aria-label={recipe.cover_image ? 'Re-import cover image' : 'Find cover image'}
              >
                <Icon name="image" />
                <span className="h-toolbar-label-long">{recipe.cover_image ? 'Re-import cover' : 'Find cover image'}</span>
                <span className="h-toolbar-label-short">Cover</span>
              </button>
              <Link
                className="h-btn h-btn-ghost h-btn-sm"
                to={`/recipes/${recipe.id}/edit`}
                aria-label="Edit recipe"
              >
                <Icon name="edit" />
                Edit
              </Link>
              <button
                type="button"
                className="h-btn h-btn-danger h-btn-sm"
                onClick={() => setDeleteOpen(true)}
                aria-label="Delete recipe"
              >
                <Icon name="trash" />
                Delete
              </button>
            </>
          )}
        </div>
      </div>

      <Dialog
        open={deleteOpen}
        title="Delete recipe?"
        description="This cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          void handleDelete();
        }}
      />

      <SourceImageDialog
        open={imageDialogOpen}
        recipe={recipe}
        onClose={() => setImageDialogOpen(false)}
        onUpdated={(updated) => {
          setRecipe(updated);
          push({ kind: 'success', title: 'Cover updated', message: 'The new image is now saved on this recipe.' });
        }}
      />

      <section className="h-detail-hero">
        <div className="h-detail-img">
          <img
            src={resolveImageUrl(recipe.cover_image)}
            alt={recipe.title}
            onError={handleImageError}
          />
        </div>
        <div className="h-detail-copy">
          <span className="h-eyebrow">
            {(tags[0] ?? 'Recipe') + (recipe.rating_count ? ` · ${recipe.rating_average} ★ (${recipe.rating_count})` : '')}
          </span>
          <h1>{recipe.title}</h1>
          {authorName && (
            <p className="h-recipe-author">
              <Icon name="user" size={14} />
              By <strong>{authorName}</strong>
            </p>
          )}
          {description && <p>{description}</p>}
          {(tags.length > 0 || canEdit) && (
            <div className="h-tag-row">
              {tags.map((tag, idx) =>
                canEdit ? (
                  <button
                    key={`${tag}-${idx}`}
                    type="button"
                    className="h-tag h-tag-removable"
                    onClick={() => void handleRemoveTag(tag)}
                    disabled={removingTag !== null}
                    aria-label={`Remove tag ${tag}`}
                    title={`Remove ${tag}`}
                  >
                    {tag}
                    <Icon name="x" size={12} />
                  </button>
                ) : (
                  <span key={`${tag}-${idx}`} className="h-tag">
                    {tag}
                  </span>
                )
              )}
              {canEdit && (
                <button
                  type="button"
                  className="h-tag-btn h-tag-ai"
                  onClick={() => void handleRetag()}
                  disabled={retagging}
                  aria-label={tags.length ? 'Re-tag recipe with AI' : 'Auto-tag recipe with AI'}
                >
                  <Icon name="spark" size={14} />
                  {retagging ? 'Tagging…' : tags.length ? 'Re-tag with AI' : 'Auto-tag with AI'}
                </button>
              )}
            </div>
          )}
          <div className="h-stats">
            <div className="h-stat">
              <b>{time ?? '—'}</b>
              <span>total time</span>
            </div>
            <div className="h-stat">
              <b>{recipe.difficulty || '—'}</b>
              <span>difficulty</span>
            </div>
            <div className="h-stat">
              <b>{recipe.servings ?? '—'}</b>
              <span>servings</span>
            </div>
            <div className="h-stat">
              <b>{recipe.calories ?? '—'}</b>
              <span>kcal</span>
            </div>
          </div>
          <div className="h-detail-actions">
            <button type="button" className="h-btn h-btn-primary h-btn-lg" onClick={goCook}>
              <Icon name="play" />
              {cookLabel}
            </button>
            <button
              type="button"
              className="h-btn h-btn-ghost h-btn-lg"
              onClick={() => openAddSheet(recipe)}
            >
              <Icon name="layers" />
              Add to collection
            </button>
            {progress && (
              <span className="h-tag">
                {progress.done}/{progress.total} steps done
              </span>
            )}
          </div>
        </div>
      </section>
      <div className="h-detail-grid">
        <aside className="h-panel h-panel-sticky">
          <div className="h-panel-head">
            <h2>Ingredients</h2>
            <div className="h-scale" role="group" aria-label="Scale ingredients">
              {[0.5, 1, 1.5, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={Math.abs(scale - s) < 0.001 ? 'on' : ''}
                  onClick={() => applyScale(s)}
                  aria-pressed={Math.abs(scale - s) < 0.001}
                >
                  {s}x
                </button>
              ))}
              <input
                type="number"
                min="0.01"
                max="10"
                step="0.01"
                value={scaleInput}
                onChange={(e) => {
                  const value = e.target.value;
                  setScaleInput(value);
                  if (value === '' || value === '.') return;
                  const parsed = parseFloat(value);
                  if (!Number.isNaN(parsed) && parsed >= 0.01 && parsed <= 10) setScale(parsed);
                }}
                onBlur={(e) => {
                  const parsed = parseFloat(e.target.value);
                  if (Number.isNaN(parsed) || parsed <= 0) applyScale(1);
                  else applyScale(parsed);
                }}
                aria-label="Custom scale"
              />
            </div>
          </div>
          <p style={{ fontSize: 12, color: 'var(--muted)', margin: '-8px 0 12px' }}>
            Makes {recipe.servings != null ? Math.round(recipe.servings * scale * 100) / 100 : '—'} serving
            {recipe.servings != null && recipe.servings * scale !== 1 ? 's' : ''}
          </p>
          {ingredients.length > 0 ? (
            <ul className="h-ing-list">
              {ingredients.map((ing, idx) => {
                const parts = splitIngredientDisplay(ing, scale);
                return (
                  <li key={idx}>
                    <i />
                    <span>
                      {parts.amount && <b>{parts.amount}</b>} {parts.rest}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="h-muted" style={{ fontSize: 13.5 }}>No ingredients listed yet.</p>
          )}
        </aside>

        <section className="h-panel">
          <div className="h-panel-head">
            <h2>Method</h2>
            <span className="h-tag">
              <Icon name="clock" />
              {steps.length} {steps.length === 1 ? 'step' : 'steps'}
            </span>
          </div>
          {steps.length > 0 ? (
            <ol
              className="h-step-preview"
              onMouseMove={(e) => {
                const el = (e.target as HTMLElement).closest?.('.ingredient-highlight') as HTMLElement | null;
                const display = el?.getAttribute('data-ingredient-display') ?? '';
                const name = el?.getAttribute('data-ingredient-name') ?? '';
                const text = display.trim() || name.trim();
                if (text) setTooltip({ display: text, x: e.clientX, y: e.clientY });
                else setTooltip(null);
              }}
              onMouseLeave={() => setTooltip(null)}
            >
              {steps.map((step, idx) => {
                const timer = parseStepTimer(step);
                return (
                  <li key={idx}>
                    <div>
                      <p>{highlightIngredients(step, ingredients, scale)}</p>
                      {timer && (
                        <span className="h-timer-chip">
                          <Icon name="timer" />
                          {formatDuration(timer)} timer in cook mode
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="h-muted" style={{ fontSize: 14 }}>No instructions added yet.</p>
          )}

          <div className="h-tip-box">
            <Icon name="leaf" />
            <div>
              <strong>Good to know:</strong> Start cook mode to tick off ingredients, run step timers and jump between
              steps. Your progress saves automatically on this device.
            </div>
          </div>

          {recipe.source_url && (
            <div style={{ marginTop: 16 }}>
              <a href={recipe.source_url} target="_blank" rel="noopener noreferrer" className="h-btn h-btn-ghost h-btn-sm">
                <Icon name="link" />
                View original source
              </a>
            </div>
          )}
        </section>
      </div>

      <div style={{ marginTop: 34 }}>
        <RecipeInteractions recipeId={recipe.id} />
      </div>

      {!isGuest && isRecipeCreator && (
        <div style={{ marginTop: 34 }}>
          <AdminFeatures recipeId={recipe.id} />
        </div>
      )}

      <div className="h-mobile-cook-cta">
        <button type="button" className="h-btn h-btn-primary h-btn-lg" onClick={goCook}>
          <Icon name="play" />
          {cookLabel}
        </button>
      </div>

      {tooltip && (
        <div
          className="h-ingredient-tooltip"
          role="tooltip"
          style={{
            left: Math.min(tooltip.x + 12, window.innerWidth - 160),
            top: Math.max(8, tooltip.y - 38),
          }}
        >
          {tooltip.display}
        </div>
      )}
    </div>
  );
}
