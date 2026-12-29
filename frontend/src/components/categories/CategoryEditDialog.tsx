import * as React from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import { useToast } from '../ui/Toast';
import { Icon } from '../hearth/Icon';
import { handleImageError, resolveImageUrl } from '../../utils/imageUrl';
import { apiErrorDetail } from '../../utils/apiError';
import { stripHtml } from '../../utils/recipeDisplay';
import type { CategoryDetail } from '../../types/category';
import type { Recipe } from '../../types/recipe';

type CategoryEditDialogProps = {
  open: boolean;
  category: CategoryDetail;
  allRecipes: Recipe[];
  recipesLoading: boolean;
  recipesError?: string | null;
  onClose: () => void;
  onUpdated: (category: CategoryDetail) => void;
  onDeleted: () => void;
};

function recipeMeta(recipe: Recipe): string {
  const tags = (recipe.tags ?? []).slice(0, 2).join(' · ');
  const description = stripHtml(recipe.description);
  return [tags, description ? description.slice(0, 70) : ''].filter(Boolean).join(' — ');
}

export function CategoryEditDialog({
  open,
  category,
  allRecipes,
  recipesLoading,
  recipesError,
  onClose,
  onUpdated,
  onDeleted,
}: CategoryEditDialogProps) {
  const { push } = useToast();
  const [name, setName] = React.useState(category.name);
  const [query, setQuery] = React.useState('');
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName(category.name);
    setQuery('');
    setError(null);
    setConfirmDelete(false);
    setBusy(null);
  }, [open, category.id, category.name]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const assignedIds = new Set(category.recipes.map((recipe) => recipe.id));
  const coverChoices = category.recipes.filter((recipe) => !!recipe.cover_image);
  const search = query.trim().toLowerCase();
  const available = allRecipes
    .filter((recipe) => !assignedIds.has(recipe.id))
    .filter((recipe) => {
      if (!search) return true;
      return [recipe.title, ...(recipe.tags ?? [])].join(' ').toLowerCase().includes(search);
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(apiErrorDetail(err, 'Something went wrong. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  const saveName = () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === category.name) return;
    void run('name', async () => {
      const response = await api.put<CategoryDetail>(`/categories/${category.id}`, { name: trimmed });
      onUpdated(response.data);
      setName(response.data.name);
      push({ kind: 'success', title: 'Category renamed', message: `Now called “${response.data.name}”.` });
    });
  };

  const chooseCover = (recipe: Recipe) => {
    if (busy || category.cover_recipe_id === recipe.id) return;
    void run(`cover-${recipe.id}`, async () => {
      const response = await api.put<CategoryDetail>(`/categories/${category.id}`, {
        cover_recipe_id: recipe.id,
      });
      onUpdated(response.data);
      push({ kind: 'success', title: 'Cover updated', message: `“${recipe.title}” is now the cover for ${category.name}.` });
    });
  };

  const addRecipe = (recipe: Recipe) => {
    void run(`add-${recipe.id}`, async () => {
      const response = await api.post<CategoryDetail>(`/categories/${category.id}/recipes`, {
        recipe_id: recipe.id,
      });
      onUpdated(response.data);
      push({ kind: 'success', title: 'Recipe added', message: `“${recipe.title}” is now in ${category.name}.` });
    });
  };

  const removeRecipe = (recipe: Recipe) => {
    void run(`remove-${recipe.id}`, async () => {
      const response = await api.delete<CategoryDetail>(
        `/categories/${category.id}/recipes/${recipe.id}`
      );
      onUpdated(response.data);
      push({ kind: 'success', title: 'Recipe removed', message: `“${recipe.title}” was removed from ${category.name}.` });
    });
  };

  const deleteCategory = () => {
    void run('delete', async () => {
      await api.delete(`/categories/${category.id}`);
      push({ kind: 'success', title: 'Category deleted', message: `“${category.name}” was removed. Its recipes are still safe.` });
      onDeleted();
    });
  };

  return createPortal(
    <div
      className="h-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cat-edit-title"
        className="h-modal h-cat-edit-modal"
      >
        <button
          type="button"
          className="h-modal-close"
          onClick={onClose}
          aria-label="Close"
          disabled={!!busy}
        >
          <Icon name="x" />
        </button>

        <div style={{ paddingRight: 36 }}>
          <span className="h-eyebrow">Admin · Edit category</span>
          <h2 id="cat-edit-title">{category.name}</h2>
          <p>Rename it, pick a cover from its recipes and manage what belongs inside it.</p>
        </div>

        {error && (
          <div className="h-error-box" role="alert" style={{ marginTop: 14 }}>
            {error}
          </div>
        )}

        <section className="h-cat-edit-section">
          <h3>Name</h3>
          <form
            className="h-cat-name-row"
            onSubmit={(e) => {
              e.preventDefault();
              saveName();
            }}
          >
            <input
              className="h-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              aria-label="Category name"
            />
            <button
              type="submit"
              className="h-btn h-btn-primary h-btn-sm"
              disabled={!!busy || !name.trim() || name.trim() === category.name}
            >
              {busy === 'name' ? 'Saving…' : 'Save name'}
            </button>
          </form>
        </section>

        <section className="h-cat-edit-section">
          <div className="h-cat-edit-sectionhead">
            <h3>Cover image</h3>
            <span className="h-cat-edit-hint">Pick one of the recipes in this category</span>
          </div>
          {coverChoices.length === 0 ? (
            <p className="h-cat-edit-empty">
              No recipes with a photo yet. Add a recipe with a cover image below and it will be
              picked as the cover automatically.
            </p>
          ) : (
            <div className="h-cat-cover-grid">
              {coverChoices.map((recipe) => {
                const selected = category.cover_recipe_id === recipe.id;
                const saving = busy === `cover-${recipe.id}`;
                return (
                  <button
                    key={recipe.id}
                    type="button"
                    className={`h-cat-cover-choice ${selected ? 'is-selected' : ''}`}
                    onClick={() => chooseCover(recipe)}
                    aria-pressed={selected}
                    aria-label={`Use ${recipe.title} as cover image`}
                    disabled={!!busy}
                  >
                    <img
                      src={resolveImageUrl(recipe.cover_image)}
                      alt=""
                      onError={handleImageError}
                      loading="lazy"
                    />
                    <span className="h-cat-cover-label">
                      {selected ? (
                        <>
                          <Icon name="check" size={14} />
                          Cover
                        </>
                      ) : saving ? (
                        'Saving…'
                      ) : (
                        recipe.title
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="h-cat-edit-section">
          <div className="h-cat-edit-sectionhead">
            <h3>Recipes in this category</h3>
            <span className="h-cat-edit-hint">{category.recipes.length} assigned</span>
          </div>
          {category.recipes.length === 0 ? (
            <p className="h-cat-edit-empty">No recipes yet. Add some from the list below.</p>
          ) : (
            <div className="h-cat-assigned-list">
              {category.recipes.map((recipe) => (
                <div key={recipe.id} className="h-cat-assigned-row">
                  <img
                    src={resolveImageUrl(recipe.cover_image)}
                    alt=""
                    onError={handleImageError}
                    loading="lazy"
                  />
                  <div className="h-cat-assigned-copy">
                    <strong>{recipe.title}</strong>
                    <small>{recipeMeta(recipe)}</small>
                  </div>
                  {category.cover_recipe_id === recipe.id && (
                    <span className="h-cat-pill">
                      <Icon name="image" size={13} />
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    className="h-btn h-btn-ghost h-btn-sm h-cat-mini-btn"
                    onClick={() => removeRecipe(recipe)}
                    disabled={!!busy}
                    aria-label={`Remove ${recipe.title} from ${category.name}`}
                  >
                    {busy === `remove-${recipe.id}` ? 'Removing…' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="h-cat-edit-section">
          <div className="h-cat-edit-sectionhead">
            <h3>Add recipes</h3>
            <span className="h-cat-edit-hint">Search the rest of the library</span>
          </div>
          <div className="h-cat-add-search">
            <Icon name="search" />
            <input
              className="h-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search recipes by name or tag…"
              aria-label="Search recipes to add"
            />
          </div>
          {recipesLoading ? (
            <p className="h-cat-edit-empty">Loading recipes…</p>
          ) : recipesError ? (
            <p className="h-cat-edit-empty">{recipesError}</p>
          ) : available.length === 0 ? (
            <p className="h-cat-edit-empty">
              {allRecipes.length === 0
                ? 'No recipes in the library yet.'
                : search
                  ? 'No matching recipes outside this category.'
                  : 'Every recipe is already in this category.'}
            </p>
          ) : (
            <div className="h-cat-add-list">
              {available.map((recipe) => (
                <div key={recipe.id} className="h-cat-add-row">
                  <img
                    src={resolveImageUrl(recipe.cover_image)}
                    alt=""
                    onError={handleImageError}
                    loading="lazy"
                  />
                  <div className="h-cat-assigned-copy">
                    <strong>{recipe.title}</strong>
                    <small>{recipeMeta(recipe)}</small>
                  </div>
                  <button
                    type="button"
                    className="h-btn h-btn-soft h-btn-sm h-cat-mini-btn"
                    onClick={() => addRecipe(recipe)}
                    disabled={!!busy}
                  >
                    <Icon name="plus" size={14} />
                    {busy === `add-${recipe.id}` ? 'Adding…' : 'Add'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="h-cat-edit-section h-cat-danger-zone">
          <div>
            <h3>Delete category</h3>
            <p>
              Removing the category keeps every recipe in the library. Only this category and its
              assignments are removed.
            </p>
          </div>
          {!confirmDelete ? (
            <button
              type="button"
              className="h-btn h-btn-danger h-btn-sm"
              onClick={() => setConfirmDelete(true)}
              disabled={!!busy}
            >
              <Icon name="trash" size={15} />
              Delete category
            </button>
          ) : (
            <div className="h-cat-delete-confirm" role="alertdialog" aria-label="Confirm delete category">
              <span>Delete “{category.name}” permanently?</span>
              <button
                type="button"
                className="h-btn h-btn-ghost h-btn-sm"
                onClick={() => setConfirmDelete(false)}
                disabled={!!busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="h-btn h-btn-primary h-btn-sm"
                onClick={deleteCategory}
                disabled={!!busy}
              >
                {busy === 'delete' ? 'Deleting…' : 'Yes, delete'}
              </button>
            </div>
          )}
        </section>

        <div className="h-cat-edit-foot">
          <button type="button" className="h-btn h-btn-ghost" onClick={onClose} disabled={!!busy}>
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
