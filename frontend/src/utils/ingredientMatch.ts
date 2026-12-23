import type { Ingredient } from '../types/recipe';

export type IngredientMatch = {
  start: number;
  end: number;
  ingredient: Ingredient;
};

/** Leading preparation/descriptor words that can be stripped from an ingredient phrase. */
const PREP_WORDS = new Set([
  'all-purpose', 'and', 'as', 'aside', 'blanched', 'boneless', 'chopped', 'coarsely', 'cold',
  'cooked', 'crushed', 'cubed', 'cut', 'diced', 'divided', 'drained', 'dried', 'extra', 'finely',
  'extra-virgin', 'for', 'fresh', 'freshly', 'garnish', 'grated', 'ground', 'halved', 'hot', 'into',
  'julienned', 'large', 'lightly', 'medium', 'melted', 'minced', 'more', 'needed', 'optional', 'or',
  'peeled', 'pitted', 'plain', 'plus', 'pounded', 'quartered', 'raw', 'ripe', 'roughly', 'room', 'set',
  'skinless', 'sliced', 'small', 'softened', 'taste', 'temperature', 'the', 'thick', 'thin',
  'to', 'toasted', 'trimmed', 'very', 'virgin', 'washed', 'wedges', 'well', 'whole', 'sautéing', 'seedless',
]);

/** Extra modifier words skipped when choosing single-word fallbacks. */
const FALLBACK_SKIP = new Set([
  ...PREP_WORDS,
  'black', 'brown', 'dark', 'free', 'golden', 'green', 'light', 'organic', 'range', 'red',
  'salted', 'sour', 'spicy', 'sweet', 'sweetened', 'unsalted', 'unsweetened', 'virgin', 'white',
  'yellow',
]);

const IRREGULAR_PLURALS: Array<[string, string]> = [
  ['calf', 'calves'],
  ['half', 'halves'],
  ['hoof', 'hooves'],
  ['knife', 'knives'],
  ['leaf', 'leaves'],
  ['life', 'lives'],
  ['loaf', 'loaves'],
  ['scarf', 'scarves'],
  ['sheaf', 'sheaves'],
  ['wife', 'wives'],
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanToken(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

function wordVariants(word: string): string[] {
  const lower = word.toLowerCase();
  const out = new Set<string>([lower]);
  if (lower.length < 3) return [lower];

  for (const [singular, plural] of IRREGULAR_PLURALS) {
    if (lower === singular) out.add(plural);
    if (lower === plural) out.add(singular);
  }

  // Singularize common plural forms.
  if (lower.endsWith('ies') && lower.length > 4) {
    out.add(`${lower.slice(0, -3)}y`);
  } else if (lower.endsWith('ves') && lower.length > 4) {
    out.add(lower.slice(0, -1));
  } else if (lower.endsWith('es') && lower.length > 3) {
    const stem = lower.slice(0, -2);
    if (/(s|x|z|ch|sh|o)$/.test(stem)) out.add(stem);
    else out.add(lower.slice(0, -1));
  } else if (lower.endsWith('s') && !lower.endsWith('ss') && lower.length > 3) {
    out.add(lower.slice(0, -1));
  }

  // Pluralize the head word.
  if (/[^aeiou]y$/i.test(lower)) out.add(`${lower.slice(0, -1)}ies`);
  else if (/(s|x|z|ch|sh)$/i.test(lower)) out.add(`${lower}es`);
  else if (lower.endsWith('o')) {
    out.add(`${lower}s`);
    out.add(`${lower}es`);
  } else if (lower.endsWith('fe')) out.add(`${lower.slice(0, -2)}ves`);
  else if (lower.endsWith('f') && !lower.endsWith('ff')) out.add(`${lower.slice(0, -1)}ves`);
  else if (!lower.endsWith('s')) out.add(`${lower}s`);

  return [...out].filter((v) => v.length >= 3);
}

function addPattern(patterns: Map<string, Ingredient>, raw: string, ingredient: Ingredient) {
  const pattern = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (pattern.length < 3 || /^\d/.test(pattern)) return;
  if (!patterns.has(pattern)) patterns.set(pattern, ingredient);
}

function addWordVariants(patterns: Map<string, Ingredient>, word: string, ingredient: Ingredient) {
  for (const variant of wordVariants(word)) addPattern(patterns, variant, ingredient);
}

function addPhraseVariants(patterns: Map<string, Ingredient>, phrase: string, ingredient: Ingredient) {
  const cleaned = phrase.trim().replace(/\s+/g, ' ');
  if (!cleaned) return;
  addPattern(patterns, cleaned, ingredient);

  const tokens = cleaned.split(' ');
  const last = cleanToken(tokens[tokens.length - 1]);
  if (!last) return;
  for (const variant of wordVariants(last)) {
    if (variant === last.toLowerCase()) continue;
    addPattern(patterns, [...tokens.slice(0, -1), variant].join(' '), ingredient);
  }
}

function meaningfulWords(phrase: string): string[] {
  return phrase
    .split(/[\s-]+/)
    .map(cleanToken)
    .filter((token) => token.length >= 3 && !/^\d/.test(token) && !FALLBACK_SKIP.has(token.toLowerCase()));
}

function addSegmentPatterns(patterns: Map<string, Ingredient>, segment: string, ingredient: Ingredient) {
  const cleaned = segment.trim().replace(/\s+/g, ' ');
  if (!cleaned) return;
  const tokens = cleaned.split(' ');
  const meaningful = meaningfulWords(cleaned);
  if (!meaningful.length) return;

  let start = 0;
  while (start < tokens.length - 1 && PREP_WORDS.has(cleanToken(tokens[start]).toLowerCase())) {
    start += 1;
  }
  const stripped = tokens.slice(start).join(' ').trim();

  addPhraseVariants(patterns, cleaned, ingredient);
  if (stripped && stripped.toLowerCase() !== cleaned.toLowerCase()) {
    addPhraseVariants(patterns, stripped, ingredient);
  }

  // Add shorter suffix phrases ("extra virgin olive oil" → "olive oil", "oil").
  const strippedTokens = (stripped || cleaned).split(' ');
  for (let i = 0; i < strippedTokens.length; i += 1) {
    const firstToken = cleanToken(strippedTokens[i]).toLowerCase();
    if (!firstToken || PREP_WORDS.has(firstToken) || FALLBACK_SKIP.has(firstToken)) continue;
    addPhraseVariants(patterns, strippedTokens.slice(i).join(' '), ingredient);
  }

  const strippedWords = meaningfulWords(stripped || cleaned);
  const candidates = new Set([strippedWords[0], strippedWords[strippedWords.length - 1]]);
  for (const word of candidates) {
    if (!word) continue;
    addWordVariants(patterns, word, ingredient);
  }
  // Also cover individual words in simple "A and B" / "A or B" phrases.
  if (/\b(?:and|or)\b/i.test(cleaned)) {
    for (const word of meaningful) addWordVariants(patterns, word, ingredient);
  }
}

/** Build the searchable pattern-to-ingredient map for a set of ingredients. */
export function buildIngredientPatterns(ingredients: Ingredient[]): Map<string, Ingredient> {
  const patterns = new Map<string, Ingredient>();
  for (const ingredient of ingredients) {
    const rawName = (ingredient.name || '').trim();
    if (!rawName) continue;

    // Convert parenthetical alternatives ("butter (or margarine)") into "A or B".
    const expanded = rawName.replace(/\(([^)]*)\)|\[([^\]]*)\]/g, (_match, paren, bracket) => {
      const content = String(paren ?? bracket ?? '').trim();
      return /\bor\b/i.test(content) ? ` or ${content.replace(/^or\s+/i, '')}` : ' ';
    });

    const alternatives = expanded.split(/\s+or\s+|\s*\/\s*|(?<=,)\s*/i);
    for (const alternative of alternatives) {
      // Comma-separated descriptors/qualifiers ("tomatoes, cut into wedges") are handled as segments.
      const commaSegments = alternative.split(',');
      for (const segment of commaSegments) {
        const normalized = segment.replace(/\s+-\s+.*$/, '').replace(/[.;:]+$/g, '');
        addSegmentPatterns(patterns, normalized, ingredient);
      }
    }
  }
  return patterns;
}

