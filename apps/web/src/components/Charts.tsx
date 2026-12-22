import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { DashboardDto } from '@avantcrm/contracts';
import { Link } from 'react-router-dom';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import { EmptyState } from './Ui';
import { Icon } from './Icon';

export function ScoreGauge({ score, maxScore }: { score: number; maxScore: number }) {
  const titleId = useId();
  const descriptionId = useId();
  const percentage = maxScore > 0 ? Math.max(0, Math.min(100, (score / maxScore) * 100)) : 0;

  return (
    <div className="gauge-wrap">
      <svg className="gauge" viewBox="0 0 200 116" role="img" aria-labelledby={`${titleId} ${descriptionId}`}>
        <title id={titleId}>Score comercial</title>
        <desc id={descriptionId}>{score} de {maxScore} pontos, equivalente a {Math.round(percentage)} por cento.</desc>
        <path d="M 24 100 A 76 76 0 0 1 176 100" pathLength="100" fill="none" stroke="var(--bg-subtle)" strokeWidth="15" strokeLinecap="round" />
        <path className="gauge-arc" d="M 24 100 A 76 76 0 0 1 176 100" pathLength="100" fill="none" stroke="var(--orange-500)" strokeWidth="15" strokeLinecap="round" strokeDasharray="100" strokeDashoffset={100 - percentage} />
        <path d="M 31 100 A 69 69 0 0 1 169 100" pathLength="100" fill="none" stroke="var(--orange-200)" strokeWidth="2" strokeDasharray="1 4" />
        <g className="gauge-ticks" aria-hidden="true">
          {Array.from({ length: 25 }, (_, index) => {
            const angle = Math.PI + (index / 24) * Math.PI;
            const inner = 87;
            const outer = 92;
            return <line key={index} x1={100 + Math.cos(angle) * inner} y1={100 + Math.sin(angle) * inner} x2={100 + Math.cos(angle) * outer} y2={100 + Math.sin(angle) * outer} stroke="var(--border-strong)" strokeWidth="1.4" />;
          })}
        </g>
      </svg>
      <div className="gauge-value"><strong>{formatNumber(score)}</strong><span>de {formatNumber(maxScore)} pontos</span></div>
    </div>
  );
}

