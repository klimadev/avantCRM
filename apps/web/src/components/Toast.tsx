import { useEffect } from 'react';

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'success' | 'error';
}

/** Aviso flutuante reutilizável (usa .toast-stack/.toast de styles.css). */
export function Toast({ notice, onDismiss }: { notice: ToastNotice | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(onDismiss, notice.tone === 'error' ? 6500 : 4000);
    return () => window.clearTimeout(timer);
  }, [notice, onDismiss]);

  if (!notice) return null;
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      <div className={`toast${notice.tone === 'error' ? ' toast-error' : ''}`}>
        <span>{notice.message}</span>
        <button type="button" className="toast-action" onClick={onDismiss} aria-label="Fechar aviso">Fechar</button>
      </div>
    </div>
  );
}
