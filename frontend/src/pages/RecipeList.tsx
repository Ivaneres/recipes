import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { RecipeCard } from '../components/hearth/RecipeCard';
import { Icon } from '../components/hearth/Icon';
import type { Recipe } from '../types/recipe';
import {
  FILTERS,
  type FilterId,
  featuredPickSlot,
  featuredRecipeCandidates,
  formatDuration,
  getCardProgress,
  matchesFilter,
  nextFeaturedRecipe,
  pickFeaturedRecipe,
  stripHtml,
  totalTimeMinutes,
} from '../utils/recipeDisplay';
import { clearCookProgress, loadCookProgress } from '../utils/cookStorage';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';

type RecipeScope = 'all' | 'mine' | 'favourites';

export default function RecipeList() {
  const { isGuest, user } = useAuth();
  const { favorites, loading: favoritesLoading } = useFavorites();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [recipes, setRecipes] = React.useState<Recipe[]>([]);
  const requestedScope = searchParams.get('view');
  const scope: RecipeScope =
    requestedScope === 'favourites' || (requestedScope === 'mine' && !isGuest)
      ? requestedScope
      : 'all';
  const [search, setSearch] = React.useState('');
  const [filter, setFilter] = React.useState<FilterId>('All');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [featuredSelection, setFeaturedSelection] = React.useState<{ key: string; id: number } | null>(
    null
  );
  const [taggingUntagged, setTaggingUntagged] = React.useState(false);
  const [tagProgress, setTagProgress] = React.useState({ done: 0, total: 0 });
  const [tagNotice, setTagNotice] = React.useState<{ kind: 'success' | 'error'; message: string } | null>(null);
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

  const myRecipes = React.useMemo(
    () => recipes.filter((recipe) => user?.id != null && recipe.created_by === user.id),
    [recipes, user?.id]
  );
  const untaggedMine = React.useMemo(
    () => myRecipes.filter((recipe) => (recipe.tags ?? []).length === 0),
    [myRecipes]
  );
  const isMine = scope === 'mine' && !isGuest;
  const isFavourites = scope === 'favourites';
  const scopedRecipes = isFavourites ? favorites : isMine ? myRecipes : recipes;
  const scopeLoading = loading || (isFavourites && favoritesLoading);
  const setScope = (next: RecipeScope) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'all') params.delete('view');
    else params.set('view', next);
    setSearchParams(params, { replace: true });
  };

  const handleAutoTagUntagged = async () => {
    if (taggingUntagged || untaggedMine.length === 0) return;
    const targets = untaggedMine;
    setTaggingUntagged(true);
    setTagNotice(null);
    setTagProgress({ done: 0, total: targets.length });
    let done = 0;
    let failed = 0;
    let failureMessage = '';
    for (const recipe of targets) {
      try {
        const response = await api.post<Recipe>(`/recipes/${recipe.id}/retag`);
        setRecipes((prev) => prev.map((item) => (item.id === recipe.id ? response.data : item)));
        done += 1;
        setTagProgress({ done, total: targets.length });
      } catch (err: unknown) {
        failed += 1;
        const response = (err as {
          response?: { status?: number; data?: { detail?: unknown } };
        })?.response;
        const detail = response?.data?.detail;
        failureMessage =
          typeof detail === 'string' ? detail : 'Could not auto-tag one of your recipes. Try again in a moment.';
        if (response?.status === 401 || response?.status === 403 || response?.status === 502 || response?.status === 503) {
          break;
        }
      }
    }
    setTaggingUntagged(false);
    if (failureMessage) {
      const left = targets.length - done;
      const prefix =
        done > 0
          ? `Tagged ${done} recipe${done === 1 ? '' : 's'}. ${failed} failed${left > failed ? `, ${left} left` : ''}: `
          : '';
      setTagNotice({ kind: 'error', message: `${prefix}${failureMessage}` });
    } else if (done > 0) {
      setTagNotice({
        kind: 'success',
        message: `Tagged ${done} untagged recipe${done === 1 ? '' : 's'}.`,
      });
    }
  };

  const query = search.trim().toLowerCase();
  const visible = scopedRecipes.filter((recipe) => {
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

  const now = new Date();
  const featuredSlot = featuredPickSlot(now);
  const featuredKey = `${scope}:${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${featuredSlot.id}`;
  const defaultFeatured = pickFeaturedRecipe(scopedRecipes, now);
  const featuredCandidates = featuredRecipeCandidates(scopedRecipes, now);
  const lockedFeatured =
    featuredSelection?.key === featuredKey
      ? scopedRecipes.find((recipe) => recipe.id === featuredSelection.id) ?? null
      : null;
  const featured = lockedFeatured ?? defaultFeatured;
  const canRotateFeatured =
    featuredCandidates.length > 1 ||
    (featuredCandidates.length === 1 && featuredCandidates[0].id !== featured?.id);
  const featuredLabel = featuredSlot.label;
  const featuredProgress = featured ? getCardProgress(featured) : null;
  const featuredTime = featured ? formatDuration(totalTimeMinutes(featured)) : null;

  React.useEffect(() => {
    if (!featured) return;
    if (featuredSelection?.key === featuredKey && featuredSelection.id === featured.id) return;
    // Keep the current pick stable when recipes are re-tagged or otherwise updated.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFeaturedSelection({ key: featuredKey, id: featured.id });
  }, [featured, featuredKey, featuredSelection]);

  const rotateFeatured = () => {
    if (!featured) return;
    const next = nextFeaturedRecipe(scopedRecipes, featured.id, now);
    if (!next || next.id === featured.id) return;
    setFeaturedSelection({ key: featuredKey, id: next.id });
  };

  const resumeItem = scopedRecipes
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
    if (id === 'All') return scopedRecipes.length;
    return scopedRecipes.filter((r) => matchesFilter(r, id)).length;
  };

  return (
    <div className="h-wrap h-page">
      <section className="h-intro">
        <div className="h-intro-copy">
          <h1>
            What are you in the <em>mood</em> for?
          </h1>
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

      <div className="h-scope-row">
        <div className="h-scope-switch" role="group" aria-label="Recipe view">
          <button
            type="button"
            className={scope === 'all' ? 'active' : ''}
            onClick={() => setScope('all')}
            aria-pressed={scope === 'all'}
          >
            All recipes
            {!loading && <span className="n">{recipes.length}</span>}
          </button>
          {!isGuest && (
            <button
              type="button"
              className={scope === 'mine' ? 'active' : ''}
              onClick={() => setScope('mine')}
              aria-pressed={scope === 'mine'}
            >
              My recipes
              {!loading && <span className="n">{myRecipes.length}</span>}
            </button>
          )}
          <button
            type="button"
            className={scope === 'favourites' ? 'active' : ''}
            onClick={() => setScope('favourites')}
            aria-pressed={scope === 'favourites'}
          >
            Your favourites
            {!favoritesLoading && <span className="n">{favorites.length}</span>}
          </button>
        </div>
      </div>

      {resumeItem && (
        <section className="h-resume" aria-label="Continue cooking">
          <img src={resolveImageUrl(resumeItem.recipe.cover_image)} alt="" onError={handleImageError} />
          <div className="h-resume-copy">
            <span className="h-eyebrow">Pick up where you left off</span>
            <strong>{resumeItem.recipe.title}</strong>
            <div className="h-resume-meta">
              {resumeItem.progress.done} of {resumeItem.progress.total} steps done
              {formatDuration(totalTimeMinutes(resumeItem.recipe)) != null
                ? ` · ${formatDuration(totalTimeMinutes(resumeItem.recipe))} total`
                : ''}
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

      {!scopeLoading && !error && featured && (
        <section className="h-feature" aria-labelledby="featured-title">
          <Link className="h-feature-img" to={`/recipes/${featured.id}`} aria-label={`View ${featured.title}`}>
            <img
              src={resolveImageUrl(featured.cover_image)}
              alt={featured.title}
              onError={handleImageError}
            />
            <span className="h-feature-badge">
              <Icon name="spark" />
              {featuredLabel}
            </span>
          </Link>
          <div className="h-feature-body">
            <div className="h-feature-top">
              <span className="h-eyebrow">
                {(featured.tags?.[0] ?? 'Recipe') + (featuredTime != null ? ` · ${featuredTime}` : '')}
              </span>
              <button
                type="button"
                className="h-btn h-btn-ghost h-btn-sm"
                onClick={rotateFeatured}
                disabled={!canRotateFeatured}
                aria-label="Show another featured recipe"
              >
                <Icon name="shuffle" size={14} />
                Another pick
              </button>
            </div>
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
                  {formatDuration(featured.prep_time_minutes)} prep · {formatDuration(featured.cook_time_minutes)} cook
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
            <h2 id="all-recipes-title">
              {isFavourites ? 'Your favourites' : isMine ? 'Your recipes' : 'Find your next favourite'}
            </h2>
            <p className="count">
              {scopeLoading ? 'Loading recipes…' : `${visible.length} of ${scopedRecipes.length} recipes`}
              {!isFavourites && favorites.length > 0 ? ` · ${favorites.length} saved` : ''}
            </p>
          </div>
          {!isGuest && (
            <div className="h-sec-actions">
              {isMine && untaggedMine.length > 0 && (
                <button
                  type="button"
                  className="h-btn h-btn-ghost h-btn-sm"
                  onClick={() => void handleAutoTagUntagged()}
                  disabled={taggingUntagged}
                >
                  <Icon name="spark" />
                  {taggingUntagged
                    ? `Tagging ${Math.min(tagProgress.done + 1, tagProgress.total)}/${tagProgress.total}…`
                    : `Auto-tag ${untaggedMine.length} untagged`}
                </button>
              )}
              <Link to="/add" className="h-btn h-btn-ghost h-btn-sm">
                <Icon name="plus" />
                Add recipe
              </Link>
            </div>
          )}
        </div>

        {isMine && tagNotice && (
          <div
            className={`h-tag-notice ${tagNotice.kind === 'error' ? 'is-error' : ''}`}
            role="status"
            aria-live="polite"
          >
            <Icon name={tagNotice.kind === 'error' ? 'x' : 'spark'} size={14} />
            <span>{tagNotice.message}</span>
          </div>
        )}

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
              {!scopeLoading && <span className="n">{countFor(f.id)}</span>}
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

        {scopeLoading ? (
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
            <strong>
              {scopedRecipes.length === 0
                ? isFavourites
                  ? 'No favourites yet'
                  : isMine
                    ? 'No recipes of your own yet'
                    : 'No recipes yet'
                : 'Nothing on the menu for that search'}
            </strong>
            <p>
              {scopedRecipes.length === 0
                ? isFavourites
                  ? isGuest
                    ? 'Tap the heart on any recipe card to keep it here on this device.'
                    : 'Tap the heart on any recipe card and your favourites will wait for you here.'
                  : isMine
                    ? 'Add your first recipe and it will show up here.'
                    : isGuest
                      ? 'The catalogue is empty right now. Check back soon.'
                      : 'Add your first recipe to get the kitchen going.'
                : 'Try another ingredient, or clear the search and filters to see everything.'}
            </p>
            <div style={{ marginTop: 18, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {scopedRecipes.length > 0 && (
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
              {isFavourites && scopedRecipes.length === 0 && (
                <button
                  type="button"
                  className="h-btn h-btn-primary"
                  onClick={() => {
                    setSearch('');
                    setFilter('All');
                    setScope('all');
                  }}
                >
                  <Icon name="book" />
                  Browse all recipes
                </button>
              )}
              {!isGuest && !isFavourites && scopedRecipes.length === 0 && (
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
