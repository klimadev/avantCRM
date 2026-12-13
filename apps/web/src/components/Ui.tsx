import { useCallback, useEffect, useId, useRef, useState } from 'react';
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

interface DrawerProps {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  testId?: string;
  dismissDisabled?: boolean;
}

export function Drawer({ title, eyebrow, onClose, children, testId, dismissDisabled = false }: DrawerProps) {
/* Drawer legado REDESENHADO no contrato de Sheets (tokens --sheet-* em
   styles.css): mesma anatomia do Sheet (header 18px/700, X 44px, scrim
   único, shadow raised, entrada --sheet-enter). Não usar em telas novas —
   preferir Sheet (gaveta). Mantido só para telas existentes. */
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const dismissDisabledRef = useRef(dismissDisabled);

  useEffect(() => {
    dismissDisabledRef.current = dismissDisabled;
  }, [dismissDisabled]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!dismissDisabledRef.current) onClose();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
        return;
      }
      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, [onClose]);

  return (
    <div className="overlay" onMouseDown={(event) => { if (!dismissDisabled && event.target === event.currentTarget) onClose(); }}>
      <aside className="drawer" ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} {...(testId ? { 'data-testid': testId } : {})}>
        <header className="drawer-header">
          <div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2 id={titleId}>{title}</h2></div>
          <button className="icon-button" type="button" onClick={onClose} disabled={dismissDisabled} aria-label="Fechar"><Icon name="close" size={20} /></button>
        </header>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export function Modal({ title, onClose, children, dismissDisabled = false }: { title: string; onClose: () => void; children: ReactNode; dismissDisabled?: boolean }) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>('input, select, button')?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); if (!dismissDisabled) onClose(); }
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [href]'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); previousFocus?.focus(); };
  }, [onClose, dismissDisabled]);

  return (
    <div className="overlay modal-overlay" onMouseDown={(event) => { if (!dismissDisabled && event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={panelRef}>
        <header className="drawer-header"><div><h2 id={titleId}>{title}</h2></div><button type="button" className="icon-button" onClick={onClose} disabled={dismissDisabled} aria-label="Fechar"><Icon name="close" size={20} /></button></header>
        <div className="modal-body">{children}</div>
      </div>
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

