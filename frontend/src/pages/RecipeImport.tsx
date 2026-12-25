import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Icon } from '../components/hearth/Icon';
import { CameraCaptureDialog } from '../components/hearth/CameraCaptureDialog';
import { TagEditor } from '../components/hearth/TagEditor';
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
  tags?: string[] | null;
}

interface CoverCrop {
  image_index: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface PreviewData {
  recipe: PreviewRecipe;
  raw_ingredient_lines: string[];
  image_urls: string[];
  instructions_raw?: string | null;
  cover_crops?: CoverCrop[];
}

interface CoverCandidate {
  file: File;
  previewUrl: string;
  cropped: boolean;
  sourceIndex: number;
}

interface RecipeImportProps {
  mode?: 'url' | 'photo';
}

const MAX_PHOTOS = 8;
const MAX_COVER_EDGE = 1600;

function createObjectUrl(file: File): string {
  return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '';
}

function revokeObjectUrl(url: string) {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

async function cropPhotoToCover(file: File, crop: CoverCrop): Promise<File> {
  const left = Math.max(0, Math.min(1, crop.left));
  const top = Math.max(0, Math.min(1, crop.top));
  const right = Math.max(0, Math.min(1, crop.right));
  const bottom = Math.max(0, Math.min(1, crop.bottom));
  if (right <= left || bottom <= top) {
    throw new Error('Invalid crop box');
  }
  const url = createObjectUrl(file);
  if (!url) throw new Error('Object URLs are unavailable');
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not decode photo'));
      image.src = url;
    });
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error('Empty photo');
    const sx = Math.max(0, Math.floor(left * width));
    const sy = Math.max(0, Math.floor(top * height));
    const ex = Math.min(width, Math.ceil(right * width));
    const ey = Math.min(height, Math.ceil(bottom * height));
    const sw = Math.max(1, ex - sx);
    const sh = Math.max(1, ey - sy);
    const scale = Math.min(1, MAX_COVER_EDGE / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(sw * scale));
    canvas.height = Math.max(1, Math.round(sh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    if (!blob) throw new Error('Could not create cropped cover');
    const baseName = (file.name || 'recipe-photo').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}-cover.jpg`, { type: 'image/jpeg' });
  } finally {
    revokeObjectUrl(url);
  }
}

async function buildCoverCandidates(files: File[], crops: CoverCrop[]): Promise<CoverCandidate[]> {
  const cropByIndex = new Map<number, CoverCrop>();
  crops.forEach((crop) => {
    if (!cropByIndex.has(crop.image_index)) cropByIndex.set(crop.image_index, crop);
  });
  const candidates: CoverCandidate[] = [];
  for (let index = 0; index < files.length; index += 1) {
    const source = files[index];
    const crop = cropByIndex.get(index);
    let coverFile = source;
    let cropped = false;
    if (crop) {
      try {
        coverFile = await cropPhotoToCover(source, crop);
        cropped = true;
      } catch (err) {
        console.warn('Could not crop suggested cover; using the full photo instead.', err);
      }
    }
    candidates.push({
      file: coverFile,
      previewUrl: createObjectUrl(coverFile),
      cropped,
      sourceIndex: index,
    });
  }
  return candidates;
}

export default function RecipeImport({ mode = 'url' }: RecipeImportProps) {
  const navigate = useNavigate();
  const [url, setUrl] = React.useState('');
  const [isPrivate, setIsPrivate] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingElapsed, setLoadingElapsed] = React.useState(0);
  const [error, setError] = React.useState('');
  const [step, setStep] = React.useState<1 | 2>(1);
  const [previewData, setPreviewData] = React.useState<PreviewData | null>(null);
  const [photoFiles, setPhotoFiles] = React.useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = React.useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [coverCandidates, setCoverCandidates] = React.useState<CoverCandidate[]>([]);
  const coverCandidatesRef = React.useRef<CoverCandidate[]>([]);
  const [selectedCoverPhoto, setSelectedCoverPhoto] = React.useState<number | null>(null);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [ingredients, setIngredients] = React.useState<Ingredient[]>([]);
  const [instructions, setInstructions] = React.useState('');
  const [prepTime, setPrepTime] = React.useState<number | ''>('');
  const [cookTime, setCookTime] = React.useState<number | ''>('');
  const [servings, setServings] = React.useState<number | ''>('');
  const [difficulty, setDifficulty] = React.useState('');
  const [calories, setCalories] = React.useState<number | ''>('');
  const [tags, setTags] = React.useState<string[]>([]);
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

  React.useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') {
      setPhotoPreviews([]);
      return;
    }
    const urls = photoFiles.map((file) => URL.createObjectURL(file));
    setPhotoPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [photoFiles]);

  React.useEffect(
    () => () => {
      coverCandidatesRef.current.forEach((candidate) => revokeObjectUrl(candidate.previewUrl));
    },
    []
  );

  const replaceCoverCandidates = (next: CoverCandidate[]) => {
    coverCandidatesRef.current.forEach((candidate) => revokeObjectUrl(candidate.previewUrl));
    coverCandidatesRef.current = next;
    setCoverCandidates(next);
  };

  const loadingStatus =
    mode === 'photo'
      ? loadingElapsed < 5
        ? 'Reading the text in your photos…'
        : loadingElapsed < 15
          ? 'Still reading — recipes with several photos can take a moment…'
          : 'Combining the pages into one recipe…'
      : loadingElapsed < 4
        ? 'Attempting to load the recipe page…'
        : loadingElapsed < 12
          ? 'The site is taking a while. We may retry automatically if it blocks or stalls the request…'
          : 'Still trying — we retry up to 3 times with a short pause between attempts. This can take up to a minute.';

  const applyPreviewData = (data: PreviewData) => {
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
    setTags(data.recipe.tags ?? []);
  };

  const handleFetchPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await api.get<PreviewData>('/recipes/import/preview', { params: { url: url.trim() } });
      applyPreviewData(response.data);
      replaceCoverCandidates([]);
      setSelectedCoverUrl(null);
      setSelectedCoverPhoto(null);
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

  const handleAddPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;
    setError('');
    const combined = [...photoFiles, ...picked];
    if (combined.length > MAX_PHOTOS) {
      setError(`You can upload up to ${MAX_PHOTOS} photos at a time.`);
    }
    setPhotoFiles(combined.slice(0, MAX_PHOTOS));
  };

  const handleCapturePhoto = (file: File) => {
    setCameraOpen(false);
    if (photoFiles.length >= MAX_PHOTOS) {
      setError(`You can upload up to ${MAX_PHOTOS} photos at a time.`);
      return;
    }
    setError('');
    setPhotoFiles([...photoFiles, file]);
  };

  const removePhoto = (index: number) => {
    setPhotoFiles((prev) => prev.filter((_, i) => i !== index));
    setSelectedCoverPhoto((current) => {
      if (current == null) return null;
      if (current === index) return null;
      if (current > index) return current - 1;
      return current;
    });
  };

  const handleFetchPhotoPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoFiles.length) {
      setError('Choose at least one photo of the recipe.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      photoFiles.forEach((file) => formData.append('files', file));
      const response = await api.post<PreviewData>('/recipes/import/photo', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const candidates = await buildCoverCandidates(photoFiles, response.data.cover_crops ?? []);
      replaceCoverCandidates(candidates);
      applyPreviewData(response.data);
      setSelectedCoverUrl(null);
      const firstCropped = candidates.findIndex((candidate) => candidate.cropped);
      setSelectedCoverPhoto(candidates.length ? (firstCropped >= 0 ? firstCropped : 0) : null);
      setStep(2);
    } catch (err: unknown) {
      console.error('Error reading recipe photos:', err);
      const response = (err as {
        response?: { status?: number; data?: { detail?: unknown } };
      })?.response;
      const detail = response?.data?.detail;
      setError(
        response?.status === 413
          ? 'Those photos are too large to upload together. Try fewer photos or smaller images.'
          : typeof detail === 'string'
            ? detail
            : 'Could not read a recipe from those photos. Try clearer photos or create the recipe manually.'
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
      let coverImageUrl = selectedCoverUrl || undefined;
      const coverCandidate = selectedCoverPhoto != null ? coverCandidates[selectedCoverPhoto] : null;
      if (mode === 'photo' && coverCandidate) {
        const coverData = new FormData();
        coverData.append('file', coverCandidate.file);
        const uploadResponse = await api.post<{ image_url: string }>('/recipes/upload-image', coverData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        coverImageUrl = uploadResponse.data.image_url;
      }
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
          source_url: previewData?.recipe?.source_url || (mode === 'url' ? url.trim() : '') || null,
          tags,
        },
        is_private: isPrivate,
        cover_image_url: coverImageUrl,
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

  const goBackToSource = () => {
    setStep(1);
    setError('');
    setPreviewData(null);
    replaceCoverCandidates([]);
    setSelectedCoverPhoto(null);
  };
  const sourceWord = mode === 'photo' ? 'photos' : 'URL';
  const croppedCoverCount = coverCandidates.filter((candidate) => candidate.cropped).length;
  return (
    <div className="h-wrap h-page">
      <button type="button" className="h-back" style={{ marginBottom: 8 }} onClick={() => (step === 2 ? goBackToSource() : navigate('/add'))}>
        <Icon name="chevL" />
        {step === 2 ? `Back to ${sourceWord}` : 'Add a recipe'}
      </button>

      <div className="h-page-head" style={{ marginTop: 10 }}>
        <div>
          <span className="h-eyebrow">Import · Step {step} of 2</span>
          <h1>
            {step === 1
              ? mode === 'photo'
                ? 'Import from photos.'
                : 'Import from a link.'
              : 'Review & edit.'}
          </h1>
          <p>
            {step === 1
              ? mode === 'photo'
                ? 'Upload one or more photos or scans of a recipe. We’ll read the text and build an editable preview.'
                : 'Paste a recipe URL, then review and fix the preview before importing.'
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
          {mode === 'photo' ? (
            <form onSubmit={handleFetchPhotoPreview} style={{ display: 'grid', gap: 16 }}>
              <div className="h-field">
                <label htmlFor="import-photos">Recipe photos</label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                  <label className="h-btn h-btn-ghost h-btn-sm" style={{ cursor: 'pointer' }}>
                    <Icon name="upload" />
                    Upload photos
                    <input
                      id="import-photos"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      multiple
                      className="h-sr"
                      onChange={handleAddPhotos}
                      disabled={loading}
                    />
                  </label>
                  <button
                    type="button"
                    className="h-btn h-btn-ghost h-btn-sm"
                    onClick={() => setCameraOpen(true)}
                    disabled={loading || photoFiles.length >= MAX_PHOTOS}
                    title={photoFiles.length >= MAX_PHOTOS ? `Up to ${MAX_PHOTOS} photos at a time` : undefined}
                  >
                    <Icon name="camera" />
                    Take photo
                  </button>
                  <span className="h-field-hint" style={{ margin: 0 }}>
                    {photoFiles.length
                      ? `${photoFiles.length} photo${photoFiles.length === 1 ? '' : 's'} selected`
                      : `Up to ${MAX_PHOTOS} photos`}
                  </span>
                </div>
                <span className="h-field-hint">
                  Upload scans or screenshots, or take a photo in-app with a live page-crop guide. Add several photos
                  if the ingredients and method are on separate pages.
                </span>
              </div>
              {photoPreviews.length > 0 && (
                <div className="h-photo-grid">
                  {photoPreviews.map((src, index) => (
                    <div key={`${photoFiles[index]?.name ?? 'photo'}-${index}`} className="h-photo-item">
                      <img src={src} alt={`Selected recipe photo ${index + 1}`} />
                      <button
                        type="button"
                        className="h-photo-remove"
                        onClick={() => removePhoto(index)}
                        aria-label={`Remove photo ${index + 1}`}
                      >
                        <Icon name="x" size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <label className="h-check-row">
                <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
                <span>Make private (only visible to you)</span>
              </label>
              <div className="h-form-actions" style={{ marginTop: 4 }}>
                <button type="submit" className="h-btn h-btn-primary h-btn-lg" disabled={loading || photoFiles.length === 0}>
                  {loading ? 'Reading photos…' : 'Next: Preview'}
                  <Icon name="arrowR" />
                </button>
                <Link to="/add" className="h-btn h-btn-ghost h-btn-lg">
                  Back
                </Link>
              </div>
            </form>
          ) : (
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
          )}
          {loading && (
            <div className="h-tip-box" role="status" aria-live="polite" style={{ marginTop: 16 }}>
              <Icon name="leaf" />
              <div>
                <strong>{mode === 'photo' ? 'Reading the recipe photos…' : 'Fetching the recipe page…'}</strong>
                <div>{loadingStatus}</div>
                {mode === 'url' && (
                  <div style={{ marginTop: 4, color: 'var(--muted)', fontSize: 13 }}>
                    Some recipe sites temporarily block automated requests. We retry up to 3 times before giving up.
                  </div>
                )}
              </div>
            </div>
          )}
          <div className="h-tip-box" style={{ marginTop: 20 }}>
            <Icon name="leaf" />
            <div>
              {mode === 'photo' ? (
                <>
                  <strong>Tip:</strong> OCR reads the text, then an AI vision model tidies it into a recipe. Check
                  quantities and steps in the preview before saving. Prefer a link?{' '}
                  <Link to="/add/import" style={{ textDecoration: 'underline' }}>
                    Import from URL
                  </Link>
                  .
                </>
              ) : (
                <>
                  <strong>Tip:</strong> if a page does not import cleanly, choose{' '}
                  <Link to="/add/manual" style={{ textDecoration: 'underline' }}>
                    Write it out
                  </Link>{' '}
                  and paste the details by hand, or{' '}
                  <Link to="/add/import/photo" style={{ textDecoration: 'underline' }}>
                    import from photos
                  </Link>
                  .
                </>
              )}
            </div>
          </div>
        </section>
      ) : (
        previewData && (
          <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            {error && (
              <div className="h-error-box" role="alert">
                <strong>Something went wrong</strong>
                <div>{error}</div>
              </div>
            )}

            <section className="h-panel">
              <div className="h-panel-head">
                <h2>The basics</h2>
                <span className="h-tag">{mode === 'photo' ? 'Imported from photos' : 'Imported from URL'}</span>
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
              <div className="h-field" style={{ marginTop: 16 }}>
                <label>Tags</label>
                <TagEditor
                  tags={tags}
                  onChange={setTags}
                  placeholder="Add a tag, e.g. Vegetarian"
                  emptyText="No tags suggested for this recipe yet."
                />
                <span className="h-field-hint">
                  Auto-suggested by AI from the recipe. Edit or remove anything before importing.
                </span>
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
                <span className="h-tag">
                  {mode === 'photo'
                    ? croppedCoverCount > 0
                      ? `${croppedCoverCount} cropped`
                      : `${coverCandidates.length || photoFiles.length} full`
                    : `${previewData.image_urls?.length || 0} found`}
                </span>
              </div>
              {mode === 'photo' ? (
                coverCandidates.length ? (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                      {coverCandidates.map((candidate, index) => {
                        const selected = selectedCoverPhoto === index;
                        const sourceNumber = candidate.sourceIndex + 1;
                        const label = candidate.cropped
                          ? `Use cropped cover from photo ${sourceNumber}`
                          : `Use photo ${sourceNumber} as cover`;
                        return (
                          <button
                            key={`${candidate.file.name}-${index}`}
                            type="button"
                            onClick={() => setSelectedCoverPhoto(selected ? null : index)}
                            className={`h-import-thumb ${selected ? 'selected' : ''}`}
                            aria-label={selected ? `${label} (selected)` : label}
                          >
                            <img
                              src={candidate.previewUrl}
                              alt={
                                candidate.cropped
                                  ? `Cropped cover suggestion from photo ${sourceNumber}`
                                  : `Recipe photo ${sourceNumber}`
                              }
                            />
                          </button>
                        );
                      })}
                    </div>
                    <p className="h-muted" style={{ fontSize: 13.5, marginTop: 10 }}>
                      {croppedCoverCount > 0
                        ? croppedCoverCount === 1
                          ? 'We found a food photo on your upload and cropped it for the cover. Choose another if you prefer.'
                          : `We found ${croppedCoverCount} food photos on your upload and cropped them for the cover. Choose another if you prefer.`
                        : 'No food photo was detected on the page, so the full upload is suggested as the cover.'}
                    </p>
                  </>
                ) : (
                  <p className="h-muted" style={{ fontSize: 13.5 }}>No photos attached — you can add a cover after importing.</p>
                )
              ) : previewData.image_urls?.length ? (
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
              <button type="button" className="h-btn h-btn-ghost h-btn-lg" onClick={goBackToSource}>
                Back
              </button>
              <Link to="/recipes" className="h-btn h-btn-ghost h-btn-lg">
                Cancel
              </Link>
            </div>
          </div>
        )
      )}
      <CameraCaptureDialog open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={handleCapturePhoto} />
    </div>
  );
}
