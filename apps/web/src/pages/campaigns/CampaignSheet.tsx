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
    <div className="campaign-sheet-root">
      <div className="campaign-sheet-scrim" aria-hidden="true" onClick={requestClose} />
      <section
        ref={panelRef}
        className={`campaign-sheet-panel${size === 'sm' ? ' is-sm' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={ariaLabel ? undefined : titleId}
        aria-label={ariaLabel}
        data-testid={`campaign-sheet-${size}`}
      >
        <div className="campaign-sheet-handle" aria-hidden="true" />
        <header className="campaign-sheet-head">
          <div>
            <h2 id={titleId} className="campaign-sheet-title">{title}</h2>
            {subtitle && <p className="campaign-sheet-sub">{subtitle}</p>}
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
        <div className="campaign-sheet-body">{children}</div>
        {beforeFooter}
        {footer && <footer className="campaign-sheet-foot">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
