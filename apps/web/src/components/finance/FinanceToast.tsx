import { Icon } from '../Icon';
import type { ToastState } from './hooks/useFinanceWorkspace';

export function FinanceToast({ toast, onUndo, onDismiss }: { toast: ToastState | null; onUndo: () => void; onDismiss: () => void }) {
  if (!toast) return null;
  return (
    <div className="toast-stack fin-toast-stack" role="status" aria-live="polite">
      <div className="toast fin-toast">
        <span className="fin-toast-icon" aria-hidden="true">
          <Icon name="check" size={15} />
        </span>
        <span className="fin-toast-message">{toast.message}</span>
        {toast.canUndo ? (
          <button type="button" className="toast-action fin-toast-action" onClick={onUndo}>
            Desfazer
          </button>
        ) : null}
        <button type="button" className="fin-toast-close" onClick={onDismiss} aria-label="Fechar aviso">
          <Icon name="close" size={14} />
        </button>
      </div>
    </div>
  );
}
