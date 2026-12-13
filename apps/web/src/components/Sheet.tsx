import { useEffect, useRef, useState, useId } from 'react';
import { Icon } from './Icon';

export type SheetWidth = 'sm' | 'md' | 'lg' | 'full';

type SnapPoint = 'collapsed' | 'half' | 'full';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
  width?: SheetWidth;
  triggerId?: string | undefined;
  initialFocusRef?: React.RefObject<HTMLElement | null> | undefined;
}

const WIDTH_STYLES: Record<SheetWidth, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  full: 'max-w-4xl',
};

const SNAP_HEIGHT: Record<SnapPoint, number> = {
  collapsed: 40,
  half: 70,
  full: 100,
};

const SNAP_ORDER: SnapPoint[] = ['collapsed', 'half', 'full'];
const SNAP_THRESHOLD_PX = 60;

export function Sheet({ open, onClose, title, children, footer, testId, width = 'md', triggerId, initialFocusRef }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [snap, setSnap] = useState<SnapPoint>('half');
  const snapRef = useRef<SnapPoint>('half');
  const [dragStart, setDragStart] = useState<{ y: number; snap: SnapPoint } | null>(null);
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [snapOffset, setSnapOffset] = useState(0);
  const snapAnimRef = useRef(0);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  );
  const reducedMotionRef = useRef(reducedMotion);
  const sheetTitleId = useId();

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!media) return;
    const update = () => {
      setReducedMotion(media.matches);
      reducedMotionRef.current = media.matches;
    };
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 900);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    let frame: number | undefined;
    let timer: number | undefined;

    if (open) {
      wasOpen.current = true;
      previousActiveElement.current = document.activeElement as HTMLElement;
      setMounted(true);
      snapRef.current = 'half';
      setSnap('half');
      setSnapOffset(0);
      setDragOffset(null);
      setDragging(false);
      document.body.style.overflow = 'hidden';
      frame = requestAnimationFrame(() => {
        setVisible(true);
        (initialFocusRef?.current ?? panelRef.current)?.focus();
      });
    } else if (wasOpen.current) {
      wasOpen.current = false;
      setVisible(false);
      setDragStart(null);
      setDragOffset(null);
      setDragging(false);
      timer = window.setTimeout(() => {
        setMounted(false);
        document.body.style.overflow = '';
        const trigger = triggerId ? document.getElementById(triggerId) : null;
        (trigger ?? previousActiveElement.current)?.focus();
      }, reducedMotionRef.current ? 0 : 200);
    }

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [open, triggerId, initialFocusRef]);

  useEffect(() => () => {
    document.body.style.overflow = '';
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(
        'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        (last ?? panel).focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        (first ?? panel).focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  // Troca de snap mantendo `height` (contrato do Sheet.test): compensa a altura
  // nova com um deslocamento em vh e anima só `transform` de volta a 0.
  const goToSnap = (next: SnapPoint) => {
    const prev = snapRef.current;
    snapRef.current = next;
    setSnap(next);
    setDragStart(null);
    setDragOffset(null);
    setDragging(false);
    const diff = SNAP_HEIGHT[next] - SNAP_HEIGHT[prev];
    if (diff !== 0) {
      setSnapOffset(diff);
      const token = ++snapAnimRef.current;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (snapAnimRef.current === token) setSnapOffset(0);
      }));
    }
  };

  const getY = (event: React.TouchEvent | React.MouseEvent): number | undefined =>
    'touches' in event
      ? (event.touches[0] ?? event.changedTouches?.[0])?.clientY
      : event.clientY;

  const handleDragStart = (event: React.TouchEvent | React.MouseEvent) => {
    if (!isMobile) return;
    const y = getY(event);
    if (y !== undefined) {
      setDragStart({ y, snap });
      setDragOffset(0);
      setDragging(true);
    }
  };

  const handleDragMove = (event: React.TouchEvent | React.MouseEvent) => {
    if (!isMobile || !dragStart) return;
    const y = getY(event);
    if (y === undefined) return;
    const delta = y - dragStart.y;
    const index = SNAP_ORDER.indexOf(dragStart.snap);
    if (delta < -SNAP_THRESHOLD_PX && index < SNAP_ORDER.length - 1) {
      const next = SNAP_ORDER[index + 1];
      if (next) goToSnap(next);
      return;
    }
    if (delta > SNAP_THRESHOLD_PX && index > 0) {
      const next = SNAP_ORDER[index - 1];
      if (next) goToSnap(next);
      return;
    }
    // Abaixo do limiar: o painel segue o dedo via transform contínuo.
    const range = (100 - SNAP_HEIGHT[dragStart.snap]) * (window.innerHeight / 100);
    setDragOffset(Math.max(-range, Math.min(range, delta)));
  };

  const handleDragEnd = (event: React.TouchEvent | React.MouseEvent) => {
    if (!dragStart) return;
    const y = getY(event);
    const start = dragStart;
    setDragStart(null);
    setDragging(false);
    if (y === undefined || !window.innerHeight) {
      setDragOffset(null);
      return;
    }
    // Snap para o ponto mais próximo da altura efetiva ao soltar.
    const effective = SNAP_HEIGHT[start.snap] - ((y - start.y) * 100) / window.innerHeight;
    const target = SNAP_ORDER.reduce((best, point) =>
      Math.abs(SNAP_HEIGHT[point] - effective) < Math.abs(SNAP_HEIGHT[best] - effective) ? point : best,
    SNAP_ORDER[0]!);
    if (target !== start.snap) goToSnap(target);
    else setDragOffset(null);
  };

  if (!mounted) return null;

  const transform = !visible
    ? isMobile
      ? 'translateY(100%)'
      : 'translateX(100%)'
    : dragging && dragOffset !== null
      ? `translateY(${dragOffset}px)`
      : snapOffset !== 0
        ? `translateY(${snapOffset}vh)`
        : 'translate(0, 0)';

  return (
    <>
      <div
        className="fixed inset-0"
        aria-hidden="true"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        style={{
          zIndex: 'var(--z-overlay)',
          background: 'rgba(17, 19, 21, 0.32)',
          opacity: visible ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity 200ms var(--ease-out-expo)',
        }}
      />
      {/* Intenção do painel: superfície clara única do app (--bg-surface + --ink-*).
          NUNCA usar `dark:` do Tailwind aqui: o app não tem tema escuro (tokens claros
          em todo o CSS), mas o Tailwind v4 resolve dark: por prefers-color-scheme do SO —
          painel escurecia no SO do usuário enquanto labels (tokens --ink-*) continuavam
          escuros → texto invisível (defeito produção 12/12). */}
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`sheet-title-${sheetTitleId}`}
        className={`fixed flex flex-col w-full ${WIDTH_STYLES[width]} ${
          isMobile ? 'bottom-0 left-0 right-0 rounded-t-2xl' : 'right-0 top-0'
        } border-l sheet-panel`}
        data-snap={snap}
        data-testid={testId}
        style={{
          zIndex: 'var(--z-sheet)',
          background: 'var(--bg-surface)',
          color: 'var(--ink-950)',
          borderColor: 'var(--border)',
          /* Desktop (12/12): altura do conteúdo até o teto da viewport — Sheets curtos
             (Nova conexão: 2 campos) encolhem o painel e o rodapé fica junto ao form,
             nunca ~55% de branco morto segurando o rodapé. Conteúdo longo rola dentro. */
          maxHeight: isMobile ? undefined : '100dvh',
          height: isMobile ? `${SNAP_HEIGHT[snap]}vh` : 'auto',
          transform,
          transition: reducedMotion || dragging ? 'none' : 'transform 200ms var(--ease-out-expo)',
        }}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 id={`sheet-title-${sheetTitleId}`} className="text-[18px] font-bold leading-[1.3] tracking-[-0.01em]" style={{ color: 'var(--ink-950)' }}>{title}</h2>
          <button
            type="button"
            className="icon-button min-h-10 min-w-10 p-1 rounded-lg"
            onClick={onClose}
            aria-label="Fechar"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        {isMobile && (
          <div
            className="grid h-11 shrink-0 place-items-center cursor-grab active:cursor-grabbing touch-none"
            data-testid="sheet-handle"
            aria-hidden="true"
            style={{ touchAction: 'none' }}
            onTouchStart={handleDragStart}
            onTouchMove={handleDragMove}
            onTouchEnd={handleDragEnd}
            onMouseDown={handleDragStart}
            onMouseMove={handleDragMove}
            onMouseUp={handleDragEnd}
            onMouseLeave={handleDragEnd}
          >
            <span className="w-12 h-1.5 rounded-full" style={{ background: 'var(--border-strong)' }} />
          </div>
        )}
        <div className="flex-1 overflow-y-auto p-4" style={{ overscrollBehavior: 'contain' }}>{children}</div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </div>
    </>
  );
}
