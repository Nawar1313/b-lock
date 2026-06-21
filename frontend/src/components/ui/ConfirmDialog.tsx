import { Modal } from './Modal';

interface Props {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Renders the confirm button in red — use for destructive actions. */
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Lightweight confirmation dialog used everywhere we delete or otherwise
 * make an irreversible change. Built on top of Modal so styling stays
 * consistent.
 */
export function ConfirmDialog({
  open, title, message,
  confirmLabel = 'تأكيد', cancelLabel = 'إلغاء',
  destructive, busy, onConfirm, onCancel,
}: Props) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={destructive ? 'btn-danger' : 'btn-primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? '...' : confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-[13px] text-[var(--text2)] leading-relaxed">{message}</p>
    </Modal>
  );
}
