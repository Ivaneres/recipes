import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCollections } from '../context/CollectionsContext';
import { useToast } from '../components/ui/Toast';
import { Icon } from '../components/hearth/Icon';
import { CollectionCover } from '../components/hearth/CollectionCover';
import { CollectionFormModal } from '../components/hearth/CollectionFormModal';
import { formatDuration, getCardProgress, totalTimeMinutes } from '../utils/recipeDisplay';
import type { Collection } from '../types/collection';

function averageTime(collection: Collection): string | null {
  const times = collection.recipes
    .map((recipe) => totalTimeMinutes(recipe))
    .filter((minutes): minutes is number => minutes != null);
  if (!times.length) return null;
  return formatDuration(Math.round(times.reduce((sum, minutes) => sum + minutes, 0) / times.length));
}

function cookedCount(collection: Collection): number {
  return collection.recipes.filter((recipe) => getCardProgress(recipe)?.complete).length;
}

export default function Collections() {
  const { collections, loading, error, refresh, createCollection } = useCollections();
  const { push } = useToast();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="h-wrap h-page">
      <section className="h-col-head">
        <div>
          <span className="h-eyebrow">Your recipes, kept together</span>
          <h1 className="h-display">Recipe collections</h1>
        </div>
        <button
          type="button"
          className="h-btn h-btn-primary"
          onClick={() => setCreateOpen(true)}
        >
          <Icon name="plus" />
          New collection
        </button>
      </section>

      {loading && collections.length === 0 ? (
        <div className="h-col-grid" aria-label="Loading collections">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-skeleton" style={{ height: 300 }} />
          ))}
        </div>
      ) : error && collections.length === 0 ? (
        <div className="h-empty">
          <strong>Could not load collections</strong>
          <p>{error}</p>
          <button
            type="button"
            className="h-btn h-btn-primary"
            style={{ marginTop: 18 }}
            onClick={() => void refresh()}
          >
            Try again
          </button>
        </div>
      ) : collections.length === 0 ? (
        <div className="h-empty">
          <strong>No collections yet</strong>
          <p>
            Collections are yours: name one for an occasion, a mood or a skill you’re practising,
            then add recipes as you browse.
          </p>
          <button
            type="button"
            className="h-btn h-btn-primary"
            style={{ marginTop: 18 }}
            onClick={() => setCreateOpen(true)}
          >
            New collection
          </button>
        </div>
      ) : (
        <div className="h-col-grid">
          {collections.map((collection) => {
            const count = collection.recipes.length;
            const cooked = cookedCount(collection);
            const avg = averageTime(collection);
            const meta = !count
              ? 'Empty collection'
              : `${avg ? `${avg} avg` : 'No time listed'}${cooked ? ` · ${cooked} cooked` : ''}`;
            return (
              <article key={collection.id} className="h-col-card">
                <Link
                  className="h-col-cover-wrap"
                  to={`/collections/${collection.id}`}
                  aria-label={`Open collection ${collection.name}`}
                >
                  <CollectionCover recipes={collection.recipes} />
                  <span className="h-col-badge">
                    <Icon name="layers" />
                    {count} recipe{count === 1 ? '' : 's'}
                  </span>
                </Link>
                <div className="h-col-card-body">
                  <h3>
                    <Link to={`/collections/${collection.id}`}>{collection.name}</Link>
                  </h3>
                  <p className="h-col-card-note">
                    {collection.note || 'No note yet — add one when you edit this collection.'}
                  </p>
                  <div className="h-col-card-foot">
                    <span className="h-col-card-meta">{meta}</span>
                    <Link
                      className="h-btn h-btn-ghost h-btn-sm"
                      to={`/collections/${collection.id}`}
                    >
                      Open
                      <Icon name="arrowR" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {createOpen && (
        <CollectionFormModal
          eyebrow="New collection"
          title="Name your collection."
          description="Keep recipes together for an occasion, a mood or a skill you’re practising."
          submitLabel="Create collection"
          busyLabel="Creating…"
          onClose={() => setCreateOpen(false)}
          onSubmit={async ({ name, note }) => {
            const created = await createCollection({ name, note });
            setCreateOpen(false);
            push({
              kind: 'success',
              title: 'Collection created',
              message: 'Add a few recipes to get started.',
            });
            navigate(`/collections/${created.id}`);
          }}
        />
      )}
    </div>
  );
}
