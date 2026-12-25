import type { Ingredient, Recipe } from '../types/recipe';
import { extractSteps } from './recipeSteps';
import { loadCookProgress } from './cookStorage';

export function stripHtml(value: string | null | undefined): string {
  if (!value) return '';
  if (!/<[a-z][\s\S]*>/i.test(value)) return value.trim();
  const tmp = document.createElement('div');
  tmp.innerHTML = value;
  return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
}

export function caseInsensitiveTagMatch(tag: string, wanted: string): boolean {
  return tag.trim().toLowerCase() === wanted.trim().toLowerCase();
}

export function totalTimeMinutes(recipe: Pick<Recipe, 'prep_time_minutes' | 'cook_time_minutes'>): number | null {
  const parts = [recipe.prep_time_minutes, recipe.cook_time_minutes].filter(
    (v): v is number => typeof v === 'number'
  );
  if (!parts.length) return null;
  return parts.reduce((sum, v) => sum + v, 0);
}

/** Formats a minute count as "45 min", "1 hr", or "1 hr 30 min". */
export function formatDuration(minutes: number | null | undefined): string | null {
  if (minutes == null || !Number.isFinite(minutes)) return null;
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  return mins === 0 ? `${hours} hr` : `${hours} hr ${mins} min`;
}

export function formatAmount(n: number): string {
  if (!Number.isFinite(n)) return '';
  return n % 1 === 0 ? String(n) : String(Math.round(n * 100) / 100);
}

export function ingredientDisplay(ing: Ingredient, scale = 1): string {
  const amount = ing.quantity != null ? formatAmount(ing.quantity * scale) : '';
  return [amount, ing.unit, ing.name].filter(Boolean).join(' ');
}

export function splitIngredientDisplay(ing: Ingredient, scale = 1): { amount: string; rest: string } {
  const prefix: string[] = [];
  if (ing.quantity != null) prefix.push(formatAmount(ing.quantity * scale));
  if (ing.unit) prefix.push(ing.unit);
  return { amount: prefix.join(' '), rest: ing.name };
}

/** Best-effort timer extraction from a free-form step ("bake for 25 minutes"). */
export function parseStepTimer(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = text.match(
    /(\d+(?:\.\d+)?)\s*(?:[-–—]|to)?\s*(?:(\d+(?:\.\d+)?)\s*)?(hours?|hrs?|minutes?|mins?)\b/i
  );
  if (!match) return null;
  const value = parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[3].toLowerCase();
  const minutes = unit.startsWith('h') ? value * 60 : value;
  const rounded = Math.max(1, Math.round(minutes));
  return rounded <= 600 ? rounded : null;
}

export type CardProgress = {
  done: number;
  total: number;
  current: number;
  pct: number;
  complete: boolean;
};

export function getCardProgress(recipe: Pick<Recipe, 'id' | 'instructions'>): CardProgress | null {
  const progress = loadCookProgress(recipe.id);
  if (!progress) return null;
  const total = Math.max(1, extractSteps(recipe.instructions || '').length);
  const done = progress.checkedSteps?.length ?? 0;
  const started = done > 0 || (progress.stepIndex ?? 0) > 0 || (progress.checkedIngredients?.length ?? 0) > 0;
  if (!started) return null;
  const current = Math.min((progress.stepIndex ?? 0) + 1, total);
  return {
    done,
    total,
    current,
    pct: Math.min(100, Math.round((done / total) * 100)),
    complete: done >= total,
  };
}

export type FeaturedPickSlot = {
  id: 'morning' | 'midday' | 'afternoon' | 'evening' | 'late' | 'weekend';
  label: string;
  order: number;
  preferredTags: string[];
  /** Optional cap so a daypart never features a recipe that takes too long. */
  maxTotalMinutes?: number;
};

/** Local time-of-day / weekend context used to label and choose the featured recipe. */
export function featuredPickSlot(now: Date = new Date()): FeaturedPickSlot {
  const day = now.getDay();
  const hour = now.getHours();
  if (day === 0 || day === 6) {
    return {
      id: 'weekend',
      label: 'Weekend pick',
      order: 5,
      preferredTags: ['Weekend', 'Baking'],
    };
  }
  if (hour >= 5 && hour < 11) {
    return {
      id: 'morning',
      label: 'Morning pick',
      order: 0,
      preferredTags: ['Breakfast', 'Brunch'],
    };
  }
  if (hour >= 11 && hour < 15) {
    return {
      id: 'midday',
      label: 'Midday pick',
      order: 1,
      preferredTags: ['Lunch', 'Dinner', 'No cook', 'Under 30'],
    };
  }
  if (hour >= 15 && hour < 18) {
    return {
      id: 'afternoon',
      label: 'Afternoon pick',
      order: 2,
      preferredTags: ['Baking', 'No cook', 'Under 30'],
      // Weekday afternoons should suggest something practical, not a 3-hour project.
      maxTotalMinutes: 45,
    };
  }
  if (hour >= 18 && hour < 22) {
    return {
      id: 'evening',
      label: "Tonight's pick",
      order: 3,
      preferredTags: ['Dinner', 'Weeknight', 'One pot'],
    };
  }
  return {
    id: 'late',
    label: 'Late-night pick',
    order: 4,
    preferredTags: ['No cook', 'Under 30'],
  };
}

