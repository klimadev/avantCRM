import { useEffect, useLayoutEffect, useRef, useState, useId } from 'react';
import { createPortal } from 'react-dom';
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
  /** Snap inicial mobile (default 'half'); tarefas focadas (parear QR) abrem em 'full'. */
  initialSnap?: SnapPoint | undefined;
}

/* Contrato visual do Sheet (tokens --sheet-* em styles.css; spec em
   design-spec.md "Sistema de Sheets/Gavetas"): larguras por porte via classe
   CSS (nunca Tailwind max-w-*). Desktop A/B: gaveta ancorada à direita FLUSH
   (top/bottom/right 0, altura 100dvh, radius só à esquerda — conectada à
   viewport, nunca ilha flutuante); C (full): flush total 100dvw×100dvh,
   radius 0. Mobile <768px: bottom-sheet 100dvw colado embaixo, altura por
   snap (collapsed/half/full em dvh), ALÇA primeiro no topo (header abaixo). */
const WIDTH_CLASSES: Record<SheetWidth, string> = {
  sm: 'sheet-width-sm w-full md:max-w-[400px]',
  md: 'sheet-width-md w-full md:max-w-[480px]',
  lg: 'sheet-width-lg w-full md:max-w-[600px]',
  full: 'sheet-width-full w-dvw h-dvh max-w-none rounded-none',
};

const SNAP_HEIGHT: Record<SnapPoint, number> = {
  collapsed: 40,
  half: 70,
  full: 100,
};

const SNAP_ORDER: SnapPoint[] = ['collapsed', 'half', 'full'];
const SNAP_THRESHOLD_PX = 60;

export function Sheet({ open, onClose, title, subtitle, children, footer, testId, width = 'md', triggerId, initialFocusRef, dismissDisabled = false, initialSnap = 'half' }: SheetProps) {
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
  const [snap, setSnap] = useState<SnapPoint>(initialSnap);
  const snapRef = useRef<SnapPoint>(initialSnap);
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
      snapRef.current = initialSnap;
      setSnap(initialSnap);
      setSnapOffset(0);
      setDragOffset(null);
      setDragging(false);
      document.body.style.overflow = 'hidden';
      frame = requestAnimationFrame(() => {
        setVisible(true);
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
  }, [open, triggerId, initialFocusRef, initialSnap]);

  const triggerIdRef = useRef(triggerId);
  triggerIdRef.current = triggerId;
  useEffect(() => () => {
    document.body.style.overflow = '';
    /* Desmontagem direta (pai tira o Sheet da árvore ao fechar, sem passar
       por open=false): o timer de retorno ao gatilho nunca roda. Neste ponto
       panelRef já foi desanexado e o foco já caiu p/ <body> — por isso a
       condição é `wasOpen` (aberto até o fim), não contains(activeElement). */
    if (wasOpen.current) {
      wasOpen.current = false;
      const trigger = triggerIdRef.current ? document.getElementById(triggerIdRef.current) : null;
      (trigger ?? previousActiveElement.current)?.focus();
    }
  }, []);

  /* Foco inicial síncrono na montagem (layout effect, logo após o commit):
     o rAF anterior falhava e o foco ficava no gatilho atrás do scrim, com o
     1º Tab escapando para a página. */
  useLayoutEffect(() => {
    if (!open || !mounted) return;
    const panel = panelRef.current;
    const target = initialFocusRef?.current ?? panel;
    if (target && panel && !panel.contains(document.activeElement)) target.focus();
  }, [open, mounted, initialFocusRef]);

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
      /* Foco fora do painel (ex.: ainda no gatilho atrás do scrim): recaptura
         em vez de deixar o Tab vazar para a página atrás. */
      if (!panel.contains(document.activeElement)) {
        event.preventDefault();
        ((event.shiftKey ? last : first) ?? panel).focus();
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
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

  /* Desktop (2026-12-13): gaveta flush à direita altura-cheia —
     entrada translateX(28px) + fade (200ms), saída 150ms; só transform/
     opacity. Mobile: bottom-sheet sai/cai em translateY puro. */
  const transform = !visible
    ? isMobile
      ? 'translateY(100%)'
      : 'translateX(28px)'
    : dragging && dragOffset !== null
      ? `translateY(${dragOffset}px)`
      : snapOffset !== 0
        ? `translateY(${snapOffset}dvh)`
        : isMobile
          ? 'translateY(0px)'
          : 'translateX(0px)';
  const transitionDuration = visible ? '200ms' : '150ms';

  /* Portal p/ document.body: montado dentro de .team-tabpanel (contain:
     layout paint) o `fixed` ancorava na aba — deslocado/clipado, footer fora
     da tela. O portal liberta scrim+painel dessa contenção. */
  return createPortal(
    <>
      <div
        className="fixed inset-0 z-40 bg-foreground/40 backdrop-blur-[2px]"
        aria-hidden="true"
        onClick={(event) => {
          if (event.target === event.currentTarget && !dismissDisabledRef.current) onClose();
        }}
        style={{
          opacity: visible ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity 200ms cubic-bezier(0.19, 1, 0.22, 1)',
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
        className={`${WIDTH_CLASSES[width]} ${isMobile ? 'sheet-panel-mobile fixed inset-x-0 bottom-0 rounded-t-2xl z-50 bg-background flex flex-col' : 'sheet-panel-desktop fixed inset-y-0 right-0 h-dvh rounded-l-2xl bg-background flex flex-col shadow-lg'}`}
        data-snap={snap}
        data-testid={testId}
        style={{
          /* Desktop: sem height/maxHeight inline — .sheet-panel-desktop
             fixa top/bottom/right 0 (flush, altura 100dvh, nunca a do
             conteúdo). Mobile: altura do snap em dvh (full = 100dvh sempre). */
          height: isMobile ? (width === 'full' ? '100dvh' : `${SNAP_HEIGHT[snap]}dvh`) : undefined,
          transform,
          transition: reducedMotion || dragging ? 'none' : `transform ${transitionDuration} cubic-bezier(0.19, 1, 0.22, 1), opacity ${transitionDuration} cubic-bezier(0.19, 1, 0.22, 1)`,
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
          className="absolute top-0 inset-x-0 z-10 flex items-center justify-center h-6 cursor-grab touch-none"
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
            <span className="h-1.5 w-12 rounded-full bg-border-strong" />
          </div>
        )}
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3 border-b border-border">
          <div className="min-w-0">
            <h2 id={`sheet-title-${sheetTitleId}`} className="text-lg font-bold text-foreground leading-6">{title}</h2>
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="shrink-0 size-10 rounded-md inline-flex items-center justify-center text-muted-foreground hover:bg-hover hover:text-foreground transition-colors disabled:opacity-50"
            onClick={requestClose}
            disabled={dismissDisabled}
            aria-label="Fechar"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="shrink-0 border-t border-border px-5 py-4 bg-background" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>{footer}</div> : null}
      </div>
    </>,
    document.body,
  );
}
