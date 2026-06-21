import { useToastStore } from '@/store/toast';

const ICON: Record<string, string> = { success: '✓', error: '!', info: 'i' };

/**
 * Mounted once at the app root (App.tsx). Renders the live toast stack
 * positioned at the bottom-end (right edge in RTL).
 */
export function ToastViewport() {
  const toasts = useToastStore((s) => s.toasts);
  const remove = useToastStore((s) => s.remove);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast is-${t.kind}`} onClick={() => remove(t.id)} role="status">
          <span className="toast-icon">{ICON[t.kind]}</span>
          <span className="flex-1">{t.message}</span>
        </div>
      ))}
    </div>
  );
}
