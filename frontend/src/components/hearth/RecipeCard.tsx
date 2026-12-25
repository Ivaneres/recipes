import { Link, useNavigate } from 'react-router-dom';
import type { Recipe } from '../../types/recipe';
import { useFavorites } from '../../context/FavoritesContext';
import {
  formatDuration,
  getCardProgress,
  stripHtml,
  totalTimeMinutes,
} from '../../utils/recipeDisplay';
import { clearCookProgress } from '../../utils/cookStorage';
import { handleImageError, resolveImageUrl } from '../../utils/imageUrl';
import { Icon } from './Icon';

export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const navigate = useNavigate();
  const fav = isFavorite(recipe.id);
  const progress = getCardProgress(recipe);
  const time = formatDuration(totalTimeMinutes(recipe));
  const description = stripHtml(recipe.description);
  const metaTag = recipe.tags?.[0];

  const startCooking = () => {
    if (progress?.complete) clearCookProgress(recipe.id);
    navigate(`/recipes/${recipe.id}/cook`);
  };

  return (
    <article className="h-card" data-testid={`recipe-card-${recipe.id}`}>
      <Link className="h-card-media" to={`/recipes/${recipe.id}`} aria-label={`View ${recipe.title}`}>
        <img
          src={resolveImageUrl(recipe.cover_image)}
          alt={recipe.title}
          loading="lazy"
          onError={handleImageError}
        />
        {time != null && (
          <span className="h-pill-time">
            <Icon name="clock" />
            {time}
          </span>
        )}
      </Link>
      <button
        type="button"
        className={`h-fav ${fav ? 'on' : ''}`}
        onClick={() => void toggleFavorite(recipe)}
        aria-label={fav ? `Remove ${recipe.title} from favourites` : `Save ${recipe.title} to favourites`}
        aria-pressed={fav}
      >
        <Icon name="heart" />
      </button>

      <div className="h-card-body">
        <h3 className="h-card-title">
          <Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link>
        </h3>
        {description && <p className="h-card-short">{description}</p>}

        <div className="h-card-meta">
          {recipe.difficulty && (
            <span>
              <Icon name="flame" />
              {recipe.difficulty}
            </span>
          )}
          {recipe.servings != null && (
            <span>
              <Icon name="users" />
              Serves {recipe.servings}
            </span>
          )}
          {(recipe.rating_count ?? 0) > 0 && recipe.rating_average != null ? (
            <span>
              <Icon name="star" />
              {recipe.rating_average.toFixed(1)} ({recipe.rating_count})
            </span>
          ) : metaTag ? (
            <span>
              <Icon name="leaf" />
              {metaTag}
            </span>
          ) : null}
        </div>

        {progress && (
          <div className="h-card-progress">
            <span>{progress.complete ? 'Completed' : `Step ${progress.current} / ${progress.total}`}</span>
            <span className="bar">
              <i style={{ width: `${progress.pct}%` }} />
            </span>
          </div>
        )}

        <div className="h-card-actions">
          <button type="button" className="h-btn h-btn-primary h-btn-sm" onClick={startCooking}>
            <Icon name="play" />
            {progress?.complete ? 'Cook again' : progress ? 'Resume cooking' : 'Cook this'}
          </button>
          <Link className="h-btn h-btn-ghost h-btn-sm" to={`/recipes/${recipe.id}`}>
            Details
          </Link>
        </div>
      </div>
    </article>
  );
}
