import { describe, expect, it } from 'vitest';
import {
  featuredPickLabel,
  formatDuration,
  matchesFilter,
  nextFeaturedRecipe,
  parseStepTimer,
  pickFeaturedRecipe,
  splitIngredientDisplay,
  totalTimeMinutes,
} from './recipeDisplay';
import type { Recipe } from '../types/recipe';

describe('recipeDisplay helpers', () => {
  it('parses common step durations into minutes', () => {
    expect(parseStepTimer('Bake for 25 minutes until set.')).toBe(25);
    expect(parseStepTimer('Simmer for 8–10 minutes')).toBe(8);
    expect(parseStepTimer('Roast for 1 hour')).toBe(60);
    expect(parseStepTimer('Stir well and serve')).toBeNull();
  });

  it('adds available prep and cook time', () => {
    expect(totalTimeMinutes({ prep_time_minutes: 10, cook_time_minutes: 15 })).toBe(25);
    expect(totalTimeMinutes({ prep_time_minutes: null, cook_time_minutes: 20 })).toBe(20);
    expect(totalTimeMinutes({ prep_time_minutes: null, cook_time_minutes: null })).toBeNull();
  });

  it('formats durations with hours for 60 minutes or more', () => {
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(59)).toBe('59 min');
    expect(formatDuration(60)).toBe('1 hr');
    expect(formatDuration(90)).toBe('1 hr 30 min');
    expect(formatDuration(125)).toBe('2 hr 5 min');
    expect(formatDuration(120)).toBe('2 hr');
  });

  it('splits scaled ingredient amounts from names', () => {
    expect(splitIngredientDisplay({ name: 'rice', quantity: 150, unit: 'g' }, 2)).toEqual({
      amount: '300 g',
      rest: 'rice',
    });
  });

  it('matches Under 30 by total time and other filters by tag', () => {
    const base: Recipe = { id: 1, title: 'Test', cover_image: null, prep_time_minutes: 10, cook_time_minutes: 15 };
    expect(matchesFilter(base, 'Under 30')).toBe(true);
    expect(matchesFilter(base, 'Vegetarian')).toBe(false);
    expect(matchesFilter({ ...base, tags: ['vegetarian'] }, 'Vegetarian')).toBe(true);
    expect(matchesFilter({ ...base, cook_time_minutes: 40 }, 'Under 30')).toBe(false);
  });

  it('labels the featured pick for time of day and weekends', () => {
    expect(featuredPickLabel(new Date(2026, 11, 24, 9, 0))).toBe('Morning pick');
    expect(featuredPickLabel(new Date(2026, 11, 24, 12, 0))).toBe('Midday pick');
    expect(featuredPickLabel(new Date(2026, 11, 24, 16, 0))).toBe('Afternoon pick');
    expect(featuredPickLabel(new Date(2026, 11, 24, 19, 0))).toBe("Tonight's pick");
    expect(featuredPickLabel(new Date(2026, 11, 24, 23, 0))).toBe('Late-night pick');
    expect(featuredPickLabel(new Date(2026, 11, 26, 19, 0))).toBe('Weekend pick');
  });

  it('varies the featured recipe by day and daypart while staying stable within a slot', () => {
    const richRecipe = (id: number, tags: string[], overrides: Partial<Recipe> = {}): Recipe => ({
      id,
      title: `Recipe ${id}`,
      cover_image: `/images/${id}.jpg`,
      description: `Description ${id}`,
      instructions: '1. Prep.\n\n2. Cook.\n\n3. Serve.',
      difficulty: 'Easy',
      calories: 400,
      prep_time_minutes: 10,
      cook_time_minutes: 20,
      tags,
      rating_average: 4,
      rating_count: 2,
      ...overrides,
    });
    const recipes = [
      richRecipe(1, ['Dinner', 'Weeknight']),
      richRecipe(2, ['Dinner']),
      richRecipe(3, ['Weeknight']),
      richRecipe(4, ['Breakfast']),
      richRecipe(5, ['Breakfast']),
      richRecipe(6, ['Weekend']),
      richRecipe(7, ['Weekend']),
    ];

    const evening = new Date(2026, 11, 24, 19, 0);
    const sameSlotLater = new Date(2026, 11, 24, 21, 0);
    const nextEvening = new Date(2026, 11, 25, 19, 0);
    const morning = new Date(2026, 11, 24, 9, 0);
    const weekend = new Date(2026, 11, 26, 12, 0);

    const eveningPick = pickFeaturedRecipe(recipes, evening);
    expect(eveningPick).not.toBeNull();
    expect(['Dinner', 'Weeknight']).toContain(eveningPick?.tags?.[0]);
    expect(pickFeaturedRecipe(recipes, sameSlotLater)?.id).toBe(eveningPick?.id);
    expect(pickFeaturedRecipe(recipes, nextEvening)?.id).not.toBe(eveningPick?.id);
    expect(pickFeaturedRecipe(recipes, morning)?.tags?.[0]).toBe('Breakfast');
    expect(pickFeaturedRecipe(recipes, weekend)?.tags?.[0]).toBe('Weekend');
    expect(pickFeaturedRecipe(recipes, evening)?.id).toBe(eveningPick?.id);
  });

  it('can rotate to the next featured recipe explicitly', () => {
    const richRecipe = (id: number, tags: string[]): Recipe => ({
      id,
      title: `Recipe ${id}`,
      cover_image: `/images/${id}.jpg`,
      description: `Description ${id}`,
      instructions: '1. Prep.\n\n2. Cook.\n\n3. Serve.',
      difficulty: 'Easy',
      calories: 400,
      prep_time_minutes: 10,
      cook_time_minutes: 20,
      tags,
      rating_average: 4,
      rating_count: 2,
    });
    const recipes = [richRecipe(1, ['Dinner']), richRecipe(2, ['Dinner']), richRecipe(3, ['Dinner'])];
    const evening = new Date(2026, 11, 24, 19, 0);
    const first = pickFeaturedRecipe(recipes, evening);
    expect(first).not.toBeNull();
    const second = nextFeaturedRecipe(recipes, first!.id, evening);
    expect(second?.id).not.toBe(first?.id);
    const third = nextFeaturedRecipe(recipes, second!.id, evening);
    expect(new Set([first!.id, second!.id, third!.id]).size).toBe(3);
  });

  it('keeps weekday afternoon picks to recipes under 45 minutes', () => {
    const richRecipe = (id: number, tags: string[], minutes: number): Recipe => ({
      id,
      title: `Recipe ${id}`,
      cover_image: `/images/${id}.jpg`,
      description: `Description ${id}`,
      instructions: '1. Prep.\n\n2. Cook.\n\n3. Serve.',
      difficulty: 'Easy',
      calories: 400,
      prep_time_minutes: 10,
      cook_time_minutes: minutes,
      tags,
      rating_average: 4,
      rating_count: 2,
    });
    const longRecipe = richRecipe(1, ['Baking', 'No cook', 'Under 30'], 180);
    const shortRecipe = richRecipe(2, ['No cook', 'Under 30'], 20);
    const otherShortRecipe = richRecipe(3, ['Baking'], 30);
    const weekdayAfternoon = new Date(2026, 11, 24, 16, 0); // Thursday 4pm

    const pick = pickFeaturedRecipe([longRecipe, shortRecipe, otherShortRecipe], weekdayAfternoon);
    expect(pick).not.toBeNull();
    expect(pick?.id).not.toBe(longRecipe.id);
    expect([shortRecipe.id, otherShortRecipe.id]).toContain(pick?.id);

    expect(pickFeaturedRecipe([longRecipe], weekdayAfternoon)).toBeNull();
    // Weekends keep their broader pool and can still feature a longer project recipe.
    const weekendAfternoon = new Date(2026, 11, 26, 16, 0);
    expect(pickFeaturedRecipe([longRecipe], weekendAfternoon)?.id).toBe(longRecipe.id);
  });
});
