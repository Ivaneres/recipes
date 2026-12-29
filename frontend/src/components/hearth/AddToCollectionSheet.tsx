import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCollections } from '../../context/CollectionsContext';
import { useToast } from '../ui/Toast';
import type { Recipe } from '../../types/recipe';
import { Icon } from './Icon';
import { CollectionFormModal } from './CollectionFormModal';

export function AddToCollectionSheet() {
  const { addSheetRecipe } = useCollections();
  if (!addSheetRecipe) return null;
  return <AddToCollectionSheetInner key={addSheetRecipe.id} recipe={addSheetRecipe} />;
}

function AddToCollectionSheetInner({ recipe }: { recipe: Recipe }) {
  const {
    collections,
    loading,
    addRecipe,
    removeRecipe,
    createCollection,
    closeAddSheet,
  } = useCollections();
  const { push } = useToast();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  useEffect(() => {
    if (createOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAddSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeAddSheet, createOpen]);

  if (createOpen) {
    return (
      <CollectionFormModal
        eyebrow="New collection"
        title="Name your collection."
        description="Keep recipes together for an occasion, a mood or a skill you’re practising."
        submitLabel="Create collection & add recipe"
        busyLabel="Creating…"
        onClose={() => setCreateOpen(false)}
        onSubmit={async ({ name, note }) => {
          const created = await createCollection({ name, note });
          await addRecipe(created.id, recipe);
          closeAddSheet();
          push({
            kind: 'success',
            title: 'Collection created',
            message: `Added “${recipe.title}” to “${created.name}”.`,
          });
          navigate(`/collections/${created.id}`);
        }}
      />
    );
  }

  const toggle = async (collectionId: number, name: string, inCollection: boolean) => {
    if (busyId != null) return;
    setBusyId(collectionId);
    try {
      if (inCollection) await removeRecipe(collectionId, recipe.id);
      else await addRecipe(collectionId, recipe);
      push({
        kind: 'success',
        message: inCollection ? `Removed from “${name}”` : `Added to “${name}”`,
      });
    } catch (err) {
      push({
        kind: 'error',
        title: 'Could not update collection',
        message: err instanceof Error ? err.message : 'Please try again in a moment.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="h-modal-back h-col-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAddSheet();
      }}
    >
      <div
        className="h-modal h-col-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-to-collection-title"
      >
        <button
          type="button"
          className="h-modal-close"
          onClick={closeAddSheet}
          aria-label="Close"
        >
          <Icon name="x" />
        </button>
        <div className="h-col-modal-head">
          <span className="h-eyebrow">Add to collection</span>
          <h2 id="add-to-collection-title">{recipe.title}</h2>
          <p>Tap a collection to add this recipe. Changes save as you go.</p>
        </div>
        <div className="h-col-modal-body">
          {loading ? (
            <p className="h-muted" style={{ fontSize: 13.5 }}>Loading collections…</p>
          ) : collections.length === 0 ? (
            <p className="h-muted" style={{ fontSize: 13.5 }}>
              No collections yet — create your first one below.
            </p>
          ) : (
            <div className="h-col-sheet-list">
              {collections.map((collection) => {
                const inCollection = collection.recipes.some((r) => r.id === recipe.id);
                return (
                  <button
                    key={collection.id}
                    type="button"
                    className={`h-col-row ${inCollection ? 'on' : ''}`}
                    onClick={() => void toggle(collection.id, collection.name, inCollection)}
                    aria-pressed={inCollection}
                    disabled={busyId != null}
                  >
                    <span className="h-col-check">
                      {inCollection && <Icon name="check" />}
                    </span>
                    <span className="h-col-row-copy">
                      <b>{collection.name}</b>
                      <small>
                        {collection.recipes.length} recipe
                        {collection.recipes.length === 1 ? '' : 's'}
                        {inCollection ? ' · in this collection' : ''}
                      </small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="h-col-modal-foot" style={{ paddingTop: 16 }}>
          <button
            type="button"
            className="h-btn h-btn-primary"
            onClick={() => setCreateOpen(true)}
          >
            <Icon name="plus" />
            New collection with this recipe
          </button>
          <button type="button" className="h-col-link-btn" onClick={closeAddSheet}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
