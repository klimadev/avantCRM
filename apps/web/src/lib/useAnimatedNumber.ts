import { useEffect, useRef, useState } from 'react';

/*
 * Count-up discreto (600ms, ease-out-expo) para KPIs/resumos.
 * - Anima só na montagem e quando o valor muda; não reanima a cada render.
 * - prefers-reduced-motion: valor final direto, sem movimento.
 * - O texto final continua no DOM (o chamador formata); durante a animação o
 *   valor intermediário é formatado pelo mesmo formatter.
 */
export function useAnimatedNumber(value: number, durationMs = 600): number {
  const [display, setDisplay] = useState(value);
  const previousRef = useRef<number | null>(null);

  useEffect(() => {
    const from = previousRef.current;
    previousRef.current = value;
    if (from === null) {
      // Montagem: anima de 0 até o valor.
      return animate(0, value, durationMs, setDisplay);
    }
    if (from === value) return;
    return animate(from, value, durationMs, setDisplay);
  }, [value, durationMs]);

  return display;
}

function animate(from: number, to: number, durationMs: number, set: (v: number) => void) {
  if (from === to || typeof window === 'undefined') {
    set(to);
    return;
  }
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    set(to);
    return;
  }
  let frame = 0;
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    // ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1) ≈ 1 - 2^(-10t)
    const eased = t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
    set(Math.round(from + (to - from) * eased));
    if (t < 1) frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
