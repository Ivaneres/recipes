import type { Recipe } from '../types/recipe';
import { totalTimeMinutes } from './recipeDisplay';

export type CategoryFilterId =
  | 'All'
  | 'under-30'
  | 'vegetarian'
  | 'high-protein'
  | 'one-pot'
  | 'make-ahead'
  | 'no-cook'
  | 'weekend';

type FilterDef = {
  id: Exclude<CategoryFilterId, 'All'>;
  label: string;
  test: (recipe: Recipe) => boolean;
};

function hasTag(recipe: Recipe, wanted: string): boolean {
  return (recipe.tags ?? []).some((tag) => tag.trim().toLowerCase() === wanted.toLowerCase());
}

const FILTER_DEFS: FilterDef[] = [
  {
    id: 'under-30',
    label: 'Under 30 min',
    test: (recipe) => {
      const total = totalTimeMinutes(recipe);
      return total != null && total <= 30;
    },
  },
  {
    id: 'vegetarian',
    label: 'Meat-free',
    test: (recipe) => hasTag(recipe, 'Vegetarian') || hasTag(recipe, 'Vegan'),
  },
  { id: 'high-protein', label: 'High protein', test: (recipe) => hasTag(recipe, 'High protein') },
  {
    id: 'one-pot',
    label: 'One pot',
    test: (recipe) => hasTag(recipe, 'One pot') || hasTag(recipe, 'One pan'),
  },
  { id: 'make-ahead', label: 'Make ahead', test: (recipe) => hasTag(recipe, 'Make ahead') },
  { id: 'no-cook', label: 'No cook', test: (recipe) => hasTag(recipe, 'No cook') },
  { id: 'weekend', label: 'Weekend', test: (recipe) => hasTag(recipe, 'Weekend') },
];

/** Up to four useful filters for a category: never empty, never matching everything. */
export function getCategoryFilters(recipes: Recipe[]): Array<{ id: CategoryFilterId; label: string }> {
  const filters: Array<{ id: CategoryFilterId; label: string }> = [{ id: 'All', label: 'All' }];
  if (recipes.length < 2) return filters;
  for (const def of FILTER_DEFS) {
    const count = recipes.filter(def.test).length;
    if (count > 0 && count < recipes.length && filters.length <= 4) {
      filters.push({ id: def.id, label: def.label });
    }
  }
  return filters;
}

export function filterCategoryRecipes(recipes: Recipe[], filterId: CategoryFilterId): Recipe[] {
  if (filterId === 'All') return recipes;
  const def = FILTER_DEFS.find((item) => item.id === filterId);
  return def ? recipes.filter(def.test) : recipes;
}

export type CategoryTileSpan = { columns: number; rows?: number };

/**
 * Bento spans for a dynamic category count (12-column grid).
 * The first category is always the large anchor tile; with 6 or 7 categories
 * the remaining rows fill all 12 columns neatly.
 */
export function getCategoryTileSpan(index: number, total: number): CategoryTileSpan {
  if (total <= 0) return { columns: 12 };
  if (total === 1) return { columns: 12 };
  if (total === 2) return { columns: 6 };
  if (total === 3) return index === 0 ? { columns: 12 } : { columns: 6 };
  if (total === 4) return index === 0 ? { columns: 12 } : { columns: 4 };
  if (total <= 7) {
    // 5-7 categories: 7/5/5 + a final row of evenly sized tiles.
    if (index === 0) return { columns: 7, rows: 2 };
    if (index === 1 || index === 2) return { columns: 5 };
    const remaining = total - 3;
    if (remaining === 2) return { columns: 6 };
    if (remaining === 3) return { columns: 4 };
    return { columns: 3 };
  }

  // 8+ categories: 6/6/6 anchor, then rows of 3 (4 cols), ending in pairs
  // (6 cols) so a lone shrink-wrapped full-width tile never appears.
  if (index === 0) return { columns: 6, rows: 2 };
  if (index === 1 || index === 2) return { columns: 6 };
  const remaining = total - 3;
  let rowsOfThree = Math.floor(remaining / 3);
  const leftover = remaining % 3;
  if (leftover === 1 && rowsOfThree > 0) rowsOfThree -= 1;
  const position = index - 3;
  return { columns: position < rowsOfThree * 3 ? 4 : 6 };
}
