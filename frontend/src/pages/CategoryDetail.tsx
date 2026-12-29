import * as React from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/hearth/Icon';
import { RecipeCard } from '../components/hearth/RecipeCard';
import { CategoryEditDialog } from '../components/categories/CategoryEditDialog';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import { apiErrorDetail } from '../utils/apiError';
import {
  filterCategoryRecipes,
  getCategoryFilters,
  type CategoryFilterId,
} from '../utils/categoryFilters';
import type { CategoryDetail as CategoryDetailType } from '../types/category';
import type { Recipe } from '../types/recipe';

export default function CategoryDetail() {
  const { slug } = useParams<{ slug: string }>();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [category, setCategory] = React.useState<CategoryDetailType | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<CategoryFilterId>('All');
  const [allRecipes, setAllRecipes] = React.useState<Recipe[]>([]);
  const [recipesLoading, setRecipesLoading] = React.useState(false);
  const [recipesError, setRecipesError] = React.useState<string | null>(null);

  const editOpen = isAdmin && searchParams.get('edit') === '1';

  const setEditOpen = React.useCallback(
    (open: boolean) => {
      const next = new URLSearchParams(searchParams);
      if (open) next.set('edit', '1');
      else next.delete('edit');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const fetchCategory = React.useCallback(async () => {
    if (!slug) return;
    setError(null);
    try {
      const response = await api.get<CategoryDetailType>(`/categories/${slug}`);
      setCategory(response.data);
    } catch (err) {
      const status = (err as { response?: { status?: number } } | null)?.response?.status;
      setError(
        status === 404
          ? 'That category does not exist or was removed.'
          : apiErrorDetail(err, 'Could not load this category. Check your connection and try again.')
      );
    } finally {
      setLoading(false);
    }
  }, [slug]);

  React.useEffect(() => {
    setLoading(true);
    setCategory(null);
    setFilter('All');
    void fetchCategory();
  }, [fetchCategory]);

  const fetchAllRecipes = React.useCallback(async () => {
    setRecipesLoading(true);
    setRecipesError(null);
    try {
      const response = await api.get<Recipe[]>('/recipes');
      setAllRecipes(response.data);
    } catch (err) {
      setRecipesError(apiErrorDetail(err, 'Could not load the recipe library.'));
    } finally {
      setRecipesLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!isAdmin) return;
    void fetchAllRecipes();
  }, [isAdmin, fetchAllRecipes]);

  const recipes = React.useMemo(() => category?.recipes ?? [], [category]);
  const filters = React.useMemo(() => getCategoryFilters(recipes), [recipes]);
  const effectiveFilter: CategoryFilterId = filters.some((item) => item.id === filter) ? filter : 'All';
  const visible = React.useMemo(
    () => filterCategoryRecipes(recipes, effectiveFilter),
    [recipes, effectiveFilter]
  );

  const handleUpdated = (updated: CategoryDetailType) => {
    setCategory(updated);
    if (updated.slug !== slug) {
      navigate(`/categories/${updated.slug}${editOpen ? '?edit=1' : ''}`, { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="h-wrap h-page h-cat-page">
        <div className="h-empty" role="status">
          <strong>Loading category…</strong>
        </div>
      </div>
    );
  }

  if (error || !category) {
    return (
      <div className="h-wrap h-page h-cat-page">
        <div className="h-cat-detail-top">
          <Link to="/categories" className="h-cat-back">
            <Icon name="chevL" size={16} />
            All categories
          </Link>
        </div>
        <div className="h-empty">
          <strong>Category not available</strong>
          <p>{error || 'That category could not be found.'}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
            <button type="button" className="h-btn h-btn-primary" onClick={() => void fetchCategory()}>
              Try again
            </button>
            <Link to="/categories" className="h-btn h-btn-ghost">
              <Icon name="chevL" />
              All categories
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-wrap h-page h-cat-page">
      <div className="h-cat-detail-top">
        <Link to="/categories" className="h-cat-back">
          <Icon name="chevL" size={16} />
          All categories
        </Link>
        {isAdmin && (
          <button type="button" className="h-btn h-btn-ghost h-btn-sm" onClick={() => setEditOpen(true)}>
            <Icon name="edit" size={15} />
            Edit category
          </button>
        )}
      </div>

      <section className={`h-cat-banner ${category.cover_image ? '' : 'is-empty'}`}>
        {category.cover_image ? (
          <img
            src={resolveImageUrl(category.cover_image)}
            alt=""
            onError={handleImageError}
          />
        ) : (
          <span className="h-cat-banner-placeholder" aria-hidden="true">
            <Icon name="image" />
          </span>
        )}
        <span className="h-cat-banner-shade" aria-hidden="true" />
        <h1 className="h-display">{category.name}</h1>
      </section>

      {filters.length > 1 && (
        <div className="h-cat-filters" role="group" aria-label="Filter recipes">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`h-chip ${effectiveFilter === item.id ? 'active' : ''}`}
              onClick={() => setFilter(item.id)}
              aria-pressed={effectiveFilter === item.id}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {visible.length > 0 ? (
        <div className="h-grid h-cat-grid-recipes">
          {visible.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} />
          ))}
        </div>
      ) : (
        <div className="h-empty">
          <strong>No recipes here yet</strong>
          <p>
            {isAdmin
              ? 'Add some recipes to this category and choose a cover image from one of them.'
              : recipes.length > 0
                ? 'Nothing matches that filter right now.'
                : 'This category is being filled up. Check back soon, or browse every recipe.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
            {isAdmin ? (
              <button type="button" className="h-btn h-btn-primary" onClick={() => setEditOpen(true)}>
                <Icon name="edit" />
                Edit category
              </button>
            ) : (
              <Link to="/recipes" className="h-btn h-btn-primary">
                <Icon name="book" />
                Browse all recipes
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="h-cat-more">
        <Link to="/categories" className="h-btn h-btn-ghost h-btn-sm">
          <Icon name="chevL" size={15} />
          All categories
        </Link>
      </div>

      {isAdmin && (
        <CategoryEditDialog
          open={editOpen}
          category={category}
          allRecipes={allRecipes}
          recipesLoading={recipesLoading}
          recipesError={recipesError}
          onClose={() => setEditOpen(false)}
          onUpdated={handleUpdated}
          onDeleted={() => navigate('/categories')}
        />
      )}
    </div>
  );
}
