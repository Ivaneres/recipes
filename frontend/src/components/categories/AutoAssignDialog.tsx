import * as React from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import { useToast } from '../ui/Toast';
import { Icon } from '../hearth/Icon';
import { handleImageError, resolveImageUrl } from '../../utils/imageUrl';
import { apiErrorDetail } from '../../utils/apiError';
import type { AutoAssignResponse, AutoAssignSuggestion, CategorySummary } from '../../types/category';

type ReviewRow = AutoAssignSuggestion & {
  chosenCategoryId: number;
  include: boolean;
};

type AutoAssignDialogProps = {
  open: boolean;
  categories: CategorySummary[];
  onClose: () => void;
  onApplied: () => void | Promise<void>;
};

export function AutoAssignDialog({ open, categories, onClose, onApplied }: AutoAssignDialogProps) {
  const { push } = useToast();
  const [loading, setLoading] = React.useState(false);
  const [applying, setApplying] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<ReviewRow[]>([]);
  const requestId = React.useRef(0);

  const loadSuggestions = React.useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setMessage(null);
    setRows([]);
    try {
      const response = await api.post<AutoAssignResponse>('/categories/auto-assign');
      if (id !== requestId.current) return;
      if (!response.data.suggestions.length) {
        setMessage(response.data.message || 'Every recipe is already in a category.');
      } else {
        setRows(
          response.data.suggestions.map((suggestion) => ({
            ...suggestion,
            chosenCategoryId: suggestion.category_id,
            include: true,
          }))
        );
      }
    } catch (err) {
      if (id !== requestId.current) return;
      setError(apiErrorDetail(err, 'Could not generate category suggestions. Try again in a moment.'));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (open) {
      void loadSuggestions();
    } else {
      requestId.current += 1;
    }
  }, [open, loadSuggestions]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !applying) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, applying, onClose]);

  if (!open) return null;

  const included = rows.filter((row) => row.include);
  const allIncluded = rows.length > 0 && included.length === rows.length;
  const groupedRows = categories
    .map((category) => ({
      category,
      rows: rows.filter((row) => row.chosenCategoryId === category.id),
    }))
    .filter((group) => group.rows.length > 0);

  const toggleAll = () => {
    const next = !allIncluded;
    setRows((prev) => prev.map((row) => ({ ...row, include: next })));
  };

  const applySelected = async () => {
    if (!included.length || applying) return;
    setApplying(true);
    setError(null);
    try {
      const response = await api.post<{ added: number }>('/categories/assignments', {
        assignments: included.map((row) => ({
          recipe_id: row.recipe_id,
          category_id: row.chosenCategoryId,
        })),
      });
      const added = response.data.added ?? included.length;
      push({
        kind: 'success',
        title: 'Recipes assigned',
        message: `${added} recipe${added === 1 ? '' : 's'} added to categories.`,
      });
      await onApplied();
      onClose();
    } catch (err) {
      setError(apiErrorDetail(err, 'Could not apply the selected suggestions. Try again.'));
    } finally {
      setApplying(false);
    }
  };

  return createPortal(
    <div
      className="h-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !applying) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cat-auto-title"
        className="h-modal h-cat-assign-modal"
      >
        <button
          type="button"
          className="h-modal-close"
          onClick={onClose}
          aria-label="Close"
          disabled={applying}
        >
          <Icon name="x" />
        </button>

        <div style={{ paddingRight: 36 }}>
          <span className="h-eyebrow">Admin · Auto-assign</span>
          <h2 id="cat-auto-title">Review category suggestions</h2>
          <p>
            These recipes are not in a category yet. They’re grouped by suggested category so you
            can review one group at a time — change a category, untick anything you don’t want,
            then apply.
          </p>
        </div>

        {error && rows.length === 0 && (
          <div className="h-error-box" role="alert" style={{ marginTop: 16 }}>
            {error}
          </div>
        )}

        {loading && (
          <div className="h-cat-assign-state" role="status" aria-live="polite">
            <span className="h-cat-assign-spark">
              <Icon name="spark" />
            </span>
            <strong>Reading your recipes…</strong>
            <p>Matching each unassigned recipe to the closest category. This can take a few seconds.</p>
          </div>
        )}

        {!loading && message && !error && (
          <div className="h-cat-assign-state" role="status">
            <span className="h-cat-assign-spark">
              <Icon name="check" />
            </span>
            <strong>Nothing left to assign</strong>
            <p>{message}</p>
            <button type="button" className="h-btn h-btn-ghost" onClick={onClose} style={{ marginTop: 14 }}>
              Close
            </button>
          </div>
        )}

        {!loading && rows.length > 0 && (
          <>
            <div className="h-cat-assign-toolbar">
              <label className="h-cat-assign-checkline">
                <input type="checkbox" checked={allIncluded} onChange={toggleAll} />
                <span>Select all</span>
              </label>
              <span className="h-cat-assign-count">
                {rows.length} unassigned recipe{rows.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="h-cat-assign-list">
              {groupedRows.map(({ category, rows: categoryRows }) => (
                <section
                  key={category.id}
                  className="h-cat-assign-group"
                  aria-label={`Suggested recipes for ${category.name}`}
                >
                  <div className="h-cat-assign-grouphead">
                    <h3>{category.name}</h3>
                    <span>
                      {categoryRows.filter((row) => row.include).length} of {categoryRows.length}{' '}
                      selected
                    </span>
                  </div>
                  <div className="h-cat-assign-grouplist">
                    {categoryRows.map((row) => (
                      <div
                        key={row.recipe_id}
                        className={`h-cat-assign-row ${row.include ? '' : 'is-skipped'}`}
                      >
                        <label className="h-cat-assign-checkline h-cat-assign-rowcheck">
                          <input
                            type="checkbox"
                            checked={row.include}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.recipe_id === row.recipe_id
                                    ? { ...item, include: e.target.checked }
                                    : item
                                )
                              )
                            }
                            aria-label={`Include ${row.recipe_title}`}
                          />
                        </label>
                        <img
                          src={resolveImageUrl(row.recipe_image)}
                          alt=""
                          onError={handleImageError}
                          loading="lazy"
                        />
                        <div className="h-cat-assign-copy">
                          <strong>{row.recipe_title}</strong>
                          {row.reason && <p>{row.reason}</p>}
                        </div>
                        <select
                          className="h-select h-cat-assign-select"
                          value={row.chosenCategoryId}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item) =>
                                item.recipe_id === row.recipe_id
                                  ? { ...item, chosenCategoryId: Number(e.target.value) }
                                  : item
                              )
                            )
                          }
                          aria-label={`Category for ${row.recipe_title}`}
                          disabled={!row.include || applying}
                        >
                          {categories.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <div className="h-cat-assign-foot">
              {error && (
                <span className="h-cat-assign-footerr" role="alert">
                  {error}
                </span>
              )}
              <button type="button" className="h-btn h-btn-ghost" onClick={onClose} disabled={applying}>
                Cancel
              </button>
              <button
                type="button"
                className="h-btn h-btn-primary"
                onClick={() => void applySelected()}
                disabled={!included.length || applying}
              >
                <Icon name="check" />
                {applying
                  ? 'Applying…'
                  : `Apply ${included.length} assignment${included.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </>
        )}

        {!loading && error && rows.length === 0 && (
          <div className="h-cat-assign-foot" style={{ paddingLeft: 0, paddingRight: 0 }}>
            <button type="button" className="h-btn h-btn-ghost" onClick={onClose}>
              Close
            </button>
            <button type="button" className="h-btn h-btn-primary" onClick={() => void loadSuggestions()}>
              <Icon name="spark" />
              Try again
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
