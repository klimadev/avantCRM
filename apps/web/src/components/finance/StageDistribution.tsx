import { useId } from 'react';
import type { FinanceSummaryDto } from '@avantcrm/contracts';
import { formatCurrency, formatNumber, formatPercent } from '../../lib/format';
import { EmptyState } from '../Ui';

interface StageDistributionProps {
  stages: FinanceSummaryDto['stageDistribution'];
  onReload?: () => void;
}

export function StageDistribution({ stages, onReload }: StageDistributionProps) {
  const titleId = useId();
  const descriptionId = useId();

  if (!stages.length) {
    return <EmptyState title="Sem distribuição por etapa" description="Os valores aparecerão aqui quando houver negócios abertos no funil." action={<button className="button button-secondary" type="button" onClick={onReload}>Recarregar</button>} />;
  }

  const width = 720;
  const rowHeight = 44;
  const height = stages.length * rowHeight;
  const barX = 148;
  const barWidth = 326;
  const maxValue = Math.max(...stages.map((stage) => stage.valueCents), 1);
  const totalValue = stages.reduce((total, stage) => total + stage.valueCents, 0);

  return (
    <svg
      className="finance-stage-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-labelledby={`${titleId} ${descriptionId}`}
    >
      <title id={titleId}>Distribuição financeira por etapa</title>
      <desc id={descriptionId}>Barras horizontais com o valor, a quantidade de negócios e a participação de cada etapa no total.</desc>
      {stages.map((stage, index) => {
        const percentage = totalValue > 0 ? Math.round((stage.valueCents / totalValue) * 100) : 0;
        const valueWidth = Math.max(0, (stage.valueCents / maxValue) * barWidth);
        const y = index * rowHeight;
        const label = stage.stageName.length > 20 ? `${stage.stageName.slice(0, 19)}…` : stage.stageName;
        const dealsLabel = `${formatNumber(stage.count)} ${stage.count === 1 ? 'negócio' : 'negócios'}`;
        const accessibleLabel = `${stage.stageName}: ${formatCurrency(stage.valueCents)}, ${dealsLabel}, ${formatPercent(percentage)} do valor distribuído.`;

        return (
          <g className="finance-stage-row" key={stage.stageId} tabIndex={0} role="img" aria-label={accessibleLabel}>
            <title>{accessibleLabel}</title>
            <rect className="finance-stage-hit-area" x="0" y={y} width={width} height={rowHeight} fill="transparent" />
            <text className="finance-stage-name" x="0" y={y + 25}>{label}</text>
            <rect x={barX} y={y + 13} width={barWidth} height="14" rx="7" fill="var(--bg-subtle)" />
            <rect className="finance-stage-bar" x={barX} y={y + 13} width={valueWidth} height="14" rx="7" fill="var(--orange-500)" />
            <text className="finance-stage-value" x="490" y={y + 25}>{formatCurrency(stage.valueCents)}</text>
            <text className="finance-stage-meta" x={width} y={y + 25} textAnchor="end">{dealsLabel} · {formatPercent(percentage)}</text>
          </g>
        );
      })}
    </svg>
  );
}
