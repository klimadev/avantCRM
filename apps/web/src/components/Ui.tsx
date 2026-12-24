import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from './Icon';
import { cn } from '@/lib/utils';

export function LoadingSkeleton({ variant = 'page' }: { variant?: 'page' | 'board' | 'table' }) {
  return (
    <div className={`grid gap-2.5 space-y-4`} role="status" aria-live="polite">
      <span className="sr-only">Carregando dados…</span>
      <div className="shimmer h-5 w-[180px] rounded-md bg-muted" />
      {variant === 'page' && <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{Array.from({ length: 4 }, (_, index) => <div className="shimmer h-[72px] rounded-[9px] bg-muted" key={index} />)}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from({ length: variant === 'board' ? 4 : variant === 'table' ? 6 : 3 }, (_, index) => <div className="shimmer h-[140px] rounded-[9px] bg-muted" key={index} />)}
      </div>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  className,
}: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card",
        className,
      )}
      role="alert"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive"><Icon name="warning" size={22} /></span>
      <div className="space-y-1">
        <h2 className="font-semibold text-foreground">Não foi possível carregar estes dados</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      {onRetry && <Button variant="secondary" type="button" onClick={onRetry}><Icon name="refresh" size={15} /> Tentar novamente</Button>}
    </div>
  );
}

export function EmptyState({ title, description, action, className, eyebrow, steps }: { title: string; description: string; action: ReactNode; className?: string; eyebrow?: string; steps?: string[] }) {
  return (
    <div className={`flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card ${className ?? ''}`}>
      {eyebrow && <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-warning-border bg-warning-bg text-warning text-[9px] font-bold tracking-wider uppercase">{eyebrow}</p>}
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground max-w-[320px]">{description}</p>
      {steps && steps.length > 0 && (
        <ol className="flex flex-col sm:flex-row items-center gap-1.5 mt-2" aria-label="Sequência para começar">
          {steps.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-warning-bg text-warning border border-warning-border text-[10px] font-bold" aria-hidden="true">{index + 1}</span>
              <span className="text-sm text-foreground">{step}</span>
              {index < steps.length - 1 && <span className="text-[11px] text-muted-foreground" aria-hidden="true">→</span>}
            </li>
          ))}
        </ol>
      )}
      {action}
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
      {open && <div role="tooltip" className="absolute z-50 px-2 py-1 text-xs text-primary-foreground bg-foreground rounded-md shadow-md whitespace-nowrap border border-border-strong" style={{ top: place.top, left: place.left }}>{label}</div>}
    </span>
  );
}
