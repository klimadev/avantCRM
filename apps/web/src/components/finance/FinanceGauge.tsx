import { useId } from 'react';
import { formatPercent } from '../../lib/format';

export function FinanceGauge({ value }: { value: number }) {
  const titleId = useId();
  const descriptionId = useId();
  const percentage = Math.max(0, Math.min(100, value));

  return (
    <div className="flex flex-col items-center justify-center w-full gap-2 py-2">
      <svg className="block w-full max-w-[220px] h-auto" viewBox="0 0 200 112" role="img" aria-labelledby={`${titleId} ${descriptionId}`}>
        <title id={titleId}>Prontidão média do pipeline</title>
        <desc id={descriptionId}>Prontidão média de {percentage} por cento, em uma escala de zero a cem.</desc>
        <path
          d="M 24 100 A 76 76 0 0 1 176 100"
          pathLength="100"
          fill="none"
          stroke="var(--color-subtle)"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          className="transition-all duration-700 ease-out"
          d="M 24 100 A 76 76 0 0 1 176 100"
          pathLength="100"
          fill="none"
          stroke="var(--color-orange-500)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray="100"
          strokeDashoffset={100 - percentage}
        />
        <path
          d="M 38 100 A 62 62 0 0 1 162 100"
          fill="none"
          stroke="var(--color-orange-200)"
          strokeWidth="3"
          strokeDasharray="2 5"
          strokeLinecap="round"
        />
      </svg>
      <div className="flex flex-col items-center text-center gap-0.5" aria-hidden="true">
        <div className="flex items-baseline gap-1">
          <strong className="text-2xl font-semibold tabular-nums text-ink-950">{formatPercent(percentage)}</strong>
          <span className="text-xs text-muted-foreground">/100</span>
        </div>
        <p className="text-xs text-muted-foreground">prontidão média</p>
      </div>
    </div>
  );
}
