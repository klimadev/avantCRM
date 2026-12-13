import { useEffect, useRef, useState, useId } from 'react';
import { Icon } from './Icon';

export type SheetWidth = 'sm' | 'md' | 'lg' | 'full';

type SnapPoint = 'collapsed' | 'half' | 'full';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Subtítulo/eyebrow sob o título (contrato único de header do Sheet). */
  subtitle?: string | undefined;
  children: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
  width?: SheetWidth;
  triggerId?: string | undefined;
  initialFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  /** Trava Esc/overlay/X enquanto uma mutação está em andamento (submit). */
  dismissDisabled?: boolean | undefined;
}

/* Contrato visual do Sheet (tokens --sheet-* em styles.css; spec em
   design-spec.md "Sistema de Sheets/Gavetas"): larguras por porte via classe
   CSS (nunca Tailwind max-w-*), mobile <768px em bottom-sheet com radius do
   token e ALÇA primeiro no topo (header abaixo dela), desktop gaveta
   FLUTUANTE à direita com margem token, centralizada verticalmente, radius
   completo — largura sempre ≤ viewport − 2*margem. */
const WIDTH_CLASSES: Record<SheetWidth, string> = {
  sm: 'sheet-width-sm',
  md: 'sheet-width-md',
  lg: 'sheet-width-lg',
  full: 'sheet-width-full',
};

const SNAP_HEIGHT: Record<SnapPoint, number> = {
  collapsed: 40,
  half: 70,
  full: 100,
};

const SNAP_ORDER: SnapPoint[] = ['collapsed', 'half', 'full'];
const SNAP_THRESHOLD_PX = 60;

export function Sheet({ open, onClose, title, subtitle, children, footer, testId, width = 'md', triggerId, initialFocusRef, dismissDisabled = false }: SheetProps) {
  const dismissDisabledRef = useRef(dismissDisabled);
  useEffect(() => {
    dismissDisabledRef.current = dismissDisabled;
  }, [dismissDisabled]);
  const requestClose = () => {
    if (!dismissDisabledRef.current) onClose();
  };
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
    /* Contrato mobile único do app: <768px (mesmo breakpoint do restante da
       UI). Antes era 900px só aqui — Sheet virava bottom-sheet entre 768-900px
       enquanto o resto já era layout desktop, quebrando a paridade. */
    const update = () => setIsMobile(window.innerWidth < 768);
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
        /* Saída usa --sheet-exit (150ms); 200ms era o --sheet-enter — corrigido
           junto da gaveta flutuante (entrada desliza da direita + fade). */
      }, reducedMotionRef.current ? 0 : 150);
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
        if (!dismissDisabledRef.current) onClose();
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

  /* Desktop flutuante (2026-12-13): o painel é top:50% + right:margem — a
     centralização vertical mora no translateY(-50%) final, composto em TODOS
     os estados desktop (entrar/sair deslizam da direita sem perder o centro).
     Mobile não compõe: bottom-sheet sai/cai em translateY puro. */
  const centeredY = isMobile ? '' : ' translateY(-50%)';
  const transform = !visible
    ? isMobile
      ? 'translateY(100%)'
      : `translateX(calc(100% + var(--sheet-margin)))${centeredY}`
    : dragging && dragOffset !== null
      ? `translateY(${dragOffset}px)`
      : snapOffset !== 0
        ? `translateY(${snapOffset}vh)`
        : `translate(0, 0)${centeredY}`;
  const transitionDuration = visible ? 'var(--sheet-enter)' : 'var(--sheet-exit)';

  return (
    <>
      <div
        className="sheet-scrim"
        aria-hidden="true"
        onClick={(event) => {
          if (event.target === event.currentTarget && !dismissDisabledRef.current) onClose();
        }}
        style={{
          opacity: visible ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity var(--sheet-enter) var(--ease-out-expo)',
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
        className={`sheet-panel ${WIDTH_CLASSES[width]} ${isMobile ? 'sheet-panel-mobile' : 'sheet-panel-desktop'}`}
        data-snap={snap}
        data-testid={testId}
        style={{
          /* Desktop flutuante (2026-12-13): altura do conteúdo com teto
             calc(100dvh − 2*margem) — Sheets curtos (Nova conexão: 2 campos)
             encolhem e centralizam verticalmente; longo rola dentro. Porte
             full usa a margem menor via CSS (--sheet-margin-full). */
          maxHeight: isMobile ? undefined : width === 'full' ? 'calc(100dvh - 2 * var(--sheet-margin-full))' : 'calc(100dvh - 2 * var(--sheet-margin))',
          height: isMobile ? `${SNAP_HEIGHT[snap]}vh` : 'auto',
          transform,
          transition: reducedMotion || dragging ? 'none' : `transform ${transitionDuration} var(--ease-out-expo), opacity ${transitionDuration} var(--ease-out-expo)`,
          opacity: visible ? 1 : 0,
        }}
      >
        {/* Mobile bottom-sheet: ALÇA primeiro no topo absoluto, header ABAIXO
            dela (nunca header acima da alça). Exceção documentada: porte full
            mobile é full-screen SEM alça — header fica no topo. A alça é
            decorativa p/ foco (aria-hidden, sem tabIndex); o drag/snap fica
            nela e o X ≥44px vive no header abaixo. */}
        {isMobile && width !== 'full' && (
          <div
            className="sheet-handle"
            data-testid="sheet-handle"
            aria-hidden="true"
            onTouchStart={handleDragStart}
            onTouchMove={handleDragMove}
            onTouchEnd={handleDragEnd}
            onMouseDown={handleDragStart}
            onMouseMove={handleDragMove}
            onMouseUp={handleDragEnd}
            onMouseLeave={handleDragEnd}
          >
            <span className="sheet-handle-bar" />
          </div>
        )}
        <div className="sheet-header">
          <div className="sheet-header-copy">
            <h2 id={`sheet-title-${sheetTitleId}`} className="sheet-title">{title}</h2>
            {subtitle && <p className="sheet-subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="icon-button sheet-close"
            onClick={requestClose}
            disabled={dismissDisabled}
            aria-label="Fechar"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </div>
    </>
  );
}
