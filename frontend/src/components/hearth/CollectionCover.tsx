import type { Recipe } from '../../types/recipe';
import { handleImageError, resolveImageUrl } from '../../utils/imageUrl';
import { Icon } from './Icon';

export function CollectionCover({ recipes }: { recipes: Recipe[] }) {
  const items = recipes.slice(0, 4);
  if (!items.length) {
    return (
      <div className="h-col-cover zero" aria-hidden="true">
        <Icon name="layers" />
      </div>
    );
  }
  const layout = items.length === 1 ? 'one' : items.length === 2 ? 'two' : items.length === 3 ? 'three' : 'four';
  return (
    <div className={`h-col-cover ${layout}`} aria-hidden="true">
      {items.map((recipe) => (
        <img
          key={recipe.id}
          src={resolveImageUrl(recipe.cover_image)}
          alt=""
          loading="lazy"
          onError={handleImageError}
        />
      ))}
    </div>
  );
}
