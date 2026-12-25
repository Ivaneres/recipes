import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import RichTextEditor from '../components/RichTextEditor';
import { Icon } from '../components/hearth/Icon';
import { SourceImageDialog } from '../components/hearth/SourceImageDialog';
import { TagEditor } from '../components/hearth/TagEditor';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import { useToast } from '../components/ui/Toast';
import type { Ingredient, Recipe } from '../types/recipe';

function instructionsForEditor(instructions: string | null | undefined): string {
  if (!instructions?.trim()) return instructions ?? '';
  const trimmed = instructions.trim();
  if (/<[a-z][\s\S]*>/i.test(trimmed)) return trimmed;
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  return (
    trimmed
      .split(/\n\n+/)
      .map((p) => `<p>${p.split(/\n/).map(escape).join('<br>')}</p>`)
      .filter(Boolean)
      .join('') || '<p></p>'
  );
}

export default function RecipeEdit() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { push } = useToast();
  const isNew = !id;

  const [title, setTitle] = useState('');
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [instructions, setInstructions] = useState('');
  const [prepTime, setPrepTime] = useState<number | ''>('');
  const [cookTime, setCookTime] = useState<number | ''>('');
  const [servings, setServings] = useState<number | ''>('');
  const [difficulty, setDifficulty] = useState('');
  const [calories, setCalories] = useState<number | ''>('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [tagging, setTagging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingRecipe, setLoadingRecipe] = useState(!isNew);
  const [error, setError] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [imageDialogOpen, setImageDialogOpen] = useState(false);

  useEffect(() => {
    if (isNew) return;
    let canceled = false;
    setLoadingRecipe(true);
    api
      .get<Recipe>(`/recipes/${id}`)
      .then((response) => {
        if (canceled) return;
        const recipe = response.data;
        if (!isAdmin && recipe.created_by !== user?.id) {
          setError('You do not have permission to edit this recipe');
          return;
        }
        setTitle(recipe.title || '');
        setCoverImage(recipe.cover_image || null);
        setDescription(recipe.description || '');
        setIngredients(recipe.ingredients || []);
        setInstructions(instructionsForEditor(recipe.instructions || ''));
        setPrepTime(recipe.prep_time_minutes ?? '');
        setCookTime(recipe.cook_time_minutes ?? '');
        setServings(recipe.servings ?? '');
        setDifficulty(recipe.difficulty || '');
        setCalories(recipe.calories ?? '');
        setSourceUrl(recipe.source_url || '');
        setTags(recipe.tags || []);
        setIsPrivate(recipe.is_private || false);
      })
      .catch((err) => {
        console.error('Error fetching recipe:', err);
        if (!canceled) setError('Failed to load recipe');
      })
      .finally(() => {
        if (!canceled) setLoadingRecipe(false);
      });
    return () => {
      canceled = true;
    };
  }, [id, isAdmin, isNew, user?.id]);

  const handleCoverImageUpload = async (file: File) => {
    setUploadingCover(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post('/recipes/upload-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCoverImage(response.data.image_url);
    } catch (err) {
      console.error('Error uploading cover image:', err);
      push({ kind: 'error', title: 'Upload failed', message: 'Failed to upload cover image.' });
    } finally {
      setUploadingCover(false);
    }
  };

  const addIngredient = () => setIngredients([...ingredients, { name: '', quantity: undefined, unit: '' }]);
  const updateIngredient = (index: number, field: keyof Ingredient, value: string | number | undefined) => {
    const updated = [...ingredients];
    updated[index] = { ...updated[index], [field]: value };
    setIngredients(updated);
  };
  const removeIngredient = (index: number) => setIngredients(ingredients.filter((_, i) => i !== index));

  const canSuggestTags = Boolean(title.trim() || instructions.trim() || ingredients.some((ing) => (ing.name ?? '').trim()));

  const handleSuggestTags = async () => {
    if (tagging || !canSuggestTags) return;
    setTagging(true);
    try {
      const response = await api.post<{ tags: string[] }>('/recipes/suggest-tags', {
        title: title.trim(),
        description: description || null,
        ingredients: ingredients.filter((ing) => (ing.name ?? '').trim()),
        instructions: instructions || null,
        prep_time_minutes: prepTime === '' ? null : Number(prepTime),
        cook_time_minutes: cookTime === '' ? null : Number(cookTime),
        servings: servings === '' ? null : Number(servings),
        difficulty: difficulty || null,
        calories: calories === '' ? null : Number(calories),
      });
      setTags(response.data.tags ?? []);
      push({
        kind: 'success',
        title: 'Tags suggested',
        message: 'Review the tags, then save your changes.',
      });
    } catch (err: unknown) {
      console.error('Error suggesting tags:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      push({
        kind: 'error',
        title: 'Could not suggest tags',
        message: typeof detail === 'string' ? detail : 'Try again in a moment.',
      });
    } finally {
      setTagging(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const recipeData = {
        title,
        cover_image: coverImage || null,
        description: description || null,
        ingredients: ingredients.filter((ing) => (ing.name ?? '').trim()),
        instructions: instructions || null,
        prep_time_minutes: prepTime === '' ? null : Number(prepTime),
        cook_time_minutes: cookTime === '' ? null : Number(cookTime),
        servings: servings === '' ? null : Number(servings),
        difficulty: difficulty || null,
        calories: calories === '' ? null : Number(calories),
        source_url: sourceUrl || null,
        tags,
        is_private: isPrivate,
      };
      if (isNew) await api.post('/recipes', recipeData);
      else await api.put(`/recipes/${id}`, recipeData);
      push({ kind: 'success', title: 'Saved', message: isNew ? 'Recipe created.' : 'Changes saved.' });
      navigate(isNew ? '/recipes' : `/recipes/${id}`);
    } catch (err: unknown) {
      console.error('Error saving recipe:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Failed to save recipe');
    } finally {
      setLoading(false);
    }
  };
  if (loadingRecipe) {
    return (
      <div className="h-wrap h-page">
        <div className="h-skeleton" style={{ height: 320 }} />
        <p className="h-muted" style={{ marginTop: 14, fontSize: 13 }}>Loading recipe…</p>
      </div>
    );
  }

  const isPermissionError = error.toLowerCase().includes('permission');

  return (
    <div className="h-wrap h-page">
      <Link to={isNew ? '/recipes' : `/recipes/${id}`} className="h-back" style={{ marginBottom: 8 }}>
        <Icon name="chevL" />
        {isNew ? 'Back to recipes' : 'Back to recipe'}
      </Link>

      <div className="h-page-head" style={{ marginTop: 10 }}>
        <div>
          <span className="h-eyebrow">{isNew ? 'New recipe' : 'Edit recipe'}</span>
          <h1>{isNew ? 'Create a recipe.' : 'Edit recipe.'}</h1>
          <p>Focus on clarity: ingredients, steps, timings and a strong cover image.</p>
        </div>
      </div>

      {error && (
        <div className="h-error-box" role="alert" style={{ marginBottom: 18 }}>
          <strong>{isPermissionError ? 'Not allowed' : 'Could not save'}</strong>
          <div>{error}</div>
          {isPermissionError && (
            <Link to="/recipes" className="h-btn h-btn-ghost h-btn-sm" style={{ marginTop: 10 }}>
              Back to recipes
            </Link>
          )}
        </div>
      )}

      {!isPermissionError && (
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 20 }}>
          <section className="h-panel">
            <div className="h-panel-head">
              <h2>The basics</h2>
              <span className="h-tag">Title required</span>
            </div>
            <div className="h-form-grid-2">
              <div style={{ display: 'grid', gap: 16 }}>
                <div className="h-field">
                  <label htmlFor="recipe-title">Title *</label>
                  <input
                    id="recipe-title"
                    className="h-input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    placeholder="Enter recipe title"
                    data-testid="recipe-title"
                  />
                </div>
                <div className="h-field">
                  <label>Description</label>
                  <RichTextEditor content={description} onChange={setDescription} placeholder="Short intro…" />
                </div>
              </div>

              <div className="h-field">
                <label>Cover image</label>
                <div className="h-cover-preview">
                  <img
                    src={resolveImageUrl(coverImage)}
                    alt="Cover preview"
                    loading="lazy"
                    onError={handleImageError}
                  />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  <label className="h-btn h-btn-ghost h-btn-sm" style={{ cursor: 'pointer' }}>
                    <Icon name="upload" />
                    {uploadingCover ? 'Uploading…' : coverImage ? 'Change image' : 'Upload image'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingCover}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleCoverImageUpload(file);
                      }}
                      className="h-sr"
                    />
                  </label>
                  {!isNew && (
                    <button
                      type="button"
                      className="h-btn h-btn-ghost h-btn-sm"
                      onClick={() => setImageDialogOpen(true)}
                      title="Uses the saved source URL — save first if you just changed it"
                    >
                      <Icon name="image" />
                      Fetch from source
                    </button>
                  )}
                  {coverImage && (
                    <button type="button" className="h-btn h-btn-danger h-btn-sm" onClick={() => setCoverImage(null)}>
                      Remove
                    </button>
                  )}
                </div>
                <span className="h-field-hint">Used on recipe cards and at the top of the recipe page.</span>
              </div>
            </div>
          </section>

          <section className="h-panel">
            <div className="h-panel-head">
              <h2>Ingredients &amp; method</h2>
              <button type="button" className="h-btn h-btn-ghost h-btn-sm h-ing-add" onClick={addIngredient} data-testid="add-ingredient">
                <Icon name="plus" />
                Add ingredient
              </button>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              {ingredients.map((ing, index) => (
                <div key={index} className="h-ing-edit-row">
                  <input
                    className="h-input"
                    type="number"
                    placeholder="Qty"
                    aria-label={`Ingredient ${index + 1} quantity`}
                    value={ing.quantity ?? ''}
                    onChange={(e) => updateIngredient(index, 'quantity', e.target.value ? Number(e.target.value) : undefined)}
                  />
                  <input
                    className="h-input"
                    type="text"
                    placeholder="Unit"
                    aria-label={`Ingredient ${index + 1} unit`}
                    value={ing.unit || ''}
                    onChange={(e) => updateIngredient(index, 'unit', e.target.value)}
                  />
                  <input
                    className="h-input"
                    type="text"
                    placeholder="Ingredient"
                    aria-label={`Ingredient ${index + 1} name`}
                    value={ing.name}
                    onChange={(e) => updateIngredient(index, 'name', e.target.value)}
                    required
                  />
                  <button type="button" className="h-btn h-btn-danger h-btn-sm h-btn-icon" onClick={() => removeIngredient(index)} aria-label={`Remove ingredient ${index + 1}`}>
                    <Icon name="x" />
                  </button>
                </div>
              ))}
              {ingredients.length === 0 && (
                <p className="h-muted" style={{ fontSize: 13.5 }}>No ingredients yet. Add them one at a time.</p>
              )}
            </div>

            <hr className="h-divider" />

            <div className="h-field">
              <label>Instructions</label>
              <RichTextEditor content={instructions} onChange={setInstructions} placeholder="Step-by-step…" />
            </div>
          </section>

          <section className="h-panel">
            <div className="h-panel-head">
              <h2>Timing &amp; details</h2>
            </div>
            <div className="h-form-grid-3">
              <div className="h-field">
                <label htmlFor="prep-time">Prep (min)</label>
                <input
                  id="prep-time"
                  className="h-input"
                  type="number"
                  min={0}
                  value={prepTime}
                  onChange={(e) => setPrepTime(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0"
                />
              </div>
              <div className="h-field">
                <label htmlFor="cook-time">Cook (min)</label>
                <input
                  id="cook-time"
                  className="h-input"
                  type="number"
                  min={0}
                  value={cookTime}
                  onChange={(e) => setCookTime(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0"
                />
              </div>
              <div className="h-field">
                <label htmlFor="servings">Servings</label>
                <input
                  id="servings"
                  className="h-input"
                  type="number"
                  min={1}
                  value={servings}
                  onChange={(e) => setServings(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="0"
                />
              </div>
              <div className="h-field">
                <label htmlFor="difficulty">Difficulty</label>
                <select
                  id="difficulty"
                  className="h-select"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value)}
                >
                  <option value="">Not set</option>
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
              </div>
              <div className="h-field">
                <label htmlFor="calories">Calories (per serving)</label>
                <input
                  id="calories"
                  className="h-input"
                  type="number"
                  min={0}
                  value={calories}
                  onChange={(e) => setCalories(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="e.g. 420"
                />
              </div>
              <div className="h-field">
                <label htmlFor="source-url">Source URL</label>
                <input
                  id="source-url"
                  className="h-input"
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://example.com/recipe"
                />
              </div>
            </div>

            <label className="h-check-row" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
              <span>Make private (only visible to you)</span>
            </label>
          </section>

          <section className="h-panel">
            <div className="h-panel-head">
              <h2>Tags</h2>
              <button
                type="button"
                className="h-btn h-btn-ghost h-btn-sm"
                onClick={() => void handleSuggestTags()}
                disabled={tagging || !canSuggestTags}
                title={!canSuggestTags ? 'Add a title or recipe details first' : undefined}
              >
                <Icon name="spark" />
                {tagging ? 'Tagging…' : tags.length ? 'Re-tag with AI' : 'Suggest tags'}
              </button>
            </div>
            <TagEditor tags={tags} onChange={setTags} placeholder="Add a tag, e.g. Vegetarian" />
            <span className="h-field-hint" style={{ display: 'block', marginTop: 8 }}>
              Tags power filters and featured picks. Review AI suggestions before saving.
            </span>
          </section>

          <div className="h-form-actions">
            <button type="submit" className="h-btn h-btn-primary h-btn-lg" disabled={loading} data-testid="recipe-submit">
              {loading ? 'Saving…' : isNew ? 'Create recipe' : 'Save changes'}
            </button>
            <button type="button" className="h-btn h-btn-ghost h-btn-lg" onClick={() => navigate(isNew ? '/recipes' : `/recipes/${id}`)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {!isNew && id && (
        <SourceImageDialog
          open={imageDialogOpen}
          recipe={{ id: Number(id), title, cover_image: coverImage, source_url: sourceUrl || null }}
          onClose={() => setImageDialogOpen(false)}
          onUpdated={(updated) => {
            setCoverImage(updated.cover_image || null);
            push({ kind: 'success', title: 'Cover updated', message: 'The new image was downloaded from the original source.' });
          }}
        />
      )}
    </div>
  );
}
