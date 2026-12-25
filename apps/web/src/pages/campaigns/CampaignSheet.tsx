import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../components/Icon';

interface CampaignSheetProps {
  title: string;
  subtitle?: string;
  size?: 'sm' | 'lg';
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  beforeFooter?: ReactNode;
  /** Trava fechar por Esc/scrim/X enquanto uma mutação está em andamento. */
  dismissDisabled?: boolean;
  ariaLabel?: string;
}

/** Gaveta flush à direita no desktop e bottom-sheet no mobile (protótipo Campanhas). */
export function CampaignSheet({
  title,
  subtitle,
  size = 'lg',
  onClose,
  children,
  footer,
  beforeFooter,
  dismissDisabled = false,
  ariaLabel,
}: CampaignSheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const disabledRef = useRef(dismissDisabled);
  disabledRef.current = dismissDisabled;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !disabledRef.current) {
        event.stopPropagation();
        closeRef.current();
      }
      if (event.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const requestClose = () => {
    if (!dismissDisabled) onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" aria-hidden="true" onClick={requestClose} />
      <section
        ref={panelRef}
        className={`fixed inset-y-0 right-0 z-50 bg-card border-l border-border shadow-2xl transition-transform duration-300 ease-out flex flex-col h-dvh ${
          size === 'sm' ? 'w-full md:max-w-[440px]' : 'w-full md:max-w-[720px]'
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-label={ariaLabel}
        data-testid={`campaign-sheet-${size}`}
      >
        <div className="hidden mx-auto mt-2.5 mb-0.5 w-[44px] h-[5px] rounded-full bg-border-strong shrink-0" aria-hidden="true" />
        <header className="border-b border-muted/20 px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 id={titleId} className="text-lg font-bold tracking-tight">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-ink-500 [overflow-wrap:anywhere]">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Fechar"
            disabled={dismissDisabled}
            onClick={requestClose}
          >
            <Icon name="close" size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto p-5 grid content-start gap-4 overscroll-contain">{children}</div>
        {beforeFooter}
        {footer && <footer className="px-5 py-3 border-t border-muted/20 bg-card flex items-center justify-between gap-3 shrink-0 flex-wrap">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
