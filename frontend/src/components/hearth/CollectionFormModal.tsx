import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Icon } from './Icon';

interface CollectionFormModalProps {
  initialName?: string;
  initialNote?: string;
  eyebrow?: string;
  title: string;
  description: string;
  submitLabel: string;
  busyLabel?: string;
  onClose: () => void;
  onSubmit: (values: { name: string; note: string }) => Promise<void>;
}

export function CollectionFormModal({
  initialName = '',
  initialNote = '',
  eyebrow = 'Collection',
  title,
  description,
  submitLabel,
  busyLabel = 'Saving…',
  onClose,
  onSubmit,
}: CollectionFormModalProps) {
  const [name, setName] = useState(initialName);
  const [note, setNote] = useState(initialNote);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const noteId = useId();
  const titleId = useId();

  useEffect(() => {
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Give your collection a name.');
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ name: trimmed, note: note.trim() });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div
      className="h-modal-back h-col-modal-back"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="h-modal h-col-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          type="button"
          className="h-modal-close"
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
        >
          <Icon name="x" />
        </button>
        <div className="h-col-modal-head">
          <span className="h-eyebrow">{eyebrow}</span>
          <h2 id={titleId}>{title}</h2>
          <p>{description}</p>
        </div>
        <form className="h-col-form" onSubmit={handleSubmit}>
          <div className="h-col-modal-body">
            {error && <div className="h-error-box">{error}</div>}
            <div className="h-field">
              <label htmlFor={nameId}>Collection name</label>
              <input
                ref={inputRef}
                id={nameId}
                className="h-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sunday baking projects"
                maxLength={60}
                autoComplete="off"
                required
              />
            </div>
            <div className="h-field">
              <label htmlFor={noteId}>
                Note <span className="h-col-optional">(optional)</span>
              </label>
              <input
                id={noteId}
                className="h-input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What’s this collection for?"
                maxLength={140}
                autoComplete="off"
              />
            </div>
          </div>
          <div className="h-col-modal-foot">
            <button type="submit" className="h-btn h-btn-primary" disabled={busy}>
              {busy ? busyLabel : submitLabel}
            </button>
            <button type="button" className="h-col-link-btn" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
