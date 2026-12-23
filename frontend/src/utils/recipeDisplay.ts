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

export function pickFeaturedRecipe(recipes: Recipe[]): Recipe | null {
  if (!recipes.length) return null;
  const withImage = recipes.filter((r) => !!r.cover_image);
  const pool = withImage.length ? withImage : recipes;
  // Prefer recipes that carry the richer card metadata and real step lists.
  const rich = pool.filter(
    (r) => r.difficulty && r.calories != null && extractSteps(r.instructions || '').length > 1
  );
  const candidates = rich.length ? rich : pool;
  return [...candidates].sort((a, b) => {
    const ratingDiff = (b.rating_average ?? 0) - (a.rating_average ?? 0);
    if (Math.abs(ratingDiff) > 0.01) return ratingDiff;
    return (b.rating_count ?? 0) - (a.rating_count ?? 0);
  })[0];
}

export const FILTERS = [
  { id: 'All', label: 'All recipes' },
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