export function featuredPickLabel(now: Date = new Date()): string {
  return featuredPickSlot(now).label;
}

/** Ordered recipes eligible for the featured pick in the current time slot. */
export function featuredRecipeCandidates(recipes: Recipe[], now: Date = new Date()): Recipe[] {
  if (!recipes.length) return [];
  const withImage = recipes.filter((r) => !!r.cover_image);
  const pool = withImage.length ? withImage : recipes;
  // Prefer recipes that carry the richer card metadata and real step lists.
  const rich = pool.filter(
    (r) => r.difficulty && r.calories != null && extractSteps(r.instructions || '').length > 1
  );
  let candidates = rich.length ? rich : pool;
  const slot = featuredPickSlot(now);
  if (slot.maxTotalMinutes != null) {
    const limit = slot.maxTotalMinutes;
    const fitsLimit = (list: Recipe[]) =>
      list.filter((r) => {
        const total = totalTimeMinutes(r);
        return total != null && total <= limit;
      });
    candidates = fitsLimit(candidates);
    // Don't let a short non-"rich" recipe lose to nothing if all rich ones are long.
    if (!candidates.length) candidates = fitsLimit(pool);
    if (!candidates.length) return [];
  }
  const preferred = new Set(slot.preferredTags.map((t) => t.trim().toLowerCase()));
  const slotMatches = candidates.filter((r) =>
    (r.tags ?? []).some((t) => preferred.has(t.trim().toLowerCase()))
  );
  // Use the context-specific pool when there is enough choice to keep rotating.
  const contenders = slotMatches.length >= 2 ? slotMatches : candidates;
  return [...contenders].sort((a, b) => {
    const ratingDiff = (b.rating_average ?? 0) - (a.rating_average ?? 0);
    if (Math.abs(ratingDiff) > 0.01) return ratingDiff;
    const countDiff = (b.rating_count ?? 0) - (a.rating_count ?? 0);
    if (countDiff !== 0) return countDiff;
    return a.id - b.id;
  });
}

export function pickFeaturedRecipe(
  recipes: Recipe[],
  now: Date = new Date(),
  rotationOffset = 0
): Recipe | null {
  const sorted = featuredRecipeCandidates(recipes, now);
  if (!sorted.length) return null;
  const slot = featuredPickSlot(now);
  // Deterministic rotation: varies by calendar day and time-of-day slot, but
  // stays stable while the user browses on the same day/daypart.
  const epochDay = Math.floor(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000
  );
  const index =
    (((epochDay + slot.order + rotationOffset) % sorted.length) + sorted.length) % sorted.length;
  return sorted[index];
}

/** Next eligible featured recipe after `currentId`, wrapping around the list. */
export function nextFeaturedRecipe(
  recipes: Recipe[],
  currentId: number | null,
  now: Date = new Date()
): Recipe | null {
  const candidates = featuredRecipeCandidates(recipes, now);
  if (!candidates.length) return null;
  const currentIndex = currentId == null ? -1 : candidates.findIndex((r) => r.id === currentId);
  if (currentIndex === -1) return candidates[0];
  return candidates[(currentIndex + 1) % candidates.length];
}

export const FILTERS = [
  { id: 'All', label: 'All' },
  { id: 'Under 30', label: 'Under 30 min' },
  { id: 'Vegetarian', label: 'Vegetarian' },
  { id: 'High protein', label: 'High protein' },
  { id: 'Baking', label: 'Baking' },
  { id: 'No cook', label: 'No cook' },
] as const;

export type FilterId = (typeof FILTERS)[number]['id'];

export function matchesFilter(recipe: Recipe, filter: FilterId): boolean {
  if (filter === 'All') return true;
  if (filter === 'Under 30') {
    const total = totalTimeMinutes(recipe);
    return total != null && total <= 30;
  }
  return (recipe.tags ?? []).some((t) => caseInsensitiveTagMatch(t, filter));
}
