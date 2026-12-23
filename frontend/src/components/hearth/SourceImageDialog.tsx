import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import type { Recipe } from '../../types/recipe';
import { Icon } from './Icon';

interface SourceImageDialogProps {
  open: boolean;
  recipe: Recipe;
  onClose: () => void;
  onUpdated: (recipe: Recipe) => void;
}

function errorDetail(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof detail === 'string' ? detail : fallback;
}

export function SourceImageDialog({ open, recipe, onClose, onUpdated }: SourceImageDialogProps) {
  const [candidates, setCandidates] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    if (!recipe.source_url) {
      setCandidates([]);
      setSelected(null);
      setError('This recipe has no source URL saved. Add one in Edit recipe, or upload a cover manually.');
      setLoading(false);
      return;
    }
    let canceled = false;
    setLoading(true);
    setError('');
    setCandidates([]);
    setSelected(null);
    api
      .get<{ source_url: string; image_urls: string[] }>(`/recipes/${recipe.id}/source-images`)
      .then((res) => {
        if (canceled) return;
        const urls = res.data.image_urls ?? [];
        setCandidates(urls);
        setSelected(urls[0] ?? null);
        if (!urls.length) setError('No images were found on the original source page. Try adding a cover manually.');
      })
      .catch((err) => {
        if (!canceled) setError(errorDetail(err, 'Could not read images from the original source page.'));
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [open, recipe.id, recipe.source_url, refreshKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const host = (() => {
    try {
      return new URL(recipe.source_url || '').hostname.replace(/^www\./, '');
    } catch {
      return 'the original source';
    }
  })();

  const applySelectedImage = async () => {
    if (!selected) return;
    setSaving(true);
    setError('');
    try {
      const res = await api.post<Recipe>(`/recipes/${recipe.id}/reimport-image`, { image_url: selected });
      onUpdated(res.data);
      onClose();
    } catch (err) {
      setError(errorDetail(err, 'Could not download that image. Try another candidate.'));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="h-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="h-modal" style={{ width: 'min(720px, 100%)' }} role="dialog" aria-modal="true" aria-labelledby="source-image-title">
        <button type="button" className="h-modal-close" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
        <span className="h-eyebrow">Original source</span>
        <h2 id="source-image-title">Re-import cover image.</h2>
        <p>
          {recipe.source_url
            ? `We look for images on ${host} and download the one you choose into your own uploads, so it keeps working even if the source page changes.`
            : 'Add a source URL to this recipe to fetch its images.'}
        </p>

        {loading && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginTop: 18 }} aria-label="Loading source images">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-skeleton" style={{ aspectRatio: '4 / 3', borderRadius: 14 }} />
            ))}
          </div>
        )}

        {!loading && candidates.length > 0 && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10, marginTop: 18 }}>
              {candidates.map((url) => {
                const isSelected = selected === url;
                return (
                  <button
                    key={url}
                    type="button"
                    onClick={() => setSelected(url)}
                    className={`h-import-thumb ${isSelected ? 'selected' : ''}`}
                    aria-label={isSelected ? 'Selected source image' : 'Choose this source image'}
                    aria-pressed={isSelected}
                  >
                    <img
                      src={url}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.opacity = '0.25';
                      }}
                    />
                  </button>
                );
              })}
            </div>
            <p className="h-field-hint" style={{ marginTop: 10 }}>
              {candidates.length} {candidates.length === 1 ? 'image' : 'images'} found. Tap one to select it, then use it as the cover.
            </p>
          </>
        )}

        {error && (
          <div className="h-error-box" role="alert" style={{ marginTop: 16 }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 22 }}>
          {recipe.source_url && (
            <button
              type="button"
              className="h-btn h-btn-ghost"
              onClick={() => setRefreshKey((k) => k + 1)}
              disabled={loading || saving}
            >
              <Icon name="spark" />
              {candidates.length || error ? 'Try again' : 'Fetch images'}
            </button>
          )}
          <button type="button" className="h-btn h-btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          {candidates.length > 0 && (
            <button type="button" className="h-btn h-btn-primary" onClick={() => void applySelectedImage()} disabled={!selected || saving}>
              <Icon name="image" />
              {saving ? 'Downloading…' : 'Use selected image'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
