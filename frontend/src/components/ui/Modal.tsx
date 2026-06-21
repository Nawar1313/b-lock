import { useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** Footer is rendered as a fixed strip at the bottom of the modal card. */
  footer?: React.ReactNode;
  /** Width: sm=400, md=560 (default), lg=720, xl=920 */
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE = { sm: 400, md: 560, lg: 720, xl: 920 } as const;

/**
 * Single modal primitive used throughout the app. Click-outside, Escape
 * key, and an explicit close button all dismiss. Mounted via a portal so
 * stacking context never interferes with the page layout (sticky panels,
 * card3d backdrops, etc.).
 */
export function Modal({ open, onClose, title, children, footer, size = 'md' }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    // lock body scroll while open
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
    >
      <div className="modal-card" style={{ maxWidth: SIZE[size] }}>
        <div className="modal-header">
          <h3 className="text-[15px] font-bold">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn"
            aria-label="إغلاق"
          >
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
