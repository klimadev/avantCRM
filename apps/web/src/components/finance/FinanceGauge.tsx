import { useId } from 'react';
import { formatPercent } from '../../lib/format';

export function FinanceGauge({ value }: { value: number }) {
  const titleId = useId();
  const descriptionId = useId();
  const percentage = Math.max(0, Math.min(100, value));

  return (
    <div className="relative w-full h-24 mx-auto">
      <svg className="absolute inset-0 w-full h-full max-w-[200px] max-h-[115px]" viewBox="0 0 200 115" role="img" aria-labelledby={`${titleId} ${descriptionId}`}>
        <title id={titleId}>Prontidão média do pipeline</title>
        <desc id={descriptionId}>Prontidão média de {percentage} por cento, em uma escala de zero a cem.</desc>
        <path
          d="M 20 102 A 80 80 0 0 1 180 102"
          pathLength="260"
          fill="none"
          stroke="var(--color-subtle)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray="38 6"
        />
        <path className="transition-all duration-700 ease-out stroke-primary-orange" d="M 20 102 A 80 80 0 0 1 180 102" pathLength="260" fill="none" strokeWidth="14" strokeLinecap="round" strokeDasharray="260" strokeDashoffset={260 - (260 * percentage) / 100} />
        <path
          d="M 38 102 A 62 62 0 0 1 162 102"
          fill="none"
          stroke="var(--color-primary-orange)"
          strokeOpacity={0.35}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      <div className="mt-3 text-center" aria-hidden="true">
        <div><strong>{formatPercent(percentage)}</strong><span>/100</span></div>
        <p>prontidão média</p>{/* guards removido: jargão sem tradução (12/12) */}
      </div>
    </div>
  );
}
