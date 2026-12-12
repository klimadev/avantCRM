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

export function Sheet({ open, onClose, title, children, footer, testId, width = 'md', triggerId }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [snap, setSnap] = useState<SnapPoint>('half');
  const [dragStart, setDragStart] = useState<{ y: number; snap: SnapPoint } | null>(null);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sheetTitleId = useId();

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 900);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    let frame: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (open) {
      wasOpen.current = true;
      previousActiveElement.current = document.activeElement as HTMLElement;
      setMounted(true);
      setSnap('half');
      document.body.style.overflow = 'hidden';
      frame = requestAnimationFrame(() => {
        setVisible(true);
        panelRef.current?.focus();
      });
    } else if (wasOpen.current) {
      wasOpen.current = false;
      setVisible(false);
      setDragStart(null);
      timer = setTimeout(() => {
        setMounted(false);
        document.body.style.overflow = '';
        const trigger = triggerId ? document.getElementById(triggerId) : null;
        (trigger ?? previousActiveElement.current)?.focus();
      }, reducedMotion ? 0 : 200);
    }

    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [open, triggerId, reducedMotion]);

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

  const handleDragStart = (event: React.TouchEvent | React.MouseEvent) => {
    if (!isMobile) return;
    const y = 'touches' in event ? event.touches[0]?.clientY : event.clientY;
    if (y !== undefined) setDragStart({ y, snap });
  };

  const handleDragMove = (event: React.TouchEvent | React.MouseEvent) => {
    if (!isMobile || !dragStart) return;
    const y = 'touches' in event ? event.touches[0]?.clientY : event.clientY;
    if (y === undefined) return;
    const delta = y - dragStart.y;
    if (delta < -60 && dragStart.snap !== 'full') {
      setSnap(dragStart.snap === 'collapsed' ? 'half' : 'full');
      setDragStart(null);
    } else if (delta > 60 && dragStart.snap !== 'collapsed') {
      setSnap(dragStart.snap === 'full' ? 'half' : 'collapsed');
      setDragStart(null);
    }
  };

  if (!mounted) return null;

  const transform = visible
    ? 'translate(0, 0)'
    : isMobile
      ? 'translateY(100%)'
      : 'translateX(100%)';

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/25 dark:bg-slate-900/50 backdrop-blur-sm z-40"
        aria-hidden="true"
        onClick={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        style={{
          opacity: visible ? 1 : 0,
          transition: reducedMotion ? 'none' : 'opacity 200ms ease-out',
        }}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`sheet-title-${sheetTitleId}`}
        className={`fixed z-50 flex flex-col w-full ${WIDTH_STYLES[width]} ${
          isMobile ? 'bottom-0 left-0 right-0 rounded-t-2xl' : 'right-0 top-0'
        } bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-700 shadow-xl`}
        data-snap={snap}
        data-testid={testId}
        style={{
          height: isMobile ? `${SNAP_HEIGHT[snap]}vh` : '100vh',
          transform,
          transition: reducedMotion ? 'none' : 'transform 200ms ease-out, height 200ms ease-out',
        }}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
          <h2 id={`sheet-title-${sheetTitleId}`} className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            className="icon-button p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            onClick={onClose}
            aria-label="Fechar"
          >
            <Icon name="close" size={20} />
          </button>
        </div>
        {isMobile && (
          <div
            className="w-12 h-1.5 bg-slate-300 dark:bg-slate-600 rounded-full mx-auto mt-2 mb-4 cursor-grab active:cursor-grabbing touch-none"
            data-testid="sheet-handle"
            aria-hidden="true"
            style={{ touchAction: 'none' }}
            onTouchStart={handleDragStart}
            onTouchMove={handleDragMove}
            onTouchEnd={() => setDragStart(null)}
            onMouseDown={handleDragStart}
            onMouseMove={handleDragMove}
            onMouseUp={() => setDragStart(null)}
            onMouseLeave={() => setDragStart(null)}
          />
        )}
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer ? <div className="sheet-footer">{footer}</div> : null}
      </div>
    </>
  );
}
