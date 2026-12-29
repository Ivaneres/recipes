import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/hearth/Icon';
import { Dialog } from '../components/ui/Dialog';
import { AutoAssignDialog } from '../components/categories/AutoAssignDialog';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import { apiErrorDetail } from '../utils/apiError';
import { getCategoryTileSpan } from '../utils/categoryFilters';
import { useToast } from '../components/ui/Toast';
import type { CategoryDetail, CategorySummary } from '../types/category';

export default function Categories() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const { push } = useToast();
  const [categories, setCategories] = React.useState<CategorySummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [autoOpen, setAutoOpen] = React.useState(false);
  const [newOpen, setNewOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newError, setNewError] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const nameInputRef = React.useRef<HTMLInputElement>(null);

  const fetchCategories = React.useCallback(async () => {
    setError(null);
    try {
      const response = await api.get<CategorySummary[]>('/categories');
      setCategories(response.data);
    } catch (err) {
      setError(apiErrorDetail(err, 'Could not load categories. Check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  React.useEffect(() => {
    if (!newOpen) return;
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [newOpen]);

  const openNewDialog = () => {
    setNewName('');
    setNewError(null);
    setNewOpen(true);
  };

  const closeNewDialog = () => {
    if (creating) return;
    setNewOpen(false);
    setNewError(null);
  };

  const createCategory = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setNewError('Give the category a name.');
      return;
    }
    if (creating) return;
    setCreating(true);
    setNewError(null);
    try {
      const response = await api.post<CategoryDetail>('/categories', { name: trimmed });
      push({
        kind: 'success',
        title: 'Category created',
        message: 'Add a few recipes and choose its cover image.',
      });
      setNewOpen(false);
      navigate(`/categories/${response.data.slug}?edit=1`);
    } catch (err) {
      setNewError(apiErrorDetail(err, 'Could not create the category. Try again.'));
    } finally {
      setCreating(false);
    }
  };

  const hasCategories = categories.length > 0;

  return (
    <div className="h-wrap h-page h-cat-page">
      <div className="h-cat-head">
        <div>
          <span className="h-eyebrow">Browse by category</span>
          <h1 className="h-display">What are you cooking?</h1>
        </div>
        {isAdmin && (
          <div className="h-cat-admin-actions">
            <button
              type="button"
              className="h-btn h-btn-forest h-btn-sm"
              onClick={() => setAutoOpen(true)}
              disabled={!hasCategories}
              title={hasCategories ? 'Suggest categories for unassigned recipes' : 'Create a category first'}
            >
              <Icon name="spark" size={16} />
              Auto-assign
            </button>
            <button type="button" className="h-btn h-btn-primary h-btn-sm" onClick={openNewDialog}>
              <Icon name="plus" size={16} />
              New category
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="h-empty">
          <strong>Categories didn’t load</strong>
          <p>{error}</p>
          <button type="button" className="h-btn h-btn-primary" style={{ marginTop: 18 }} onClick={() => void fetchCategories()}>
            Try again
          </button>
        </div>
      )}

      {!error && loading && (
        <div className="h-cat-grid" aria-label="Loading categories">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-skeleton h-cat-skeleton" />
          ))}
        </div>
      )}

      {!error && !loading && !hasCategories && (
        <div className="h-empty">
          <strong>No categories yet</strong>
          <p>
            {isAdmin
              ? 'Create your first category to start grouping recipes for browsing.'
              : 'Categories are being set up. In the meantime, you can browse every recipe.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
            <Link to="/recipes" className="h-btn h-btn-primary">
              <Icon name="book" />
              Browse all recipes
            </Link>
            {isAdmin && (
              <button type="button" className="h-btn h-btn-ghost" onClick={openNewDialog}>
                <Icon name="plus" />
                New category
              </button>
            )}
          </div>
        </div>
      )}

      {!error && !loading && hasCategories && (
        <div className="h-cat-grid">
          {categories.map((category, index) => {
            const span = getCategoryTileSpan(index, categories.length);
            const style: React.CSSProperties = { gridColumn: `span ${span.columns}` };
            if (span.rows) style.gridRow = `span ${span.rows}`;
            return (
              <Link
                key={category.id}
                to={`/categories/${category.slug}`}
                className={`h-cat-tile ${index === 0 ? 'is-featured' : ''}`}
                style={style}
                aria-label={`Browse ${category.name}`}
              >
                {category.cover_image ? (
                  <img
                    src={resolveImageUrl(category.cover_image)}
                    alt=""
                    onError={handleImageError}
                    loading={index < 3 ? 'eager' : 'lazy'}
                  />
                ) : (
                  <span className="h-cat-tile-placeholder" aria-hidden="true">
                    <Icon name="image" />
                  </span>
                )}
                <span className="h-cat-tile-shade" aria-hidden="true" />
                <span className="h-cat-tile-title h-display">{category.name}</span>
                <span className="h-cat-tile-arrow" aria-hidden="true">
                  <Icon name="arrowR" />
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {isAdmin && (
        <p className="h-cat-admin-note">
          <Icon name="lock" size={14} />
          Admin controls are visible only to admins. Open a category to edit its recipes and cover.
        </p>
      )}

      <Dialog
        open={newOpen}
        title="New category"
        description="Use a short, clear name people would look for when browsing."
        confirmText={creating ? 'Creating…' : 'Create category'}
        onConfirm={() => void createCategory()}
        onClose={closeNewDialog}
      >
        <label className="h-field-label" htmlFor="new-category-name">
          Category name
        </label>
        <input
          ref={nameInputRef}
          id="new-category-name"
          className="h-input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void createCategory();
            }
          }}
          maxLength={80}
          placeholder="e.g. Weekend baking"
          style={{ marginTop: 6 }}
        />
        {newError && (
          <div className="h-error-box" role="alert" style={{ marginTop: 12 }}>
            {newError}
          </div>
        )}
      </Dialog>

      {isAdmin && (
        <AutoAssignDialog
          open={autoOpen}
          categories={categories}
          onClose={() => setAutoOpen(false)}
          onApplied={fetchCategories}
        />
      )}
    </div>
  );
}
