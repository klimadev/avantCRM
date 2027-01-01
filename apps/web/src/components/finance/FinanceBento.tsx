import { useMemo, useState } from 'react';
import type { FinanceChartPointDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import type { ChartRange, FinanceDataset, FinanceView } from './data/financeData';
import { formatCompactBrl, formatDecimal } from './data/financeFormat';

interface BentoProps {
  chartRange: ChartRange;
  setChartRange: (range: ChartRange) => void;
  monthlyCommitments: { toPay: number; toReceive: number };
  dataset: FinanceDataset;
  setView: (view: FinanceView) => void;
  balanceCents: number | null;
}

const CHART_W = 540;
const CHART_H = 166;
const PAD_X = 20;
const PAD_TOP = 38;
const PAD_BOTTOM = 26;

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  let d = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function splitBrlParts(cents: number): { intPart: string; decPart: string } {
  const [intPart, decPart] = formatDecimal(cents).split(',');
  return { intPart: intPart ?? '0', decPart: decPart ?? '00' };
}

function ChartBody({ range, balanceCents, series }: { range: ChartRange; balanceCents: number; series: FinanceChartPointDto[] }) {
  const defaultIdx = Math.min(3, Math.max(0, series.length - 1));
  const [hovered, setHovered] = useState<number | null>(null);
  const maxValue = useMemo(
    () => Math.max(1, ...series.map((point) => Math.max(point.incCents, point.expCents))) * 1.12,
    [series],
  );
  const innerW = CHART_W - PAD_X * 2;
  const innerH = CHART_H - PAD_TOP - PAD_BOTTOM;
  const baseY = PAD_TOP + innerH;
  const xOf = (index: number) => PAD_X + (series.length === 1 ? innerW / 2 : (index / (series.length - 1)) * innerW);
  const yOf = (cents: number) => PAD_TOP + innerH - (cents / maxValue) * innerH;

  const incPoints = series.map((point, index) => ({ x: xOf(index), y: yOf(point.incCents) }));
  const expPoints = series.map((point, index) => ({ x: xOf(index), y: yOf(point.expCents) }));
  const incPath = smoothPath(incPoints);
  const expPath = smoothPath(expPoints);
  const areaPath = `${incPath} L ${incPoints[incPoints.length - 1]!.x.toFixed(1)} ${baseY} L ${incPoints[0]!.x.toFixed(1)} ${baseY} Z`;

  const activeIndex = hovered ?? defaultIdx;
  const active = series[activeIndex]!;
  const activeX = incPoints[activeIndex]!.x;
  const activeY = incPoints[activeIndex]!.y;
  const pillLeft = Math.min(86, Math.max(14, (activeX / CHART_W) * 100));
  const pillTop = Math.max(2, ((activeY - 34) / CHART_H) * 100);

  return (
    <div className="fin-chart-wrap">
      <div
        className="fin-chart-pill-tooltip"
        style={{ left: `${pillLeft}%`, top: `${pillTop}%` }}
        aria-hidden="true"
      >
        {formatCompactBrl(active.incCents)}
      </div>
      <svg
        className="fin-chart"
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        role="img"
        aria-label={`Fluxo de caixa dos últimos meses com saldo consolidado de ${formatCompactBrl(balanceCents)}`}
        onMouseLeave={() => setHovered(null)}
      >
        <defs>
          <linearGradient id="finChartAreaOrange" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--orange-500)" stopOpacity="0.24" />
            <stop offset="72%" stopColor="var(--orange-500)" stopOpacity="0.06" />
            <stop offset="100%" stopColor="var(--orange-500)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={PAD_X} x2={CHART_W - PAD_X} y1={baseY} y2={baseY} className="fin-chart-baseline" />
        <path d={areaPath} fill="url(#finChartAreaOrange)" />
        <path d={expPath} className="fin-chart-line fin-chart-line-out" />
        <path d={incPath} className="fin-chart-line fin-chart-line-in" />
        <line
          x1={activeX}
          x2={activeX}
          y1={activeY}
          y2={baseY}
          className="fin-chart-active-stem"
        />
        <circle cx={activeX} cy={activeY} r={5} className="fin-chart-active-dot" />
        {series.map((point, index) => {
          const x = incPoints[index]!.x;
          const isActive = index === activeIndex;
          return (
            <g key={`${range}-${point.label}`}>
              <text
                x={x}
                y={CHART_H - 6}
                textAnchor="middle"
                className={`fin-chart-month ${isActive ? 'is-active' : ''}`}
              >
                {point.label}
              </text>
              <rect
                x={x - innerW / series.length / 2}
                y={0}
                width={innerW / series.length}
                height={CHART_H}
                fill="transparent"
                onMouseEnter={() => setHovered(index)}
                onClick={() => setHovered(index)}
                className="fin-chart-hit-rect"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function SegmentedCommitmentsGauge({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const cx = 74;
  const cy = 74;
  const r = 56;
  const startDeg = 180;
  const totalDeg = 180;
  const segments = 4;
  const gapDeg = 4;
  const segDeg = (totalDeg - gapDeg * (segments - 1)) / segments;

  const polar = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy - r * Math.sin(rad) };
  };

  const arcPath = (fromDeg: number, toDeg: number) => {
    const s = polar(fromDeg);
    const e = polar(toDeg);
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 0 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
  };

  const fills = ['var(--orange-100)', 'var(--orange-200)', 'var(--orange-300)', 'var(--orange-500)'];

  return (
    <div className="fin-seg-gauge" role="img" aria-label={`${clamped}% do caixa comprometido`}>
      <svg viewBox="0 0 148 86" className="fin-seg-gauge-svg">
        {Array.from({ length: segments }, (_, i) => {
          const from = startDeg - i * (segDeg + gapDeg);
          const to = from - segDeg;
          // Preenchimento proporcional: cada arco acende conforme o percentual real avança.
          const segmentStartPct = (i / segments) * 100;
          const segmentEndPct = ((i + 1) / segments) * 100;
          const fraction = Math.max(0, Math.min(1, (clamped - segmentStartPct) / (segmentEndPct - segmentStartPct)));
          const fillTo = from - segDeg * fraction;
          return (
            <g key={i}>
              <path
                d={arcPath(from, to)}
                fill="none"
                style={{ stroke: 'var(--fin-gauge-track, rgba(17, 24, 39, 0.08))' }}
                strokeWidth="12"
                strokeLinecap="butt"
              />
              {fraction > 0 ? (
                <path
                  d={arcPath(from, fillTo)}
                  fill="none"
                  style={{ stroke: fills[i] }}
                  strokeWidth="12"
                  strokeLinecap="butt"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      <div className="fin-seg-gauge-center">
        <strong>{clamped}%</strong>
        <span>do caixa</span>
      </div>
    </div>
  );
}

/** Variação percentual real do resultado líquido (entradas − saídas) entre os 2 últimos meses. */
function netGrowthPct(series: FinanceChartPointDto[]): number | null {
  if (series.length < 2) return null;
  const current = series[series.length - 1]!;
  const previous = series[series.length - 2]!;
  const currentNet = current.incCents - current.expCents;
  const previousNet = previous.incCents - previous.expCents;
  if (previousNet === 0) return null;
  return ((currentNet - previousNet) / Math.abs(previousNet)) * 100;
}

export function FinanceBento(props: BentoProps) {
  const { chartRange, setChartRange, monthlyCommitments, dataset, setView, balanceCents } = props;
  const { toPay, toReceive } = monthlyCommitments;
  const openRecurrences = dataset.recurrences.filter((rec) => rec.active).length;
  const openInstallments = dataset.installments.filter((inst) => inst.status !== 'paid').length;
  const displayedBalance = balanceCents ?? dataset.balanceCents;
  const balanceParts = splitBrlParts(displayedBalance);
  const commitmentsParts = splitBrlParts(toPay);
  const commitmentRatio = displayedBalance > 0 ? Math.min(100, Math.round((toPay / displayedBalance) * 100)) : 0;
  const growthPct = netGrowthPct(dataset.charts[chartRange]);
  const growthLabel = growthPct === null
    ? null
    : `${growthPct >= 0 ? '+' : '−'}${Math.abs(growthPct).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

  return (
    <div className="fin-bento-top">
      <section className="fin-bento-card fin-bento-hero" aria-label="Visão Geral Financeira">
        <div className="fin-bento-hero-top">
          <div className="fin-balance-block">
            <span className="fin-card-title">Saldo Consolidado em Conta</span>
            <div className="fin-balance-line">
              <strong className="fin-balance-value fin-money">
                R$ {balanceParts.intPart}
                <span className="fin-value-decimals">,{balanceParts.decPart}</span>
              </strong>
              {growthLabel ? (
                <span className="fin-balance-growth" title="Variação do resultado líquido vs mês anterior">
                  <Icon name="arrow-right" size={12} className="fin-trend-icon" aria-hidden="true" /> {growthLabel}
                </span>
              ) : null}
            </div>
          </div>
          <div className="fin-chart-controls">
            <div className="fin-legend">
              <span className="fin-legend-item">
                <i className="fin-legend-dot fin-legend-dot-in" aria-hidden="true" />
                <span>Entradas</span>
              </span>
              <span className="fin-legend-item">
                <i className="fin-legend-dot fin-legend-dot-out" aria-hidden="true" />
                <span>Saídas</span>
              </span>
            </div>
            <div className="fin-range-toggle" role="group" aria-label="Período do gráfico">
              {(['6m', '12m'] as ChartRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  className={`fin-range-button ${chartRange === range ? 'is-active' : ''}`}
                  onClick={() => setChartRange(range)}
                >
                  {range === '6m' ? '6M' : '1A'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <ChartBody key={chartRange} range={chartRange} balanceCents={displayedBalance} series={dataset.charts[chartRange]} />
      </section>

      <section className="fin-bento-card fin-bento-commitments" aria-label="Compromissos Previstos do Mês">
        <div className="fin-commitments-top">
          <div className="fin-commitments-summary">
            <span className="fin-card-title">Compromissos Previstos (Mês)</span>
            <strong className="fin-commitments-value fin-money">
              R$ {commitmentsParts.intPart}
              <span className="fin-value-decimals">,{commitmentsParts.decPart}</span>
            </strong>
            <span className="fin-commitments-mrr">
              MRR Ativo: <strong>+{formatCompactBrl(toReceive)}</strong>
            </span>
          </div>
          <SegmentedCommitmentsGauge percent={commitmentRatio} />
        </div>

        <div className="fin-commitment-cards">
          <button type="button" className="fin-mini-manage-card is-recurrence" onClick={() => setView('recurrences')}>
            <div className="fin-mini-manage-head">
              <span className="fin-mini-manage-icon is-orange" aria-hidden="true">
                <Icon name="refresh" size={16} />
              </span>
              <span className="fin-mini-manage-cta">Gerenciar <Icon name="arrow-right" size={12} className="fin-trend-icon" aria-hidden="true" /></span>
            </div>
            <strong className="fin-mini-manage-title">Recorrências ({openRecurrences})</strong>
            <span className="fin-mini-manage-sub">Assinaturas &amp; fixos</span>
          </button>

          <button type="button" className="fin-mini-manage-card is-installment" onClick={() => setView('installments')}>
            <div className="fin-mini-manage-head">
              <span className="fin-mini-manage-icon is-blue" aria-hidden="true">
                <Icon name="layers" size={16} />
              </span>
              <span className="fin-mini-manage-cta">Gerenciar <Icon name="arrow-right" size={12} className="fin-trend-icon" aria-hidden="true" /></span>
            </div>
            <strong className="fin-mini-manage-title">Parcelamentos ({openInstallments})</strong>
            <span className="fin-mini-manage-sub">Baixar &amp; antecipar</span>
          </button>
        </div>
      </section>
    </div>
  );
}