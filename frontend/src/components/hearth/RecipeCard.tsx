import { Link } from 'react-router-dom';
import type { Recipe } from '../../types/recipe';
import { useFavorites } from '../../context/FavoritesContext';
import { useCollections } from '../../context/CollectionsContext';
import {
  formatDuration,
  getCardProgress,
  stripHtml,
  totalTimeMinutes,
} from '../../utils/recipeDisplay';
import { handleImageError, resolveImageUrl } from '../../utils/imageUrl';
import { Icon } from './Icon';

export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const { openAddSheet } = useCollections();
  const fav = isFavorite(recipe.id);
  const progress = getCardProgress(recipe);
  const time = formatDuration(totalTimeMinutes(recipe));
  const description = stripHtml(recipe.description);
  const tags = recipe.tags ?? [];
  const visibleTags = tags.slice(0, 3);
  const hiddenTags = tags.slice(3);

  return (
    <article className="h-card" data-testid={`recipe-card-${recipe.id}`}>
      <Link className="h-card-media" to={`/recipes/${recipe.id}`} aria-label={`View ${recipe.title}`}>
        <img
          src={resolveImageUrl(recipe.cover_image)}
          alt={recipe.title}
          loading="lazy"
          onError={handleImageError}
        />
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
      <button
        type="button"
        className="h-collect"
        onClick={() => openAddSheet(recipe)}
        aria-label={`Add ${recipe.title} to a collection`}
        title="Add to collection"
      >
        <Icon name="layers" />
      </button>

      <div className="h-card-body">
        <h3 className="h-card-title">
          <Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link>
        </h3>
        {description && <p className="h-card-short">{description}</p>}

        <div className="h-card-footer">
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
            {time != null && (
              <span>
                <Icon name="clock" />
                {time}
              </span>
            )}
            {(recipe.rating_count ?? 0) > 0 && recipe.rating_average != null ? (
              <span>
                <Icon name="star" />
                {recipe.rating_average.toFixed(1)} ({recipe.rating_count})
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

          {tags.length > 0 && (
            <div className="h-card-tags">
              {visibleTags.map((tag, index) => (
                <span key={`${tag}-${index}`} className="h-card-tag">
                  {tag}
                </span>
              ))}
              {hiddenTags.length > 0 && (
                <span
                  className="h-card-tag h-card-tag-more"
                  title={hiddenTags.join(', ')}
                  aria-label={`${hiddenTags.length} more tag${hiddenTags.length === 1 ? '' : 's'}: ${hiddenTags.join(', ')}`}
                >
                  +{hiddenTags.length}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
