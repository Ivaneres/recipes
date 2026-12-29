import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useCollections } from '../context/CollectionsContext';
import { useToast } from '../components/ui/Toast';
import { Dialog } from '../components/ui/Dialog';
import { Icon } from '../components/hearth/Icon';
import { CollectionCover } from '../components/hearth/CollectionCover';
import { CollectionFormModal } from '../components/hearth/CollectionFormModal';
import { AddRecipesDialog } from '../components/hearth/AddRecipesDialog';
import {
  formatDuration,
  getCardProgress,
  stripHtml,
  totalTimeMinutes,
} from '../utils/recipeDisplay';
import { clearCookProgress } from '../utils/cookStorage';
import { handleImageError, resolveImageUrl } from '../utils/imageUrl';
import type { Collection } from '../types/collection';
import type { Recipe } from '../types/recipe';

interface DragState {
  recipeId: number;
  targetId: number | null;
  after: boolean;
}

function averageTime(collection: Collection): string | null {
  const times = collection.recipes
    .map((recipe) => totalTimeMinutes(recipe))
    .filter((minutes): minutes is number => minutes != null);
  if (!times.length) return null;
  return formatDuration(Math.round(times.reduce((sum, minutes) => sum + minutes, 0) / times.length));
}

export default function CollectionDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { push } = useToast();
  const {
    loading,
    error,
    refresh,
    getCollection,
    updateCollection,
    deleteCollection,
    removeRecipe,
    reorderCollection,
  } = useCollections();

  const collectionId = Number(id);
  const collection = Number.isFinite(collectionId) ? getCollection(collectionId) : undefined;

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const cardRefs = useRef(new Map<number, HTMLElement>());
  const dragRef = useRef<DragState | null>(null);
  const collectionRef = useRef<Collection | undefined>(collection);

  useEffect(() => {
    collectionRef.current = collection;
  }, [collection]);

  useEffect(() => {
    if (dragState?.recipeId == null) return;

    const onMove = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      ev.preventDefault();
      let targetId: number | null = null;
      let after = false;
      for (const [cardId, el] of cardRefs.current) {
        if (cardId === drag.recipeId) continue;
        const rect = el.getBoundingClientRect();
        if (
          ev.clientX >= rect.left &&
          ev.clientX <= rect.right &&
          ev.clientY >= rect.top &&
          ev.clientY <= rect.bottom
        ) {
          targetId = cardId;
          after = ev.clientX > rect.left + rect.width / 2;
          break;
        }
      }
      if (targetId == null) return;
      if (drag.targetId === targetId && drag.after === after) return;
      const next = { ...drag, targetId, after };
      dragRef.current = next;
      setDragState(next);
    };

    const finish = () => {
      const drag = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      document.body.classList.remove('h-col-dragging');
      if (!drag || drag.targetId == null) return;
      const current = collectionRef.current;
      if (!current) return;
      const ids = current.recipes.map((recipe) => recipe.id);
      const from = ids.indexOf(drag.recipeId);
      if (from < 0 || !ids.includes(drag.targetId)) return;
      ids.splice(from, 1);
      const insertAt = ids.indexOf(drag.targetId) + (drag.after ? 1 : 0);
      ids.splice(insertAt, 0, drag.recipeId);
      if (ids.join('|') === current.recipes.map((recipe) => recipe.id).join('|')) return;
      void reorderCollection(current.id, ids).catch((err) => {
        push({
          kind: 'error',
          title: 'Could not save the new order',
          message: err instanceof Error ? err.message : 'Please try again in a moment.',
        });
      });
    };

    const cancel = () => {
      dragRef.current = null;
      setDragState(null);
      document.body.classList.remove('h-col-dragging');
    };

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', cancel);
      document.body.classList.remove('h-col-dragging');
    };
  }, [dragState?.recipeId, push, reorderCollection]);

  if (loading && !collection) {
    return (
      <div className="h-wrap h-page">
        <div className="h-skeleton" style={{ height: 280, marginBottom: 24 }} />
        <div className="h-grid">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-skeleton" style={{ height: 300 }} />
          ))}
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="h-wrap h-page">
        <div className="h-empty">
          <strong>{error ? 'Could not load collection' : 'Collection not found'}</strong>
          <p>
            {error
              ? error
              : 'It may have been deleted, or the link is a little off.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
            {error ? (
              <button type="button" className="h-btn h-btn-primary" onClick={() => void refresh()}>
                Try again
              </button>
            ) : null}
            <Link to="/collections" className="h-btn h-btn-ghost">
              All collections
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const list = collection.recipes;
  const count = list.length;
  const cooked = list.filter((recipe) => getCardProgress(recipe)?.complete).length;
  const avg = averageTime(collection);

  const startCooking = (recipe: Recipe) => {
    const progress = getCardProgress(recipe);
    if (progress?.complete) clearCookProgress(recipe.id);
    navigate(`/recipes/${recipe.id}/cook`);
  };

  const handleRemove = async (recipe: Recipe) => {
    try {
      await removeRecipe(collection.id, recipe.id);
      push({ kind: 'success', message: `Removed from “${collection.name}”` });
    } catch (err) {
      push({
        kind: 'error',
        title: 'Could not remove recipe',
        message: err instanceof Error ? err.message : 'Please try again in a moment.',
      });
    }
  };

  const confirmDelete = async () => {
    setDeleteOpen(false);
    try {
      await deleteCollection(collection.id);
      push({
        kind: 'success',
        title: 'Collection deleted',
        message: 'The recipes are still in your library.',
      });
      navigate('/collections');
    } catch (err) {
      push({
        kind: 'error',
        title: 'Could not delete collection',
        message: err instanceof Error ? err.message : 'Please try again in a moment.',
      });
    }
  };

  const startDrag = (e: ReactPointerEvent<HTMLButtonElement>, recipeId: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const next = { recipeId, targetId: null, after: false };
    dragRef.current = next;
    setDragState(next);
    document.body.classList.add('h-col-dragging');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* pointer capture is best-effort */
    }
  };

  const moveBy = (recipeId: number, dir: number) => {
    const ids = list.map((recipe) => recipe.id);
    const from = ids.indexOf(recipeId);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    void reorderCollection(collection.id, ids)
      .then(() => {
        requestAnimationFrame(() => {
          const card = cardRefs.current.get(recipeId);
          card?.querySelector<HTMLButtonElement>('.h-col-drag')?.focus();
        });
      })
      .catch((err) => {
        push({
          kind: 'error',
          title: 'Could not save the new order',
          message: err instanceof Error ? err.message : 'Please try again in a moment.',
        });
      });
  };

  const handleDragKey = (e: ReactKeyboardEvent<HTMLButtonElement>, recipeId: number) => {
    const dir =
      e.key === 'ArrowLeft' || e.key === 'ArrowUp'
        ? -1
        : e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? 1
          : 0;
    if (!dir) return;
    e.preventDefault();
    moveBy(recipeId, dir);
  };

  return (
    <div className="h-wrap h-page">
      <div className="h-crumbs">
        <Link className="h-back" to="/collections">
          <Icon name="chevL" />
          All collections
        </Link>
      </div>

      <section className="h-col-hero">
        <div>
          <div className="h-col-hero-top">
            <span className="h-eyebrow">
              Collection · {cooked ? `${cooked} of ${count} cooked` : 'Yours to keep'}
            </span>
            <div className="h-col-hero-actions">
              <button
                type="button"
                className="h-col-manage"
                onClick={() => setEditOpen(true)}
                aria-label="Edit collection name and note"
                title="Edit collection name and note"
              >
                <Icon name="edit" />
                Edit name &amp; note
              </button>
              <button
                type="button"
                className="h-col-manage danger"
                onClick={() => setDeleteOpen(true)}
                aria-label="Delete collection"
                title="Delete this collection"
              >
                <Icon name="trash" />
                Delete
              </button>
            </div>
          </div>
          <h1 className="h-display">{collection.name}</h1>
          <p className="h-col-note">
            {collection.note ||
              'No note yet. Add one so future-you remembers why these recipes belong together.'}
          </p>
          <div className="h-col-stats">
            <div>
              <b>{count}</b>
              <span>Recipe{count === 1 ? '' : 's'}</span>
            </div>
            {count > 0 && (
              <div>
                <b>{avg ?? '—'}</b>
                <span>Average time</span>
              </div>
            )}
          </div>
        </div>
        <div className="h-col-hero-cover">
          <CollectionCover recipes={list} />
        </div>
      </section>

      <div className="h-col-list-head">
        <div>
          <h2 className="h-display">In this collection</h2>
          {count > 0 && (
            <p className="h-col-list-meta">
              Drag cards to reorder · {count} recipe{count === 1 ? '' : 's'}
            </p>
          )}
        </div>
        {count > 0 && (
          <button
            type="button"
            className="h-btn h-btn-primary h-btn-sm"
            onClick={() => setAddOpen(true)}
          >
            <Icon name="plus" />
            Add recipes
          </button>
        )}
      </div>

      {count > 0 ? (
        <div className="h-grid h-col-recipe-grid">
          {list.map((recipe) => {
            const progress = getCardProgress(recipe);
            const time = formatDuration(totalTimeMinutes(recipe));
            const description = stripHtml(recipe.description);
            const dragging = dragState?.recipeId === recipe.id;
            const dropTarget = dragState?.targetId === recipe.id;
            const cardClasses = [
              'h-card',
              'h-col-recipe-card',
              dragging ? 'dragging' : '',
              dropTarget ? (dragState?.after ? 'drag-after' : 'drag-before') : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <article
                key={recipe.id}
                className={cardClasses}
                data-testid={`collection-recipe-${recipe.id}`}
                ref={(el) => {
                  if (el) cardRefs.current.set(recipe.id, el);
                  else cardRefs.current.delete(recipe.id);
                }}
              >
                <Link
                  className="h-card-media"
                  to={`/recipes/${recipe.id}`}
                  aria-label={`View ${recipe.title}`}
                >
                  <img
                    src={resolveImageUrl(recipe.cover_image)}
                    alt={recipe.title}
                    loading="lazy"
                    onError={handleImageError}
                  />
                </Link>
                <button
                  type="button"
                  className="h-fav h-col-remove"
                  onClick={() => void handleRemove(recipe)}
                  aria-label={`Remove ${recipe.title} from ${collection.name}`}
                  title="Remove from collection"
                >
                  <Icon name="x" />
                </button>
                <div className="h-card-body">
                  <h3 className="h-card-title">
                    <Link to={`/recipes/${recipe.id}`}>{recipe.title}</Link>
                  </h3>
                  {description && <p className="h-card-short">{description}</p>}
                  <div className="h-card-meta">
                    {recipe.difficulty && (
                      <span>
                        <Icon name="flame" />
                        {recipe.difficulty}
                      </span>
                    )}
                    {recipe.servings != null && (
                      <span>
                        <Icon name="users" />
                        Serves {recipe.servings}
                      </span>
                    )}
                    {time && (
                      <span>
                        <Icon name="clock" />
                        {time}
                      </span>
                    )}
                  </div>
                  {progress && (
                    <div className="h-card-progress">
                      <span>
                        {progress.complete ? 'Completed' : `Step ${progress.current} / ${progress.total}`}
                      </span>
                      <span className="bar">
                        <i style={{ width: `${progress.pct}%` }} />
                      </span>
                    </div>
                  )}
                  <div className="h-col-recipe-actions">
                    <button
                      type="button"
                      className="h-btn h-btn-primary h-btn-sm"
                      onClick={() => startCooking(recipe)}
                    >
                      <Icon name="play" />
                      {progress?.complete
                        ? 'Cook again'
                        : progress
                          ? 'Resume cooking'
                          : 'Cook this'}
                    </button>
                    <Link className="h-btn h-btn-ghost h-btn-sm" to={`/recipes/${recipe.id}`}>
                      Details
                    </Link>
                    <button
                      type="button"
                      className="h-btn h-btn-ghost h-btn-sm h-col-drag"
                      onPointerDown={(e) => startDrag(e, recipe.id)}
                      onKeyDown={(e) => handleDragKey(e, recipe.id)}
                      aria-label={`Drag to reorder ${recipe.title}. Use arrow keys to move.`}
                      title="Drag to reorder"
                    >
                      <Icon name="grip" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="h-empty">
          <strong>This collection is waiting for its first recipe</strong>
          <p>
            Add a few dishes and they’ll gather here — then drag the cards to put them in the order
            you like.
          </p>
          <div style={{ marginTop: 18 }}>
            <button
              type="button"
              className="h-btn h-btn-primary"
              onClick={() => setAddOpen(true)}
            >
              <Icon name="plus" />
              Add recipes
            </button>
          </div>
        </div>
      )}

      {editOpen && (
        <CollectionFormModal
          initialName={collection.name}
          initialNote={collection.note}
          eyebrow="Edit collection"
          title="Collection details."
          description="Rename it or change the note. The recipes stay put."
          submitLabel="Save changes"
          busyLabel="Saving…"
          onClose={() => setEditOpen(false)}
          onSubmit={async ({ name, note }) => {
            await updateCollection(collection.id, { name, note });
            setEditOpen(false);
            push({ kind: 'success', title: 'Collection updated', message: 'Your changes are saved.' });
          }}
        />
      )}

      {deleteOpen && (
        <Dialog
          open
          title={`Delete “${collection.name}”?`}
          description={`The ${count} recipe${count === 1 ? '' : 's'} in it stay in your library — only the collection goes.`}
          confirmText="Delete collection"
          cancelText="Keep it"
          onClose={() => setDeleteOpen(false)}
          onConfirm={() => void confirmDelete()}
        />
      )}

      {addOpen && (
        <AddRecipesDialog collection={collection} onClose={() => setAddOpen(false)} />
      )}
    </div>
  );
}
