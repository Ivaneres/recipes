import { describe, expect, it } from 'vitest';
import { buildIngredientPatterns, findIngredientMatches } from './ingredientMatch';
import type { Ingredient } from '../types/recipe';

function ing(name: string, quantity?: number, unit?: string): Ingredient {
  return { name, quantity, unit };
}

function matched(text: string, ingredients: Ingredient[]): string[] {
  return findIngredientMatches(text, ingredients).map((m) => text.slice(m.start, m.end));
}

describe('findIngredientMatches', () => {
  it('matches common singular and plural forms', () => {
    expect(matched('Add the tomatoes and onion.', [ing('tomato'), ing('onions')])).toEqual([
      'tomatoes',
      'onion',
    ]);
    expect(matched('Whisk the eggs.', [ing('large eggs')])).toEqual(['eggs']);
  });

  it('matches irregular plurals', () => {
    expect(matched('Add two bay leaves.', [ing('bay leaf')])).toEqual(['bay leaves']);
  });

  it('treats hyphens and spaces as interchangeable', () => {
    expect(matched('Fold in the sun dried tomatoes.', [ing('sun-dried tomatoes')])).toEqual([
      'sun dried tomatoes',
    ]);
    expect(matched('Drizzle with olive oil.', [ing('extra-virgin olive oil')])).toEqual([
      'olive oil',
    ]);
  });

  it('handles alternatives in an ingredient name', () => {
    const ings = [ing('ladyfingers or okra, blanched'), ing('butter (or margarine)')];
    expect(matched('Use ladyfingers or okra if you like.', ings)).toEqual(['ladyfingers', 'okra']);
    expect(matched('Swap in margarine instead.', ings)).toEqual(['margarine']);
  });

  it('does not match generic descriptors like large', () => {
    expect(matched('Crack the eggs into a large bowl.', [ing('large eggs')])).toEqual(['eggs']);
  });

  it('strips trailing qualifiers and preparation words', () => {
    const patterns = buildIngredientPatterns([ing('salt, to taste')]);
    expect(patterns.has('taste')).toBe(false);
    expect(matched('Season with salt.', [ing('salt, to taste')])).toEqual(['salt']);
  });

  it('keeps useful phrases while removing leading descriptors', () => {
    expect(matched('Season with black pepper.', [ing('freshly ground black pepper')])).toEqual([
      'black pepper',
    ]);
  });

  it('does not match inside longer words', () => {
    expect(matched('Add butter and buttermilk.', [ing('butter')])).toEqual(['butter']);
  });

  it('prefers the longer overlapping match', () => {
    const ings = [ing('tomato'), ing('cherry tomato')];
    const matches = findIngredientMatches('Add a cherry tomato.', ings);
    expect(matches).toHaveLength(1);
    expect(matches[0].ingredient.name).toBe('cherry tomato');
  });
});
