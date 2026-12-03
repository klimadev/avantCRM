import { useEffect, useRef, useState } from 'react';

interface SpotlightProps {
  targetId: string | null;
  message: string;
  onClose: () => void;
}

export function Spotlight({ targetId, message, onClose }: SpotlightProps) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [tooltipHeight, setTooltipHeight] = useState(112);
  const tooltipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!targetId) return;
    const target = document.querySelector<HTMLElement>(`[data-spotlight-id="${targetId}"]`);
    if (!target) {
      onClose();
      return;
    }

    let frame: number | null = null;
    const updateGeometry = () => {
      frame = null;
      if (!target.isConnected) {
        onClose();
        return;
      }
      const nextRect = target.getBoundingClientRect();
      if (!nextRect.width && !nextRect.height) {
        onClose();
        return;
      }
      setRect(nextRect);
      const measuredTooltipHeight = tooltipRef.current?.offsetHeight;
      if (measuredTooltipHeight) setTooltipHeight(measuredTooltipHeight);
    };
    const scheduleGeometry = () => {
      if (frame === null) frame = requestAnimationFrame(updateGeometry);
    };
    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const handleMousedown = (event: MouseEvent) => {
      if (event.target instanceof Node && tooltipRef.current?.contains(event.target)) return;
      onClose();
    };
    const observer = new MutationObserver(scheduleGeometry);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    target.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'center' });
    updateGeometry();
    scheduleGeometry();
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('mousedown', handleMousedown);
    window.addEventListener('resize', scheduleGeometry);
    window.addEventListener('scroll', scheduleGeometry, true);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      document.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('mousedown', handleMousedown);
      window.removeEventListener('resize', scheduleGeometry);
      window.removeEventListener('scroll', scheduleGeometry, true);
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [onClose, targetId]);

  if (!targetId || !rect) return null;

  const tooltipWidth = Math.min(320, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left + rect.width / 2 - tooltipWidth / 2, window.innerWidth - tooltipWidth - 12));
  const preferredTop = rect.bottom + 14;
  const top = Math.max(12, Math.min(
    preferredTop + tooltipHeight <= window.innerHeight - 12 ? preferredTop : rect.top - tooltipHeight - 14,
    window.innerHeight - tooltipHeight - 12,
  ));

  return (
    <div className="spotlight-layer">
      <div className="spotlight-dim" data-testid="spotlight-dim" aria-hidden="true" />
      <div
        className="spotlight-ring"
        data-testid="spotlight-ring"
        aria-hidden="true"
        style={{ top: rect.top - 6, left: rect.left - 6, width: rect.width + 12, height: rect.height + 12 }}
      />
      <div
        className="spotlight-tooltip"
        data-testid="spotlight-tooltip"
        ref={tooltipRef}
        role="group"
        aria-label="Dica do score"
        style={{ top, left, width: tooltipWidth }}
      >
        <p>{message}</p>
        <button className="button button-secondary button-compact" data-testid="spotlight-dismiss" type="button" onClick={onClose}>Fechar</button>
      </div>
    </div>
  );
}
