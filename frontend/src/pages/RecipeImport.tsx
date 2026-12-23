import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Icon } from '../components/hearth/Icon';
import type { Ingredient } from '../types/recipe';

interface PreviewRecipe {
  title: string;
  description?: string | null;
  ingredients?: Ingredient[] | null;
  instructions?: string | null;
  prep_time_minutes?: number | null;
  cook_time_minutes?: number | null;
  servings?: number | null;
  difficulty?: string | null;
  calories?: number | null;
  source_url?: string | null;
}

interface PreviewData {
  recipe: PreviewRecipe;
  raw_ingredient_lines: string[];
  image_urls: string[];
  instructions_raw?: string | null;
}

export default function RecipeImport() {
  const navigate = useNavigate();
  const [url, setUrl] = React.useState('');
  const [isPrivate, setIsPrivate] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingElapsed, setLoadingElapsed] = React.useState(0);
  const [error, setError] = React.useState('');
  const [step, setStep] = React.useState<1 | 2>(1);
  const [previewData, setPreviewData] = React.useState<PreviewData | null>(null);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [ingredients, setIngredients] = React.useState<Ingredient[]>([]);
  const [instructions, setInstructions] = React.useState('');
  const [prepTime, setPrepTime] = React.useState<number | ''>('');
  const [cookTime, setCookTime] = React.useState<number | ''>('');
  const [servings, setServings] = React.useState<number | ''>('');
  const [difficulty, setDifficulty] = React.useState('');
  const [calories, setCalories] = React.useState<number | ''>('');
  const [selectedCoverUrl, setSelectedCoverUrl] = React.useState<string | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [rawIngredientText, setRawIngredientText] = React.useState('');
  const [parsePattern, setParsePattern] = React.useState<'quantity_unit_name' | 'quantity_only' | 'name_only'>(
    'quantity_unit_name'
  );
  const [parsingIngredients, setParsingIngredients] = React.useState(false);

  React.useEffect(() => {
    if (!loading) {
      setLoadingElapsed(0);
      return;
    }
    const timer = window.setInterval(() => {
      setLoadingElapsed((seconds) => seconds + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  const loadingStatus =
    loadingElapsed < 4
      ? 'Attempting to load the recipe page…'
      : loadingElapsed < 12
        ? 'The site is taking a while. We may retry automatically if it blocks or stalls the request…'
        : 'Still trying — we retry up to 3 times with a short pause between attempts. This can take up to a minute.';

  const handleFetchPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await api.get<PreviewData>('/recipes/import/preview', { params: { url: url.trim() } });
      const data = response.data;
      setPreviewData(data);
      setTitle(data.recipe.title || '');
      setDescription(data.recipe.description ?? '');
      setIngredients(data.recipe.ingredients ?? []);
      setRawIngredientText((data.raw_ingredient_lines ?? []).join('\n'));
      setInstructions(data.instructions_raw ?? data.recipe.instructions ?? '');
      setPrepTime(data.recipe.prep_time_minutes ?? '');
      setCookTime(data.recipe.cook_time_minutes ?? '');
      setServings(data.recipe.servings ?? '');
      setDifficulty(data.recipe.difficulty ?? '');
      setCalories(data.recipe.calories ?? '');
      setSelectedCoverUrl(null);
      setStep(2);
    } catch (err: unknown) {
      console.error('Error fetching preview:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(
        typeof detail === 'string'
          ? detail
          : 'Could not extract recipe from URL after several attempts. Try another URL or create the recipe manually.'
      );
    } finally {
      setLoading(false);
    }
  };

  const updateIngredient = (index: number, field: 'quantity' | 'unit' | 'name', value: number | string) => {
    const next = [...ingredients];
    if (index < 0 || index >= next.length) return;
    if (field === 'quantity') {
      next[index] = { ...next[index], quantity: value === '' || value == null ? undefined : Number(value) };
    } else if (field === 'unit') {
      next[index] = { ...next[index], unit: (value as string).trim() || undefined };
    } else {
      next[index] = { ...next[index], name: (value as string).trim() || '' };
    }
    setIngredients(next);
  };

  const removeIngredient = (index: number) => setIngredients(ingredients.filter((_, i) => i !== index));
  const addIngredient = () => setIngredients([...ingredients, { name: '' }]);

  const handleReparseIngredients = async () => {
    const lines = rawIngredientText
      .split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      setIngredients([]);
      return;
    }
    setParsingIngredients(true);
    setError('');
    try {
      const response = await api.post<{ ingredients: Ingredient[] }>('/recipes/import/parse-ingredients', {
        raw_lines: lines,
        pattern: parsePattern,
      });
      setIngredients(response.data.ingredients ?? []);
    } catch (err: unknown) {
      console.error('Re-parse ingredients:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Failed to re-parse ingredients.');
    } finally {
      setParsingIngredients(false);
    }
  };

  const handleImportConfirm = async () => {
    setImporting(true);
    setError('');
    try {
      const ingredientsToSend = ingredients.filter((ing) => (ing.name ?? '').trim());
      const response = await api.post('/recipes/import/confirm', {
        recipe: {
          title: title.trim() || 'Imported Recipe',
          description: description || null,
          ingredients: ingredientsToSend.length ? ingredientsToSend : null,
          instructions: instructions || null,
          prep_time_minutes: prepTime === '' ? null : Number(prepTime),
          cook_time_minutes: cookTime === '' ? null : Number(cookTime),
          servings: servings === '' ? null : Number(servings),
          difficulty: difficulty || null,
          calories: calories === '' ? null : Number(calories),
          source_url: previewData?.recipe?.source_url || url || null,
        },
        is_private: isPrivate,
        cover_image_url: selectedCoverUrl || undefined,
      });
      navigate(`/recipes/${response.data.id}`);
    } catch (err: unknown) {
      console.error('Error importing recipe:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Failed to import recipe.');
    } finally {
      setImporting(false);
    }
  };

  const goBackToUrl = () => {
    setStep(1);
    setError('');
    setPreviewData(null);
  };
  return (
    <div className="h-wrap h-page">
      <button type="button" className="h-back" style={{ marginBottom: 8 }} onClick={() => (step === 2 ? goBackToUrl() : navigate('/add'))}>
        <Icon name="chevL" />
        {step === 2 ? 'Back to URL' : 'Add a recipe'}
      </button>

      <div className="h-page-head" style={{ marginTop: 10 }}>
        <div>
          <span className="h-eyebrow">Import · Step {step} of 2</span>
          <h1>{step === 1 ? 'Import from a link.' : 'Review & edit.'}</h1>
          <p>
            {step === 1
              ? 'Paste a recipe URL, then review and fix the preview before importing.'
              : 'Fix any fields, re-parse ingredients and choose a cover image before saving.'}
          </p>
        </div>
        <Link to="/recipes" className="h-btn h-btn-ghost h-btn-sm">
          Cancel
        </Link>
      </div>

      {step === 1 ? (
        <section className="h-panel" style={{ maxWidth: 760 }}>
          {error && (
            <div className="h-error-box" role="alert" style={{ marginBottom: 16 }}>
              <strong>Import failed</strong>
              <div>{error}</div>
            </div>
          )}
          <form onSubmit={handleFetchPreview} style={{ display: 'grid', gap: 16 }}>
            <div className="h-field">
              <label htmlFor="import-url">Recipe URL</label>
              <input
                id="import-url"
                className="h-input"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/recipe"
                required
                disabled={loading}
              />
              <span className="h-field-hint">Works with most food blogs and recipe pages.</span>
            </div>
            <label className="h-check-row">
              <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
              <span>Make private (only visible to you)</span>
            </label>
            <div className="h-form-actions" style={{ marginTop: 4 }}>
              <button type="submit" className="h-btn h-btn-primary h-btn-lg" disabled={loading || !url.trim()}>
                {loading ? 'Fetching recipe…' : 'Next: Preview'}
                <Icon name="arrowR" />
              </button>
              <Link to="/add" className="h-btn h-btn-ghost h-btn-lg">
                Back
              </Link>
            </div>
          </form>
          {loading && (
            <div className="h-tip-box" role="status" aria-live="polite" style={{ marginTop: 16 }}>
              <Icon name="leaf" />
              <div>
                <strong>Fetching the recipe page…</strong>
                <div>{loadingStatus}</div>
                <div style={{ marginTop: 4, color: 'var(--muted)', fontSize: 13 }}>
                  Some recipe sites temporarily block automated requests. We retry up to 3 times before giving up.
                </div>
              </div>
            </div>
          )}
          <div className="h-tip-box" style={{ marginTop: 20 }}>
            <Icon name="leaf" />
            <div>
              <strong>Tip:</strong> if a page does not import cleanly, choose <Link to="/add/manual" style={{ textDecoration: 'underline' }}>Write it out</Link> and paste the details by hand.
            </div>
          </div>
        </section>
      ) : (
        previewData && (
          <div style={{ display: 'grid', gap: 20 }}>
            {error && (
              <div className="h-error-box" role="alert">
                <strong>Something went wrong</strong>
                <div>{error}</div>
              </div>
            )}

            <section className="h-panel">
              <div className="h-panel-head">
                <h2>The basics</h2>
                <span className="h-tag">Imported from URL</span>
              </div>
              <div className="h-form-grid-2">
                <div className="h-field">
                  <label htmlFor="import-title">Title</label>
                  <input id="import-title" className="h-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Recipe title" />
                </div>
                <div className="h-field">
                  <label htmlFor="import-description">Description (optional)</label>
                  <textarea
                    id="import-description"
                    className="h-textarea"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={3}
                    placeholder="Short description"
                  />
                </div>
              </div>
              <div className="h-form-grid-3" style={{ marginTop: 16 }}>
                <div className="h-field">
                  <label htmlFor="import-prep">Prep (min)</label>
                  <input id="import-prep" className="h-input" type="number" min={0} value={prepTime} onChange={(e) => setPrepTime(e.target.value === '' ? '' : Number(e.target.value))} />
                </div>
                <div className="h-field">
                  <label htmlFor="import-cook">Cook (min)</label>
                  <input id="import-cook" className="h-input" type="number" min={0} value={cookTime} onChange={(e) => setCookTime(e.target.value === '' ? '' : Number(e.target.value))} />
                </div>
                <div className="h-field">
                  <label htmlFor="import-servings">Servings</label>
                  <input id="import-servings" className="h-input" type="number" min={1} value={servings} onChange={(e) => setServings(e.target.value === '' ? '' : Number(e.target.value))} />
                </div>
                <div className="h-field">
                  <label htmlFor="import-difficulty">Difficulty</label>
                  <select id="import-difficulty" className="h-select" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                    <option value="">Not set</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div className="h-field">
                  <label htmlFor="import-calories">Calories (per serving)</label>
                  <input id="import-calories" className="h-input" type="number" min={0} value={calories} onChange={(e) => setCalories(e.target.value === '' ? '' : Number(e.target.value))} placeholder="e.g. 420" />
                </div>
              </div>
            </section>

            <section className="h-panel">
              <div className="h-panel-head">
                <h2>Ingredients</h2>
                <button type="button" className="h-btn h-btn-ghost h-btn-sm" onClick={addIngredient}>
                  <Icon name="plus" />
                  Add
                </button>
              </div>

              <div className="h-form-grid-2">
                <div className="h-field">
                  <label htmlFor="raw-ingredients">Raw ingredients (one per line)</label>
                  <textarea
                    id="raw-ingredients"
                    className="h-textarea"
                    value={rawIngredientText}
                    onChange={(e) => setRawIngredientText(e.target.value)}
                    rows={6}
                    placeholder="Paste ingredients here…"
                  />
                </div>
                <div className="h-field">
                  <label htmlFor="parse-pattern">Re-parse pattern</label>
                  <select
                    id="parse-pattern"
                    className="h-select"
                    value={parsePattern}
                    onChange={(e) => setParsePattern(e.target.value as typeof parsePattern)}
                  >
                    <option value="quantity_unit_name">Quantity + unit + name</option>
                    <option value="quantity_only">Quantity + name</option>
                    <option value="name_only">Name only</option>
                  </select>
                  <button type="button" className="h-btn h-btn-primary h-btn-sm" style={{ marginTop: 8, alignSelf: 'flex-start' }} onClick={() => void handleReparseIngredients()} disabled={parsingIngredients}>
                    {parsingIngredients ? 'Re-parsing…' : 'Re-parse ingredients'}
                  </button>
                  <span className="h-field-hint">This replaces the table below with the parsed result.</span>
                </div>
              </div>

              <div className="h-table-wrap" style={{ marginTop: 16 }}>
                {ingredients.length === 0 ? (
                  <div style={{ padding: 16, fontSize: 13.5, color: 'var(--muted)' }}>No ingredients yet.</div>
                ) : (
                  <table className="h-table">
                    <thead>
                      <tr>
                        <th style={{ width: 86 }}>Qty</th>
                        <th style={{ width: 100 }}>Unit</th>
                        <th>Ingredient</th>
                        <th style={{ width: 52 }} />
                      </tr>
                    </thead>
                    <tbody>
                      {ingredients.map((ing, i) => (
                        <tr key={i}>
                          <td>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={ing.quantity != null ? String(ing.quantity) : ''}
                              onChange={(e) => updateIngredient(i, 'quantity', e.target.value)}
                              placeholder="—"
                              aria-label={`Ingredient ${i + 1} quantity`}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={ing.unit ?? ''}
                              onChange={(e) => updateIngredient(i, 'unit', e.target.value)}
                              placeholder="—"
                              aria-label={`Ingredient ${i + 1} unit`}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={ing.name ?? ''}
                              onChange={(e) => updateIngredient(i, 'name', e.target.value)}
                              placeholder="Ingredient"
                              aria-label={`Ingredient ${i + 1} name`}
                            />
                          </td>
                          <td>
                            <button type="button" className="h-btn h-btn-danger h-btn-sm h-btn-icon" onClick={() => removeIngredient(i)} aria-label={`Remove ingredient ${i + 1}`}>
                              <Icon name="x" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className="h-panel">
              <div className="h-panel-head">
                <h2>Method</h2>
              </div>
              <div className="h-field">
                <label htmlFor="import-instructions">Instructions</label>
                <textarea
                  id="import-instructions"
                  className="h-textarea"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  rows={10}
                  placeholder="Instructions / method"
                />
              </div>
            </section>

            <section className="h-panel">
              <div className="h-panel-head">
                <h2>Cover image</h2>
                <span className="h-tag">{previewData.image_urls?.length || 0} found</span>
              </div>
              {previewData.image_urls?.length ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                  {previewData.image_urls.slice(0, 24).map((imgUrl) => {
                    const selected = selectedCoverUrl === imgUrl;
                    return (
                      <button
                        key={imgUrl}
                        type="button"
                        onClick={() => setSelectedCoverUrl(selected ? null : imgUrl)}
                        className={`h-import-thumb ${selected ? 'selected' : ''}`}
                        aria-label={selected ? 'Selected cover image' : 'Select cover image'}
                      >
                        <img src={imgUrl} alt="" loading="lazy" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="h-muted" style={{ fontSize: 13.5 }}>No images found on that page — you can add one after importing.</p>
              )}
            </section>

            <div className="h-form-actions" style={{ marginTop: 0 }}>
              <button type="button" className="h-btn h-btn-primary h-btn-lg" onClick={() => void handleImportConfirm()} disabled={importing}>
                {importing ? 'Importing…' : 'Import recipe'}
              </button>
              <button type="button" className="h-btn h-btn-ghost h-btn-lg" onClick={goBackToUrl}>
                Back
              </button>
              <Link to="/recipes" className="h-btn h-btn-ghost h-btn-lg">
                Cancel
              </Link>
            </div>
          </div>
        )
      )}
    </div>
  );
}