export function MonthlyChart({ monthly }: { monthly: DashboardDto['monthly'] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const titleId = useId();
  const patternId = useId();
  const scrollRef = useRef<HTMLDivElement>(null);
  const maxRevenue = Math.max(...monthly.map((item) => item.revenueCents), 1);
  const selectedIndex = activeIndex !== null && activeIndex >= 0 && activeIndex < monthly.length ? activeIndex : null;
  const selected = selectedIndex === null ? null : monthly[selectedIndex];

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, [monthly.length]);

  if (!monthly.length) return <EmptyState title="Sem histórico mensal" description="Os resultados mensais aparecerão aqui quando houver dados no período." action={<Link to="/funnel" className="button button-primary"><Icon name="funnel" size={15} />Abrir funil</Link>} />;

  const width = 780;
  const height = 252;
  const chartTop = 24;
  const chartBottom = 202;
  const chartHeight = chartBottom - chartTop;
  const left = 104;
  const right = 14;
  const usableWidth = width - left - right;
  const slot = usableWidth / monthly.length;
  const barWidth = Math.min(34, slot * 0.56);
  const ticks = [1, 0.75, 0.5, 0.25, 0];

  return (
    <div className="monthly-chart-wrap">
      {selected && <div className="chart-selection" aria-live="polite"><div><span>{selected.month}</span><strong>{formatCurrency(selected.revenueCents)}</strong></div><span>Conversão <strong>{formatPercent(selected.conversionRate)}</strong></span></div>}
      <div className="monthly-chart-scroll" ref={scrollRef}>
        <svg className="monthly-chart" viewBox={`0 0 ${width} ${height}`} role="group" aria-labelledby={titleId}>
        <title id={titleId}>Receita e conversão mensais. Selecione uma barra para ver os valores.</title>
        <defs><pattern id={patternId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="var(--bg-subtle)" /><line x1="0" y1="0" x2="0" y2="8" stroke="var(--border-strong)" strokeWidth="2" /></pattern></defs>
        {ticks.map((tick) => {
          const y = chartBottom - tick * chartHeight;
          return <g key={tick}><line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeDasharray={tick === 0 ? undefined : '3 5'} /><text x={left - 9} y={y + 4} textAnchor="end" className="axis-value">{formatCompactCurrency(maxRevenue * tick)}</text></g>;
        })}
        {monthly.map((item, index) => {
          const barHeight = item.revenueCents === 0 ? 2 : Math.max(5, (item.revenueCents / maxRevenue) * chartHeight);
          const x = left + slot * index + (slot - barWidth) / 2;
          const y = chartBottom - barHeight;
          const active = index === activeIndex;
          return (
            <g
              className={`chart-bar${active ? ' active' : ''}`}
              data-testid={`chart-bar:${index}`}
              key={`${item.month}-${index}`}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${item.month}: receita ${formatCurrency(item.revenueCents)}, conversão ${formatPercent(item.conversionRate)}`}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(index)}
              onBlur={() => setActiveIndex(null)}
              onClick={() => setActiveIndex(index)}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setActiveIndex(index); } }}
            >
              <title>{item.month}: {formatCurrency(item.revenueCents)} · {formatPercent(item.conversionRate)} conversão</title>
              <rect x={left + slot * index} y={chartTop} width={slot} height={chartHeight + 30} fill="transparent" />
              <rect className="bar-shape" x={x} y={y} width={barWidth} height={barHeight} rx={Math.min(10, barWidth / 2)} fill={active ? 'var(--orange-500)' : `url(#${patternId})`} />
              {active && <circle cx={x + barWidth / 2} cy={y} r="4" fill="var(--ink-950)" stroke="var(--bg-surface)" strokeWidth="3" />}
              <text className={active ? 'month-label active' : 'month-label'} x={left + slot * index + slot / 2} y="228" textAnchor="middle">{formatMonthLabel(item.month)}</text>
            </g>
          );
        })}
        </svg>
      </div>
      <table className="sr-only"><caption>Receita e conversão por mês</caption><thead><tr><th>Mês</th><th>Receita</th><th>Conversão</th></tr></thead><tbody>{monthly.map((item, index) => <tr key={`${item.month}-data-${index}`}><th>{item.month}</th><td>{formatCurrency(item.revenueCents)}</td><td>{formatPercent(item.conversionRate)}</td></tr>)}</tbody></table>
    </div>
  );
}

function formatMonthLabel(month: string): string {
  const parts = month.split('-');
  const year = parts[0] ?? '';
  const monthNumber = parts[1] ?? '1';
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(Number(year), Number(monthNumber) - 1, 1)))
    .replace('.', '');
  return `${label}/${year.slice(-2)}`;
}

function formatCompactCurrency(cents: number): string {
  const value = cents / 100;
  if (value >= 1000) return `R$ ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value / 1000)} mil`;
  return `R$ ${formatNumber(Math.round(value))}`;
}

