import { useId } from 'react';
import { formatPercent } from '../../lib/format';

export function FinanceGauge({ value }: { value: number }) {
  const titleId = useId();
  const descriptionId = useId();
  const percentage = Math.max(0, Math.min(100, value));

  return (
    <div className="finance-gauge-wrap">
      <svg
        className="finance-gauge"
        viewBox="0 0 200 115"
        role="img"
        aria-labelledby={`${titleId} ${descriptionId}`}
      >
        <title id={titleId}>Prontidão média do pipeline</title>
        <desc id={descriptionId}>Prontidão média de {percentage} por cento, em uma escala de zero a cem.</desc>
        <path
          d="M 20 102 A 80 80 0 0 1 180 102"
          pathLength="260"
          fill="none"
          stroke="var(--bg-subtle)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray="38 6"
        />
        <path
          className="finance-gauge-value-arc"
          d="M 20 102 A 80 80 0 0 1 180 102"
          pathLength="260"
          fill="none"
          stroke="var(--orange-500)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray="260"
          strokeDashoffset={260 - (260 * percentage) / 100}
        />
        <path
          d="M 38 102 A 62 62 0 0 1 162 102"
          fill="none"
          stroke="var(--orange-200)"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      <div className="finance-gauge-center" aria-hidden="true">
        <div><strong>{formatPercent(percentage)}</strong><span>/100</span></div>
        <p>prontidão média</p>{/* guards removido: jargão sem tradução (12/12) */}
      </div>
    </div>
  );
}
