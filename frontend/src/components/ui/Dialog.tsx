import * as React from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../hearth/Icon';

export type DialogProps = {
  open: boolean;
  title?: string;
  description?: string;
  children?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm?: () => void;
  onClose: () => void;
};

export function Dialog({
  open,
  title,
  description,
  children,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  onConfirm,
  onClose,
}: DialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="h-modal-back" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title ?? 'Dialog'} className="h-modal">
        <button type="button" className="h-modal-close" onClick={onClose} aria-label="Close">
          <Icon name="x" />
        </button>
        {(title || description) && (
          <div style={{ paddingRight: 36 }}>
            {title && (
              <h2 style={{ marginTop: 0 }}>{title}</h2>
            )}
            {description && <p style={{ marginTop: 6 }}>{description}</p>}
          </div>
        )}
        {children && <div style={{ marginTop: 14 }}>{children}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 22, flexWrap: 'wrap' }}>
          <button type="button" className="h-btn h-btn-ghost" onClick={onClose}>
            {cancelText}
          </button>
          {onConfirm && (
            <button type="button" className="h-btn h-btn-primary" onClick={onConfirm}>
              {confirmText}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
