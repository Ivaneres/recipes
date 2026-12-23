import { describe, expect, it } from 'vitest';
import { matchesFilter, parseStepTimer, splitIngredientDisplay, totalTimeMinutes } from './recipeDisplay';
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
});
