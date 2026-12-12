import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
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
/* Drawer legado: não usar em telas novas — preferir Sheet (gaveta). Mantido só para telas existentes fora do escopo. */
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
          <button className="icon-button" type="button" onClick={onClose} disabled={dismissDisabled} aria-label="Fechar painel"><Icon name="close" /></button>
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
        <header className="drawer-header"><h2 id={titleId}>{title}</h2><button type="button" className="icon-button" onClick={onClose} disabled={dismissDisabled} aria-label="Fechar janela"><Icon name="close" /></button></header>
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

interface OnboardingChecklistItem {
  key: string;
  label: string;
  done: boolean;
  actionLabel?: string;
  to?: string;
  onClick?: () => void;
}

interface OnboardingChecklistProps {
  items: OnboardingChecklistItem[];
  user?: { id: string } | null;
  title?: string;
  subtitle?: string;
  dismissLabel?: string;
  loading?: boolean;
}

export function OnboardingChecklist({ items, user, title = 'Primeiros passos', subtitle = 'Tarefas para colocar a operação em dia', dismissLabel = 'Não mostrar novamente', loading = false }: OnboardingChecklistProps) {
  const navigate = useNavigate();
  const listId = useId();
  const [collapsed, setCollapsed] = useState(false);
  const storageKey = useMemo(() => (user?.id ? `avantcrm:onboarding:${user.id}` : null), [user?.id]);
  const [dismissed, setDismissed] = useState(() => {
    if (!storageKey) return false;
    try {
      return (JSON.parse(localStorage.getItem(storageKey) ?? 'null') as { dismissed?: boolean } | null)?.dismissed ?? false;
    } catch { return false; }
  });

  const dismiss = () => {
    setDismissed(true);
    if (!storageKey) return;
    try { localStorage.setItem(storageKey, JSON.stringify({ dismissed: true })); } catch { /* sem storage disponível */ }
  };

  if (dismissed) return null;

  return (
    <section className="onboarding-checklist" data-testid="onboarding-checklist" aria-label="Checklist de primeiros passos">
      <header className="onboarding-checklist-header">
        <div>
          <h3>{title}</h3>
          <p aria-live="polite">{loading ? 'Verificando seu progresso…' : subtitle}</p>
        </div>
        <div className="onboarding-checklist-controls">
          <button className="button button-secondary button-compact" data-testid="onboarding-dismiss" type="button" onClick={dismiss}>{dismissLabel}</button>
          <button
            className="icon-button onboarding-toggle"
            data-testid="onboarding-toggle"
            type="button"
            aria-label={collapsed ? 'Expandir primeiros passos' : 'Recolher primeiros passos'}
            aria-expanded={!collapsed}
            aria-controls={listId}
            title={collapsed ? 'Expandir' : 'Recolher'}
            onClick={() => setCollapsed((value) => !value)}
          ><Icon name="chevron-down" size={15} /></button>
        </div>
      </header>
      <ul className="onboarding-checklist-list" id={listId} hidden={collapsed}>
        {items.map((item) => (
          <li key={item.key} className={`onboarding-checklist-item${item.done ? ' is-done' : ''}`} data-testid={`onboarding-item:${item.key}`}>
            <button
              type="button"
              className="onboarding-checklist-action"
              data-testid={`onboarding-action:${item.key}`}
              aria-label={`${item.label}. ${item.done ? 'Concluído' : 'Pendente'}. ${item.actionLabel ?? 'Abrir'}`}
              onClick={() => {
                item.onClick?.();
                if (item.to) void navigate(item.to);
              }}
            >
              <span className="onboarding-checklist-check" data-testid={`onboarding-checkbox:${item.key}`} aria-hidden="true">{item.done && <Icon name="check" size={13} />}</span>
              <span className="onboarding-checklist-label">{item.label}</span>
              <span className="onboarding-checklist-hint" aria-hidden="true">{item.actionLabel ?? 'Abrir'}<Icon name="arrow-right" size={12} /></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