export function PerformanceHeatmap({ monthly }: { monthly: DashboardDto['monthly'] }) {
  const maxRevenue = Math.max(...monthly.map((item) => item.revenueCents), 1);
  const maxConversion = Math.max(...monthly.map((item) => item.conversionRate), 1);
  if (!monthly.length) return <EmptyState title="Mapa sem dados" description="Não há resultados mensais para comparar." action={<Link to="/funnel" className="button button-primary"><Icon name="funnel" size={15} />Abrir funil</Link>} />;

  return (
    <div className="heatmap" role="group" aria-label="Intensidade mensal de receita e conversão">
      <div className="heatmap-grid heatmap-months" aria-hidden="true"><span />{monthly.map((item, index) => <span key={`${item.month}-${index}`}>{index % 2 === 0 ? formatMonthLabel(item.month) : ''}</span>)}</div>
      <HeatmapRow label="Receita" values={monthly.map((item) => item.revenueCents)} max={maxRevenue} months={monthly.map((item) => item.month)} formatter={formatCurrency} />
      <HeatmapRow label="Conversão" values={monthly.map((item) => item.conversionRate)} max={maxConversion} months={monthly.map((item) => item.month)} formatter={formatPercent} />
      <div className="heatmap-legend" aria-hidden="true"><span>Menor</span><i data-level="0" /><i data-level="1" /><i data-level="2" /><i data-level="3" /><i data-level="4" /><span>Maior</span></div>
      <table className="sr-only"><caption>Intensidade mensal de receita e conversão</caption><thead><tr><th>Mês</th><th>Receita</th><th>Conversão</th></tr></thead><tbody>{monthly.map((item, index) => <tr key={`${item.month}-heatmap-data-${index}`}><th>{item.month}</th><td>{formatCurrency(item.revenueCents)}</td><td>{formatPercent(item.conversionRate)}</td></tr>)}</tbody></table>
    </div>
  );
}

function HeatmapRow({ label, values, max, months, formatter }: { label: string; values: number[]; max: number; months: string[]; formatter: (value: number) => string }) {
  return (
    <div className="heatmap-grid heatmap-row"><strong>{label}</strong>{values.map((value, index) => {
      const level = value <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((value / max) * 4)));
      return <span className="heat-cell" data-level={level} key={`${months[index]}-${index}`} role="img" title={`${months[index]} · ${label}: ${formatter(value)}`} aria-label={`${months[index]} · ${label}: ${formatter(value)}`} />;
    })}</div>
  );
}

export function ChannelsDonut({ channels, totalDeals }: { channels: DashboardDto['channels']; totalDeals: number }) {
  const titleId = useId();
  const gradientFreeSegments = useMemo(() => {
    const total = channels.reduce((sum, channel) => sum + channel.percentage, 0);
    return channels.map((channel, index) => {
      const length = total > 0 ? (channel.percentage / total) * 100 : 0;
      const offset = channels.slice(0, index).reduce((sum, previous) => sum + (total > 0 ? (previous.percentage / total) * 100 : 0), 0);
      return { channel, index, offset, length };
    });
  }, [channels]);
  const colors = ['var(--orange-500)', 'var(--warning-dot)', 'var(--ink-500)', 'var(--info-dot)', 'var(--success-dot)'];

  if (!channels.length) return <EmptyState title="Sem canais" description="Não há origens registradas para este período." action={<Link to="/funnel" className="button button-primary"><Icon name="funnel" size={15} />Abrir funil</Link>} />;

  return (
    <div className="channels-layout">
      <div className="donut-wrap">
        <svg viewBox="0 0 140 140" className="donut" role="img" aria-labelledby={titleId}>
          <title id={titleId}>Distribuição de negócios por canal</title>
          <circle cx="70" cy="70" r="48" fill="none" stroke="var(--bg-subtle)" strokeWidth="20" />
          {gradientFreeSegments.map(({ channel, index, offset, length }) => <circle key={`${channel.name}-${index}`} cx="70" cy="70" r="48" fill="none" stroke={colors[index % colors.length]} strokeWidth="20" pathLength="100" strokeDasharray={`${Math.max(0, length - 0.8)} ${100 - Math.max(0, length - 0.8)}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />)}
        </svg>
        <div className="donut-center"><strong>{formatNumber(totalDeals)}</strong><span>negócios</span></div>
      </div>
      <ul className="channel-list">{channels.map((channel, index) => <li key={`${channel.name}-${index}`} title={`${formatNumber(channel.value)} negócios`} aria-label={`${channel.name}: ${formatNumber(channel.value)} negócios, ${formatPercent(channel.percentage)}`}><i style={{ backgroundColor: colors[index % colors.length] }} /><span>{channel.name}</span><b>{formatPercent(channel.percentage)}</b></li>)}</ul>
    </div>
  );
}
