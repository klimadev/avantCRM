import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from './Icon';

export function LoadingSkeleton({ variant = 'page' }: { variant?: 'page' | 'board' | 'table' }) {
  return (
    <div className={`skeleton-layout skeleton-${variant}`} role="status" aria-live="polite">
      <span className="sr-only">Carregando dados…</span>
      <div className="skeleton-heading shimmer" />
      {variant === 'page' && <div className="skeleton-metrics">{Array.from({ length: 4 }, (_, index) => <div className="skeleton-metric shimmer" key={index} />)}</div>}
      <div className="skeleton-panels">
        {Array.from({ length: variant === 'board' ? 4 : variant === 'table' ? 6 : 3 }, (_, index) => <div className="skeleton-panel shimmer" key={index} />)}
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  /* Intenção: nomear a falha + oferecer a recuperação (retry). O ícone warning aqui
     tem função: sinaliza erro real (≠ vazio), por isso fica — ao contrário do vazio. */
  return (
    <div className="state-panel error-state" role="alert">
      <span className="state-icon"><Icon name="warning" size={22} /></span>
      <div><h2>Não foi possível carregar estes dados</h2><p>{message}</p></div>
      {onRetry && <button className="button button-secondary" type="button" onClick={onRetry}><Icon name="refresh" size={15} /> Tentar novamente</button>}
    </div>
  );
}

export function EmptyState({ title, description, action, className }: { title: string; description: string; action: ReactNode; className?: string }) {
  /* Intenção: dizer o que falta + a única ação de saída. Sem ícone decorativo fixo:
     um "deal" genérico em todo vazio do app não informava nada (cortado, limpeza 12/12). */
  return (
    <div className={`state-panel empty-state${className ? ` ${className}` : ''}`}>
      <h2>{title}</h2><p>{description}</p>{action}
    </div>
  );
}

export function Tooltip({ children, label }: { children: React.ReactElement; label: string }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState({ top: 0, left: 0 });
  const ref = useRef<HTMLElement>(null);

  const position = useCallback(() => {
    const trigger = ref.current;
    if (!open || !trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportBottom = window.innerHeight + window.pageYOffset;
    const viewportRight = window.innerWidth + window.pageXOffset;
    let top = rect.bottom + window.pageYOffset + 8;
    let left = rect.left + window.pageXOffset + rect.width / 2 - 90;
    if (top + 32 > viewportBottom) top = rect.top + window.pageYOffset - 40;
    left = Math.max(8, Math.min(left, viewportRight - 180));
    setPlace({ top, left });
  }, [open]);

  useEffect(() => position(), [open, position]);

  return (
    <span ref={ref} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} style={{ display: 'inline-flex', position: 'relative' }}>
      {children}
      {open && <div role="tooltip" className="tooltip" style={{ position: 'absolute', top: place.top, left: place.left }}>{label}</div>}
    </span>
  );
}

