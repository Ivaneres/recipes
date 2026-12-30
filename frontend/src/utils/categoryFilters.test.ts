import { describe, expect, it } from 'vitest';
import type { Recipe } from '../types/recipe';
import {
  filterCategoryRecipes,
  getCategoryFilters,
  getCategoryTileSpan,
} from './categoryFilters';

function recipe(id: number, title: string, tags: string[], prep: number, cook: number): Recipe {
  return {
    id,
    title,
    cover_image: null,
    description: null,
    ingredients: [],
    instructions: null,
    prep_time_minutes: prep,
    cook_time_minutes: cook,
    servings: 2,
    difficulty: null,
    calories: null,
    source_url: null,
    is_private: false,
    created_by: 1,
    tags,
  };
}

describe('category filters', () => {
  it('shows at most four useful filters and omits ones that match everything', () => {
    const recipes = [
      recipe(1, 'Soup', ['Dinner', 'Vegetarian', 'One pot', 'Under 30'], 5, 20),
      recipe(2, 'Curry', ['Dinner', 'Vegetarian', 'High protein', 'One pot'], 10, 25),
      recipe(3, 'Pasta', ['Dinner', 'High protein', 'Make ahead'], 10, 30),
      recipe(4, 'Salad', ['Dinner', 'Vegetarian', 'No cook', 'Weekend'], 10, 0),
      recipe(5, 'Roast', ['Dinner', 'Weekend'], 15, 60),
    ];
    const filters = getCategoryFilters(recipes);
    expect(filters.map((f) => f.id)).toEqual(['All', 'under-30', 'vegetarian', 'high-protein', 'one-pot']);
    expect(filters.every((f) => !('count' in f))).toBe(true);

    const allVegan = [
      recipe(1, 'A', ['Vegan'], 1, 1),
      recipe(2, 'B', ['Vegan'], 20, 20),
    ];
    expect(getCategoryFilters(allVegan).map((f) => f.id)).toEqual(['All', 'under-30']);
  });

  it('treats Vegan as Meat-free and filters in place', () => {
    const recipes = [
      recipe(1, 'Beans', ['Vegan', 'One pot'], 5, 20),
      recipe(2, 'Chicken', ['High protein', 'One pan'], 5, 20),
      recipe(3, 'Cake', ['Vegetarian', 'Weekend'], 15, 40),
    ];
    expect(filterCategoryRecipes(recipes, 'vegetarian').map((r) => r.id)).toEqual([1, 3]);
    expect(filterCategoryRecipes(recipes, 'one-pot').map((r) => r.id)).toEqual([1, 2]);
    expect(filterCategoryRecipes(recipes, 'unknown' as never)).toHaveLength(3);
  });

  it('lays out six and seven categories cleanly on a 12-column grid', () => {
    const six = Array.from({ length: 6 }, (_, i) => getCategoryTileSpan(i, 6));
    expect(six).toEqual([
      { columns: 7, rows: 2 },
      { columns: 5 },
      { columns: 5 },
      { columns: 4 },
      { columns: 4 },
      { columns: 4 },
    ]);
    const seven = Array.from({ length: 7 }, (_, i) => getCategoryTileSpan(i, 7));
    expect(seven.slice(3)).toEqual([
      { columns: 3 },
      { columns: 3 },
      { columns: 3 },
      { columns: 3 },
    ]);
    expect(getCategoryTileSpan(0, 1)).toEqual({ columns: 12 });
    expect(getCategoryTileSpan(1, 4)).toEqual({ columns: 4 });
  });

  it('balances eight categories: 6/6 anchor, three across, then a pair', () => {
    const eight = Array.from({ length: 8 }, (_, i) => getCategoryTileSpan(i, 8));
    expect(eight).toEqual([
      { columns: 6, rows: 2 },
      { columns: 6 },
      { columns: 6 },
      { columns: 4 },
      { columns: 4 },
      { columns: 4 },
      { columns: 6 },
      { columns: 6 },
    ]);
    // Every row still adds up to 12 columns.
    expect([eight[1].columns + eight[2].columns]).toEqual([12]);
    expect(eight[3].columns + eight[4].columns + eight[5].columns).toBe(12);
    expect(eight[6].columns + eight[7].columns).toBe(12);

    const nine = Array.from({ length: 9 }, (_, i) => getCategoryTileSpan(i, 9));
    expect(nine.slice(3).every((span) => span.columns === 4)).toBe(true);
    const ten = Array.from({ length: 10 }, (_, i) => getCategoryTileSpan(i, 10));
    expect(ten.slice(3).map((span) => span.columns)).toEqual([4, 4, 4, 6, 6, 6, 6]);
  });
});
