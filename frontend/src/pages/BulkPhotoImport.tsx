import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Icon } from '../components/hearth/Icon';
import { CameraCaptureDialog } from '../components/hearth/CameraCaptureDialog';
import { TagEditor } from '../components/hearth/TagEditor';
import {
  buildRecipeCoverCandidates,
  revokeObjectUrl,
  type CoverCandidate,
  type CoverCrop,
} from '../utils/photoCover';
import type { Ingredient } from '../types/recipe';

interface BulkPreviewRecipe {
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

interface BulkPreviewItem {
  recipe: BulkPreviewRecipe;
  raw_ingredient_lines: string[];
  image_urls: string[];
  instructions_raw?: string | null;
  cover_crops?: CoverCrop[];
  image_indices?: number[];
}

interface BulkResponse {
  recipes: BulkPreviewItem[];
  image_count: number;
}

interface BulkDraft {
  key: string;
  preview: BulkPreviewItem;
  title: string;
  tags: string[];
  coverCandidates: CoverCandidate[];
  selectedCover: number | null;
  include: boolean;
}

const MAX_BULK_PHOTOS = 24;

function stepCount(preview: BulkPreviewItem): number {
  const text = preview.instructions_raw ?? preview.recipe.instructions ?? '';
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean).length;
}

export default function BulkPhotoImport() {
  const navigate = useNavigate();
  const [photos, setPhotos] = React.useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = React.useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = React.useState(false);
  const [isPrivate, setIsPrivate] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [loadingElapsed, setLoadingElapsed] = React.useState(0);
  const [error, setError] = React.useState('');
  const [step, setStep] = React.useState<1 | 2>(1);
  const [drafts, setDrafts] = React.useState<BulkDraft[]>([]);
  const draftsRef = React.useRef<BulkDraft[]>([]);
  const [importing, setImporting] = React.useState(false);
  const [importProgress, setImportProgress] = React.useState({ done: 0, total: 0 });

  React.useEffect(() => {
    if (!loading) {
      setLoadingElapsed(0);
      return;
    }
    const timer = window.setInterval(() => setLoadingElapsed((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  React.useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') {
      setPhotoPreviews([]);
      return;
    }
    const urls = photos.map((file) => URL.createObjectURL(file));
    setPhotoPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [photos]);

  React.useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  React.useEffect(
    () => () => {
      draftsRef.current.forEach((draft) =>
        draft.coverCandidates.forEach((candidate) => revokeObjectUrl(candidate.previewUrl))
      );
    },
    []
  );

  const loadingStatus =
    loadingElapsed < 6
      ? 'Reading your photos and splitting out the recipes…'
      : loadingElapsed < 18
        ? 'Still working — batches with several photos can take a moment…'
        : 'Almost there — finishing the recipe split…';

  const replaceDrafts = (next: BulkDraft[]) => {
    draftsRef.current.forEach((draft) =>
      draft.coverCandidates.forEach((candidate) => revokeObjectUrl(candidate.previewUrl))
    );
    draftsRef.current = next;
    setDrafts(next);
  };

  const handleAddPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!picked.length) return;
    setError('');
    const combined = [...photos, ...picked];
    if (combined.length > MAX_BULK_PHOTOS) {
      setError(`You can add up to ${MAX_BULK_PHOTOS} photos at a time.`);
    }
    setPhotos(combined.slice(0, MAX_BULK_PHOTOS));
  };

  const handleCapturePhoto = (file: File) => {
    if (photos.length >= MAX_BULK_PHOTOS) {
      setError(`You can add up to ${MAX_BULK_PHOTOS} photos at a time.`);
      return;
    }
    setError('');
    setPhotos((prev) => (prev.length >= MAX_BULK_PHOTOS ? prev : [...prev, file]));
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSplitPhotos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photos.length) {
      setError('Add at least one photo to import.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      photos.forEach((file) => formData.append('files', file));
      const response = await api.post<BulkResponse>('/recipes/import/photos/bulk', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const items = response.data.recipes ?? [];
      const built: BulkDraft[] = [];
      for (let index = 0; index < items.length; index += 1) {
        const preview = items[index];
        const candidates = await buildRecipeCoverCandidates(
          photos,
          preview.image_indices,
          preview.cover_crops
        );
        const firstCropped = candidates.findIndex((candidate) => candidate.cropped);
        built.push({
          key: `bulk-draft-${index}-${Date.now()}`,
          preview,
          title: preview.recipe.title || 'Imported Recipe',
          tags: preview.recipe.tags ?? [],
          coverCandidates: candidates,
          selectedCover: candidates.length ? (firstCropped >= 0 ? firstCropped : 0) : null,
          include: true,
        });
      }
      replaceDrafts(built);
      setStep(2);
    } catch (err: unknown) {
      console.error('Error splitting recipe photos:', err);
      const response = (err as {
        response?: { status?: number; data?: { detail?: unknown } };
      })?.response;
      const detail = response?.data?.detail;
      setError(
        response?.status === 413
          ? 'That batch is too large to upload together. Try fewer or smaller photos.'
          : typeof detail === 'string'
            ? detail
            : 'Could not split recipes from those photos. Try clearer photos or fewer at a time.'
      );
    } finally {
      setLoading(false);
    }
  };

  const updateDraft = (key: string, updater: (draft: BulkDraft) => BulkDraft) => {
    setDrafts((prev) => prev.map((draft) => (draft.key === key ? updater(draft) : draft)));
  };

  const backToPhotos = () => {
    setStep(1);
    setError('');
    replaceDrafts([]);
  };

  const includedDrafts = drafts.filter((draft) => draft.include);

  const handleImportAll = async () => {
    if (!includedDrafts.length || importing) return;
    const targets = includedDrafts;
    setImporting(true);
    setError('');
    setImportProgress({ done: 0, total: targets.length });
    let imported = 0;
    try {
      for (const draft of targets) {
        setImportProgress({ done: imported, total: targets.length });
        let coverImageUrl: string | undefined;
        const candidate = draft.selectedCover != null ? draft.coverCandidates[draft.selectedCover] : null;
        if (candidate) {
          const coverData = new FormData();
          coverData.append('file', candidate.file);
          const upload = await api.post<{ image_url: string }>('/recipes/upload-image', coverData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
          coverImageUrl = upload.data.image_url;
        }
        await api.post('/recipes/import/confirm', {
          recipe: {
            ...draft.preview.recipe,
            title: draft.title.trim() || 'Imported Recipe',
            tags: draft.tags,
          },
          is_private: isPrivate,
          cover_image_url: coverImageUrl,
        });
        imported += 1;
        draft.coverCandidates.forEach((item) => revokeObjectUrl(item.previewUrl));
        setDrafts((prev) => prev.filter((item) => item.key !== draft.key));
        setImportProgress({ done: imported, total: targets.length });
      }
      navigate('/recipes');
    } catch (err: unknown) {
      console.error('Error importing recipe batch:', err);
      const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
      const message = typeof detail === 'string' ? detail : 'Failed to import recipe batch.';
      setError(
        imported > 0
          ? `Imported ${imported} recipe${imported === 1 ? '' : 's'}, then stopped: ${message}`
          : message
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="h-wrap h-page">
      <button
        type="button"
        className="h-back"
        style={{ marginBottom: 8 }}
        onClick={() => (step === 2 ? backToPhotos() : navigate('/add'))}
      >
        <Icon name="chevL" />
        {step === 2 ? 'Back to photos' : 'Add a recipe'}
      </button>

      <div className="h-page-head" style={{ marginTop: 10 }}>
        <div>
          <span className="h-eyebrow">Import many recipes · Step {step} of 2</span>
          <h1>{step === 1 ? 'Import many recipes.' : `Review ${drafts.length} recipes.`}</h1>
          <p>
            {step === 1
              ? 'Add photos of different recipes — upload a batch or take photos one after another. We’ll split them into separate recipe drafts.'
              : 'Check titles, tags and covers, skip any drafts you don’t want, then import the batch. Full details can be edited afterwards.'}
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
          <form onSubmit={handleSplitPhotos} style={{ display: 'grid', gap: 16 }}>
            <div className="h-field">
              <label htmlFor="bulk-photos">Recipe photos</label>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="h-btn h-btn-ghost h-btn-sm" style={{ cursor: 'pointer' }}>
                  <Icon name="upload" />
                  Upload photos
                  <input
                    id="bulk-photos"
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
                  disabled={loading || photos.length >= MAX_BULK_PHOTOS}
                  title={
                    photos.length >= MAX_BULK_PHOTOS
                      ? `Up to ${MAX_BULK_PHOTOS} photos at a time`
                      : undefined
                  }
                >
                  <Icon name="camera" />
                  Take photos
                </button>
                <span className="h-field-hint" style={{ margin: 0 }}>
                  {photos.length
                    ? `${photos.length} photo${photos.length === 1 ? '' : 's'} selected`
                    : `Up to ${MAX_BULK_PHOTOS} photos`}
                </span>
              </div>
              <span className="h-field-hint">
                Mix uploads and in-app photos. You can take several photos in a row without leaving the
                camera; each shot is cropped to a page guide.
              </span>
            </div>
            {photoPreviews.length > 0 && (
              <div className="h-photo-grid">
                {photoPreviews.map((src, index) => (
                  <div key={`${photos[index]?.name ?? 'photo'}-${index}`} className="h-photo-item">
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
              <span>Make these recipes private (only visible to you)</span>
            </label>
            <div className="h-form-actions" style={{ marginTop: 4 }}>
              <button type="submit" className="h-btn h-btn-primary h-btn-lg" disabled={loading || photos.length === 0}>
                {loading ? 'Splitting photos…' : 'Next: Split into recipes'}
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
                <strong>Splitting your photos into recipes…</strong>
                <div>{loadingStatus}</div>
              </div>
            </div>
          )}
          <div className="h-tip-box" style={{ marginTop: 20 }}>
            <Icon name="leaf" />
            <div>
              <strong>Tip:</strong> include every page of a recipe (for example ingredients and method) so
              they’re grouped together. Photos of different recipes are split into separate drafts. Need just
              one recipe? <Link to="/add/import/photo" style={{ textDecoration: 'underline' }}>Import a single recipe</Link>.
            </div>
          </div>
        </section>
      ) : (
        <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          {error && (
            <div className="h-error-box" role="alert">
              <strong>Something went wrong</strong>
              <div>{error}</div>
            </div>
          )}
          {drafts.map((draft, index) => {
            const ingredientCount =
              draft.preview.recipe.ingredients?.length ?? draft.preview.raw_ingredient_lines?.length ?? 0;
            const instructions = draft.preview.instructions_raw ?? draft.preview.recipe.instructions ?? '';
            const sourcePhotos = (draft.preview.image_indices ?? [])
              .map((value) => value + 1)
              .filter((value) => value > 0);
            return (
              <section
                key={draft.key}
                className={`h-panel h-bulk-recipe ${draft.include ? '' : 'is-skipped'}`}
              >
                <div className="h-panel-head">
                  <h2>
                    {index + 1}. {draft.title.trim() || 'Imported Recipe'}
                  </h2>
                  <label className="h-check-row h-bulk-include">
                    <input
                      type="checkbox"
                      checked={draft.include}
                      onChange={(e) =>
                        updateDraft(draft.key, (current) => ({ ...current, include: e.target.checked }))
                      }
                    />
                    <span>Import</span>
                  </label>
                </div>
                <p className="h-bulk-meta">
                  {ingredientCount} ingredient{ingredientCount === 1 ? '' : 's'} · {stepCount(draft.preview)}{' '}
                  step{stepCount(draft.preview) === 1 ? '' : 's'}
                  {sourcePhotos.length > 0
                    ? ` · from photo${sourcePhotos.length === 1 ? '' : 's'} ${sourcePhotos.join(', ')}`
                    : ''}
                </p>
                <div className="h-field">
                  <label htmlFor={`bulk-title-${index}`}>Title</label>
                  <input
                    id={`bulk-title-${index}`}
                    className="h-input"
                    value={draft.title}
                    onChange={(e) =>
                      updateDraft(draft.key, (current) => ({ ...current, title: e.target.value }))
                    }
                    placeholder="Recipe title"
                  />
                </div>
                <div className="h-field" style={{ marginTop: 14 }}>
                  <label>Tags</label>
                  <TagEditor
                    tags={draft.tags}
                    onChange={(tags) => updateDraft(draft.key, (current) => ({ ...current, tags }))}
                    placeholder="Add a tag, e.g. Vegetarian"
                    emptyText="No tags suggested for this recipe."
                  />
                </div>
                {draft.coverCandidates.length > 0 && (
                  <div className="h-field" style={{ marginTop: 14 }}>
                    <label>Cover image</label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10 }}>
                      {draft.coverCandidates.map((candidate, coverIndex) => {
                        const selected = draft.selectedCover === coverIndex;
                        const globalPhoto = draft.preview.image_indices?.[candidate.sourceIndex];
                        const sourceNumber = typeof globalPhoto === 'number' ? globalPhoto + 1 : candidate.sourceIndex + 1;
                        const label = candidate.cropped
                          ? `Use cropped cover from photo ${sourceNumber} for ${draft.title || 'recipe'}`
                          : `Use photo ${sourceNumber} as cover for ${draft.title || 'recipe'}`;
                        return (
                          <button
                            key={`${candidate.file.name}-${coverIndex}`}
                            type="button"
                            onClick={() =>
                              updateDraft(draft.key, (current) => ({
                                ...current,
                                selectedCover: selected ? null : coverIndex,
                              }))
                            }
                            className={`h-import-thumb ${selected ? 'selected' : ''}`}
                            aria-label={selected ? `${label} (selected)` : label}
                          >
                            <img
                              src={candidate.previewUrl}
                              alt={
                                candidate.cropped
                                  ? `Cropped cover suggestion for ${draft.title}`
                                  : `Recipe photo ${sourceNumber} for ${draft.title}`
                              }
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <details className="h-bulk-details">
                  <summary>Preview ingredients &amp; method</summary>
                  {draft.preview.raw_ingredient_lines?.length ? (
                    <ul>
                      {draft.preview.raw_ingredient_lines.map((line, lineIndex) => (
                        <li key={`${line}-${lineIndex}`}>{line}</li>
                      ))}
                    </ul>
                  ) : (
                    <p>No ingredients extracted.</p>
                  )}
                  <p className="h-bulk-method">{instructions || 'No method extracted.'}</p>
                </details>
              </section>
            );
          })}

          <div className="h-form-actions" style={{ marginTop: 0 }}>
            <button
              type="button"
              className="h-btn h-btn-primary h-btn-lg"
              onClick={() => void handleImportAll()}
              disabled={importing || includedDrafts.length === 0}
            >
              {importing
                ? `Importing ${Math.min(importProgress.done + 1, importProgress.total)}/${importProgress.total}…`
                : `Import ${includedDrafts.length} recipe${includedDrafts.length === 1 ? '' : 's'}`}
            </button>
            <button type="button" className="h-btn h-btn-ghost h-btn-lg" onClick={backToPhotos}>
              Back to photos
            </button>
            <Link to="/recipes" className="h-btn h-btn-ghost h-btn-lg">
              Cancel
            </Link>
          </div>
        </div>
      )}

      <CameraCaptureDialog
        open={cameraOpen}
        continuous
        captureCount={photos.length}
        maxPhotos={MAX_BULK_PHOTOS}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCapturePhoto}
      />
    </div>
  );
}