/** Split a pattern into regex parts so hyphens/spaces are interchangeable. */
function patternSource(pattern: string): string {
  return pattern
    .split(/[\s-]+/)
    .filter(Boolean)
    .map(escapeRegex)
    .join('[\\s-]+');
}

function isWordBoundary(str: string, start: number, end: number): boolean {
  const before = start <= 0 ? null : str[start - 1];
  const after = end >= str.length ? null : str[end];
  const isLetter = (c: string) => /[\p{L}\d]/u.test(c);
  return (before == null || !isLetter(before)) && (after == null || !isLetter(after));
}

/** Find all word-boundary ingredient occurrences in text; merge overlaps, keeping the longer match. */
export function findIngredientMatches(text: string, ingredients: Ingredient[]): IngredientMatch[] {
  if (!text || !ingredients.length) return [];
  const patterns = buildIngredientPatterns(ingredients);
  const matches: IngredientMatch[] = [];

  for (const [pattern, ingredient] of patterns) {
    const source = patternSource(pattern);
    if (!source) continue;
    const regex = new RegExp(source, 'gi');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const start = match.index;
      const end = start + match[0].length;
      if (isWordBoundary(text, start, end)) {
        matches.push({ start, end, ingredient });
      }
      if (regex.lastIndex === match.index) regex.lastIndex += 1;
    }
  }

  matches.sort(
    (a, b) =>
      a.start - b.start ||
      b.end - b.start - (a.end - a.start) ||
      (b.ingredient.name?.length ?? 0) - (a.ingredient.name?.length ?? 0)
  );

  const merged: IngredientMatch[] = [];
  for (const match of matches) {
    if (merged.length > 0 && match.start < merged[merged.length - 1].end) {
      const prev = merged[merged.length - 1];
      const matchLength = match.end - match.start;
      const prevLength = prev.end - prev.start;
      if (
        matchLength > prevLength ||
        (matchLength === prevLength &&
          (match.ingredient.name?.length ?? 0) > (prev.ingredient.name?.length ?? 0))
      ) {
        merged[merged.length - 1] = match;
      }
      continue;
    }
    merged.push(match);
  }
  return merged;
}
