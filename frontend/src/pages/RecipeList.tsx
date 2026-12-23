import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { RecipeCard } from '../components/hearth/RecipeCard';
import { Icon } from '../components/hearth/Icon';
import type { Recipe } from '../types/recipe';
import {
  FILTERS,
  type FilterId,
  getCardProgress,
  matchesFilter,
  pickFeaturedRecipe,
  stripHtml,
  totalTimeMinutes,
} from '../utils/recipeDisplay';
import { clearCookProgress, loadCookProgress } from '../utils/cookStorage';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';

export default function RecipeList() {
  const { isGuest } = useAuth();
  const { favorites } = useFavorites();
  const navigate = useNavigate();
  const [recipes, setRecipes] = React.useState<Recipe[]>([]);
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<FilterId>('All');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);

  const fetchRecipes = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<Recipe[]>('/recipes');
      setRecipes(response.data);
    } catch (e) {
      console.error('Error fetching recipes:', e);
      setError('Could not load recipes. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchRecipes();
  }, [fetchRecipes]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '')) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const query = search.trim().toLowerCase();
  const visible = recipes.filter((recipe) => {
    if (!matchesFilter(recipe, filter)) return false;
    if (!query) return true;
    const haystack = [
      recipe.title,
      stripHtml(recipe.description),
      ...(recipe.tags ?? []),
      ...(recipe.ingredients ?? []).map((i) => i.name),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const featured = pickFeaturedRecipe(recipes);
  const featuredProgress = featured ? getCardProgress(featured) : null;
  const featuredTime = featured ? totalTimeMinutes(featured) : null;

  const resumeItem = recipes
    .map((recipe) => {
      const progress = getCardProgress(recipe);
      const raw = loadCookProgress(recipe.id);
      if (!progress || progress.complete || !raw) return null;
      return { recipe, progress, updatedAt: raw.updatedAt ?? 0 };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];

  const startFeatured = () => {
    if (!featured) return;
    if (featuredProgress?.complete) clearCookProgress(featured.id);
    navigate(`/recipes/${featured.id}/cook`);
  };

  const countFor = (id: FilterId) => {
    if (id === 'All') return recipes.length;
    return recipes.filter((r) => matchesFilter(r, id)).length;
  };

  return (
    <div className="h-wrap h-page">
      <section className="h-intro">
        <div className="h-intro-copy">
          <span className="h-eyebrow">No sign-in. No detours.</span>
          <h1>
            What are you in the <em>mood</em> for?
          </h1>
          <p>
            Browse straight away, then jump into step-by-step cooking with one tap. Your progress is saved on this
            device automatically.
          </p>
        </div>
        <div className="h-searchbox">
          <Icon name="search" />
          <input
            ref={searchRef}
            id="recipe-search"
            type="search"
            placeholder="Search recipes or ingredients…"
            aria-label="Search recipes"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <kbd>/</kbd>
        </div>
      </section>

      {resumeItem && (
        <section className="h-resume" aria-label="Continue cooking">
          <img src={resolveImageUrl(resumeItem.recipe.cover_image)} alt="" onError={handleImageError} />
          <div className="h-resume-copy">
            <span className="h-eyebrow">Pick up where you left off</span>
            <strong>{resumeItem.recipe.title}</strong>
            <div className="h-resume-meta">
              {resumeItem.progress.done} of {resumeItem.progress.total} steps done
              {totalTimeMinutes(resumeItem.recipe) != null ? ` · ${totalTimeMinutes(resumeItem.recipe)} min total` : ''}
            </div>
            <div className="h-resume-bar">
              <i style={{ width: `${resumeItem.progress.pct}%` }} />
            </div>
          </div>
          <Link className="h-btn h-btn-sm" to={`/recipes/${resumeItem.recipe.id}/cook`}>
            Resume {resumeItem.progress.current}/{resumeItem.progress.total}
          </Link>
        </section>
      )}

      {!loading && !error && featured && (
        <section className="h-feature" aria-labelledby="featured-title">
          <Link className="h-feature-img" to={`/recipes/${featured.id}`} aria-label={`View ${featured.title}`}>
            <img
              src={resolveImageUrl(featured.cover_image)}
              alt={featured.title}
              onError={handleImageError}
            />
            <span className="h-feature-badge">
              <Icon name="spark" />
              Tonight&apos;s pick
            </span>
          </Link>
          <div className="h-feature-body">
            <span className="h-eyebrow">
              {(featured.tags?.[0] ?? 'Recipe') + (featuredTime != null ? ` · ${featuredTime} minutes` : '')}
            </span>
            <h2 id="featured-title">{featured.title}</h2>
            <p>{stripHtml(featured.description) || 'A recipe worth gathering around the table for.'}</p>
            <div className="h-meta-row">
              {featured.difficulty && (
                <span>
                  <Icon name="flame" />
                  {featured.difficulty}
                </span>
              )}
              {featured.servings != null && (
                <span>
                  <Icon name="users" />
                  Serves {featured.servings}
                </span>
              )}
              {featured.prep_time_minutes != null && featured.cook_time_minutes != null && (
                <span>
                  <Icon name="clock" />
                  {featured.prep_time_minutes} min prep · {featured.cook_time_minutes} min cook
                </span>
              )}
            </div>
            <div className="h-feature-actions">
              <button type="button" className="h-btn h-btn-primary h-btn-lg" onClick={startFeatured}>
                <Icon name="play" />
                {featuredProgress ? 'Resume cooking' : 'Start cooking'}
              </button>
              <Link className="h-btn h-btn-ghost h-btn-lg" to={`/recipes/${featured.id}`}>
                See the recipe
              </Link>
            </div>
          </div>
        </section>
      )}

      <section id="catalogue" aria-labelledby="all-recipes-title">
        <div className="h-sec-head">
          <div>
            <h2 id="all-recipes-title">Find your next favourite</h2>
            <p className="count">
              {loading ? 'Loading recipes…' : `${visible.length} of ${recipes.length} recipes · every one open to guests`}
              {favorites.length > 0 ? ` · ${favorites.length} saved` : ''}
            </p>
          </div>
          {!isGuest && (
            <Link to="/add" className="h-btn h-btn-ghost h-btn-sm">
              <Icon name="plus" />
              Add recipe
            </Link>
          )}
        </div>

        <div className="h-chips" role="group" aria-label="Filter recipes">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`h-chip ${filter === f.id ? 'active' : ''}`}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
            >
              {f.label}
              {!loading && <span className="n">{countFor(f.id)}</span>}
            </button>
          ))}
        </div>

        {error && (
          <div className="h-empty" style={{ marginTop: 18 }}>
            <strong>Something went wrong</strong>
            <p>{error}</p>
            <button type="button" className="h-btn h-btn-primary" style={{ marginTop: 18 }} onClick={() => void fetchRecipes()}>
              Try again
            </button>
          </div>
        )}

        {loading ? (
          <div className="h-grid" aria-label="Loading recipes">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-skeleton">
                <div style={{ aspectRatio: '4 / 3', background: 'var(--paper-2)' }} />
                <div style={{ padding: 20 }}>
                  <div style={{ height: 18, width: '70%', borderRadius: 6, background: 'var(--paper-2)' }} />
                  <div style={{ height: 12, width: '100%', borderRadius: 6, background: 'var(--paper-2)', marginTop: 12 }} />
                  <div style={{ height: 12, width: '85%', borderRadius: 6, background: 'var(--paper-2)', marginTop: 8 }} />
                </div>
              </div>
            ))}
          </div>
        ) : !error && visible.length === 0 ? (
          <div className="h-empty" style={{ marginTop: 18 }}>
            <strong>{recipes.length === 0 ? 'No recipes yet' : 'Nothing on the menu for that search'}</strong>
            <p>
              {recipes.length === 0
                ? isGuest
                  ? 'The catalogue is empty right now. Check back soon.'
                  : 'Add your first recipe to get the kitchen going.'
                : 'Try another ingredient, or clear the search and filters to see everything.'}
            </p>
            <div style={{ marginTop: 18, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {recipes.length > 0 && (
                <button
                  type="button"
                  className="h-btn h-btn-primary"
                  onClick={() => {
                    setSearch('');
                    setFilter('All');
                  }}
                >
                  Clear search &amp; filters
                </button>
              )}
              {!isGuest && recipes.length === 0 && (
                <Link to="/add" className="h-btn h-btn-primary">
                  <Icon name="plus" />
                  Add a recipe
                </Link>
              )}
            </div>
          </div>
        ) : (
          !error && (
            <div className="h-grid" id="recipe-grid">
              {visible.map((recipe) => (
                <RecipeCard key={recipe.id} recipe={recipe} />
              ))}
            </div>
          )
        )}
      </section>
    </div>
  );
}
