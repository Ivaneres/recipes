import { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/Toast';
import { useAuthSheet } from './hearth/AuthSheet';
import { Icon } from './hearth/Icon';
import { Dialog } from './ui/Dialog';

interface Comment {
  id: number;
  content: string;
  created_at: string;
  updated_at: string;
}

interface Note {
  id: number;
  content: string;
  created_at: string;
  updated_at: string;
}

interface Rating {
  id: number;
  rating: number;
  created_at: string;
  updated_at: string;
}

interface AdminFeaturesProps {
  recipeId: number;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// Component for ratings and comments (available to everyone)
export function RecipeInteractions({ recipeId }: { recipeId: number }) {
  const { isGuest } = useAuth();
  const { openAuth } = useAuthSheet();
  const { push } = useToast();
  const [comments, setComments] = useState<Comment[]>([]);
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [averageRating, setAverageRating] = useState<number | null>(null);

  const [newComment, setNewComment] = useState('');
  const [newRating, setNewRating] = useState<number>(5);
  const [editingComment, setEditingComment] = useState<number | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [deleteCommentId, setDeleteCommentId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isGuest) return;
    fetchData();
  }, [recipeId]);

  const fetchData = async () => {
    try {
      const [commentsRes, ratingsRes, avgRatingRes] = await Promise.all([
        api.get(`/comments/recipe/${recipeId}`),
        api.get(`/ratings/recipe/${recipeId}`),
        api.get(`/ratings/recipe/${recipeId}/average`),
      ]);
      setComments(commentsRes.data);
      setRatings(ratingsRes.data);
      setAverageRating(avgRatingRes.data.average);
    } catch (error) {
      console.error('Error fetching interactions:', error);
    }
  };

  const handleAddComment = async () => {
    if (isGuest) {
      openAuth('general');
      return;
    }
    if (!newComment.trim()) return;
    setLoading(true);
    try {
      const response = await api.post('/comments', {
        recipe_id: recipeId,
        content: newComment,
      });
      setComments([...comments, response.data]);
      setNewComment('');
    } catch (error) {
      console.error('Error adding comment:', error);
      push({ kind: 'error', title: 'Comment failed', message: 'Failed to add comment.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateComment = async (id: number) => {
    if (!editCommentText.trim()) return;
    setLoading(true);
    try {
      const response = await api.put(`/comments/${id}`, {
        content: editCommentText,
      });
      setComments(comments.map((c) => (c.id === id ? response.data : c)));
      setEditingComment(null);
      setEditCommentText('');
    } catch (error) {
      console.error('Error updating comment:', error);
      push({ kind: 'error', title: 'Update failed', message: 'Failed to update comment.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteComment = async (id: number) => {
    setLoading(true);
    try {
      await api.delete(`/comments/${id}`);
      setComments(comments.filter((c) => c.id !== id));
      setDeleteCommentId(null);
    } catch (error) {
      console.error('Error deleting comment:', error);
      push({ kind: 'error', title: 'Delete failed', message: 'Failed to delete comment.' });
    } finally {
      setLoading(false);
    }
  };

  const handleAddRating = async () => {
    if (isGuest) {
      openAuth('general');
      return;
    }
    setLoading(true);
    try {
      await api.post('/ratings', {
        recipe_id: recipeId,
        rating: newRating,
      });
      await fetchData();
    } catch (error) {
      console.error('Error adding rating:', error);
      push({ kind: 'error', title: 'Rating failed', message: 'Failed to save rating.' });
    } finally {
      setLoading(false);
    }
  };

  const filledStars = averageRating != null ? Math.round(averageRating) : 0;

  return (
    <div className="h-social-panel">
      <section className="h-panel h-social-card" aria-labelledby="recipe-rating-title">
        <div className="h-social-head">
          <div className="h-social-title">
            <span className="ic">
              <Icon name="star" />
            </span>
            <div>
              <h2 id="recipe-rating-title">Rating</h2>
              <p className="h-social-sub">How did this recipe turn out?</p>
            </div>
          </div>
          {averageRating !== null ? (
            <div
              className="h-rating-summary"
              aria-label={`Average rating ${averageRating.toFixed(1)} out of 5 from ${ratings.length} ratings`}
            >
              <strong>{averageRating.toFixed(1)}</strong>
              <div className="h-rating-summary-stars" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((r) => (
                  <Icon key={r} name="star" size={15} className={r <= filledStars ? 'on' : ''} />
                ))}
              </div>
              <span>
                {ratings.length} {ratings.length === 1 ? 'rating' : 'ratings'}
              </span>
            </div>
          ) : (
            <span className="h-tag">No ratings yet</span>
          )}
        </div>

        {isGuest ? (
          <div className="h-social-guest">
            <div>
              <strong>Sign in to rate</strong>
              <p>Share your score for this recipe.</p>
            </div>
            <button type="button" className="h-btn h-btn-primary h-btn-sm" onClick={() => openAuth('general')}>
              Sign in
            </button>
          </div>
        ) : (
          <div className="h-rating-form">
            <div className="h-star-picker" role="radiogroup" aria-label="Your rating">
              {[1, 2, 3, 4, 5].map((r) => (
                <button
                  key={r}
                  type="button"
                  role="radio"
                  aria-checked={newRating === r}
                  aria-label={`${r} star${r === 1 ? '' : 's'}`}
                  className={`h-star-btn ${r <= newRating ? 'on' : ''}`}
                  onClick={() => setNewRating(r)}
                >
                  <Icon name="star" size={26} />
                </button>
              ))}
            </div>
            <span className="h-rating-choice">{newRating} of 5</span>
            <button
              type="button"
              className="h-btn h-btn-primary h-btn-sm"
              onClick={() => void handleAddRating()}
              disabled={loading}
            >
              {loading ? 'Saving…' : 'Save rating'}
            </button>
          </div>
        )}
      </section>

      <section className="h-panel h-social-card" aria-labelledby="recipe-comments-title">
        <div className="h-social-head">
          <div className="h-social-title">
            <span className="ic ic-forest">
              <Icon name="comment" />
            </span>
            <div>
              <h2 id="recipe-comments-title">Comments</h2>
              <p className="h-social-sub">Notes and tips from people who cooked it.</p>
            </div>
          </div>
          <span className="h-tag">{comments.length}</span>
        </div>

        {isGuest ? (
          <div className="h-social-guest">
            <div>
              <strong>Sign in to comment</strong>
              <p>Join the conversation about this recipe.</p>
            </div>
            <button type="button" className="h-btn h-btn-primary h-btn-sm" onClick={() => openAuth('general')}>
              Sign in
            </button>
          </div>
        ) : (
          <div className="h-composer">
            <textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Share a tip, tweak or note about this recipe…"
              rows={3}
              aria-label="Add a comment"
            />
            <div className="h-composer-foot">
              <button
                type="button"
                className="h-btn h-btn-primary h-btn-sm"
                onClick={() => void handleAddComment()}
                disabled={loading || !newComment.trim()}
              >
                <Icon name="plus" size={15} />
                {loading ? 'Adding…' : 'Add comment'}
              </button>
            </div>
          </div>
        )}

        <div className="h-entry-list">
          {comments.length === 0 ? (
            <div className="h-social-empty">No comments yet.</div>
          ) : (
            comments.map((comment) => (
              <article key={comment.id} className="h-entry-card">
                <div className="h-entry-meta">
                  <span className="h-entry-avatar">
                    <Icon name="user" size={13} />
                  </span>
                  <span>{formatDate(comment.created_at)}</span>
                  {comment.updated_at && comment.updated_at !== comment.created_at && <span>· edited</span>}
                </div>
                {editingComment === comment.id ? (
                  <div className="h-entry-edit">
                    <textarea
                      value={editCommentText}
                      onChange={(e) => setEditCommentText(e.target.value)}
                      rows={3}
                      aria-label="Edit comment"
                    />
                    <div className="h-entry-actions">
                      <button
                        type="button"
                        className="h-btn h-btn-primary h-btn-sm"
                        onClick={() => void handleUpdateComment(comment.id)}
                        disabled={loading || !editCommentText.trim()}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="h-btn h-btn-ghost h-btn-sm"
                        onClick={() => {
                          setEditingComment(null);
                          setEditCommentText('');
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="h-entry-text">{comment.content}</p>
                    <div className="h-mini-actions">
                      <button
                        type="button"
                        className="h-mini-btn"
                        onClick={() => {
                          setEditingComment(comment.id);
                          setEditCommentText(comment.content);
                        }}
                      >
                        <Icon name="edit" size={14} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="h-mini-btn danger"
                        onClick={() => setDeleteCommentId(comment.id)}
                      >
                        <Icon name="trash" size={14} />
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </article>
            ))
          )}
        </div>

        <Dialog
          open={deleteCommentId != null}
          title="Delete this comment?"
          description="It will be removed from this recipe."
          confirmText="Delete"
          cancelText="Cancel"
          onClose={() => setDeleteCommentId(null)}
          onConfirm={() => {
            if (deleteCommentId != null) void handleDeleteComment(deleteCommentId);
          }}
        />
      </section>
    </div>
  );
}

// Component for private notes (only visible to recipe creator)
export default function AdminFeatures({ recipeId }: AdminFeaturesProps) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [newNote, setNewNote] = useState('');
  const [editingNote, setEditingNote] = useState<number | null>(null);
  const [editNoteText, setEditNoteText] = useState('');
  const [deleteNoteId, setDeleteNoteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { push } = useToast();

  useEffect(() => {
    fetchNotes();
  }, [recipeId]);

  const fetchNotes = async () => {
    try {
      setError(null);
      const notesRes = await api.get(`/notes/recipe/${recipeId}`);
      setNotes(notesRes.data);
    } catch (error: unknown) {
      const anyErr = error as { response?: { status?: number } };
      if (anyErr.response?.status === 403) {
        setError('You can only view notes for recipes you created');
        setNotes([]);
      } else {
        console.error('Error fetching notes:', error);
        setError('Failed to load notes');
      }
    }
  };

  if (error && error.includes('only view notes')) {
    return null;
  }

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setLoading(true);
    try {
      const response = await api.post('/notes', {
        recipe_id: recipeId,
        content: newNote,
      });
      setNotes([...notes, response.data]);
      setNewNote('');
    } catch (error) {
      console.error('Error adding note:', error);
      push({ kind: 'error', title: 'Note failed', message: 'Failed to add note.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateNote = async (id: number) => {
    if (!editNoteText.trim()) return;
    setLoading(true);
    try {
      const response = await api.put(`/notes/${id}`, {
        content: editNoteText,
      });
      setNotes(notes.map((n) => (n.id === id ? response.data : n)));
      setEditingNote(null);
      setEditNoteText('');
    } catch (error) {
      console.error('Error updating note:', error);
      push({ kind: 'error', title: 'Update failed', message: 'Failed to update note.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteNote = async (id: number) => {
    setLoading(true);
    try {
      await api.delete(`/notes/${id}`);
      setNotes(notes.filter((n) => n.id !== id));
      setDeleteNoteId(null);
    } catch (error) {
      console.error('Error deleting note:', error);
      push({ kind: 'error', title: 'Delete failed', message: 'Failed to delete note.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="h-panel h-social-card" aria-labelledby="recipe-notes-title">
      <div className="h-social-head">
        <div className="h-social-title">
          <span className="ic ic-forest">
            <Icon name="lock" />
          </span>
          <div>
            <h2 id="recipe-notes-title">Private notes</h2>
            <p className="h-social-sub">Only you can see these.</p>
          </div>
        </div>
        <span className="h-tag">
          <Icon name="lock" size={13} />
          Private
        </span>
      </div>

      {error && (
        <div className="h-error-box" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="h-composer">
        <textarea
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          placeholder="Add a private note…"
          rows={3}
          aria-label="Add a private note"
        />
        <div className="h-composer-foot">
          <button
            type="button"
            className="h-btn h-btn-forest h-btn-sm"
            onClick={() => void handleAddNote()}
            disabled={loading || !newNote.trim()}
          >
            <Icon name="plus" size={15} />
            {loading ? 'Adding…' : 'Add note'}
          </button>
        </div>
      </div>

      <div className="h-entry-list">
        {notes.length === 0 ? (
          <div className="h-social-empty">No notes yet.</div>
        ) : (
          notes.map((note) => (
            <article key={note.id} className="h-entry-card h-entry-note">
              <div className="h-entry-meta">
                <span>{formatDate(note.created_at)}</span>
                {note.updated_at && note.updated_at !== note.created_at && <span>· edited</span>}
              </div>
              {editingNote === note.id ? (
                <div className="h-entry-edit">
                  <textarea
                    value={editNoteText}
                    onChange={(e) => setEditNoteText(e.target.value)}
                    rows={3}
                    aria-label="Edit note"
                  />
                  <div className="h-entry-actions">
                    <button
                      type="button"
                      className="h-btn h-btn-primary h-btn-sm"
                      onClick={() => void handleUpdateNote(note.id)}
                      disabled={loading || !editNoteText.trim()}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      className="h-btn h-btn-ghost h-btn-sm"
                      onClick={() => {
                        setEditingNote(null);
                        setEditNoteText('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="h-entry-text">{note.content}</p>
                  <div className="h-mini-actions">
                    <button
                      type="button"
                      className="h-mini-btn"
                      onClick={() => {
                        setEditingNote(note.id);
                        setEditNoteText(note.content);
                      }}
                    >
                      <Icon name="edit" size={14} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="h-mini-btn danger"
                      onClick={() => setDeleteNoteId(note.id)}
                    >
                      <Icon name="trash" size={14} />
                      Delete
                    </button>
                  </div>
                </>
              )}
            </article>
          ))
        )}
      </div>

      <Dialog
        open={deleteNoteId != null}
        title="Delete this note?"
        description="This private note will be removed permanently."
        confirmText="Delete"
        cancelText="Cancel"
        onClose={() => setDeleteNoteId(null)}
        onConfirm={() => {
          if (deleteNoteId != null) void handleDeleteNote(deleteNoteId);
        }}
      />
    </section>
  );
}
