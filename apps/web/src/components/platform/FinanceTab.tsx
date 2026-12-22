import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { PlatformFinanceDto, PlatformInvoiceDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import type { IconName } from '../Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../Ui';
import { DataTable, type DataTableColumn, type SortDirection } from '../DataTable';
import { apiRequest, errorMessage } from '../../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../../lib/format';

const dayFormatter = new Intl.DateTimeFormat('pt-BR');
const monthFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: 'numeric' });
const donutColors = ['var(--orange-500)', 'var(--warning-dot)', 'var(--ink-950)', 'var(--ink-500)', 'var(--success-dot)'];

export function FinanceTab() {
  const [data, setData] = useState<PlatformFinanceDto | null>(null);
  const [invoices, setInvoices] = useState<PlatformInvoiceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiRequest<PlatformFinanceDto>('/api/platform/finance', { signal: controller.signal }),
      apiRequest<PlatformInvoiceDto[]>('/api/platform/invoices', { signal: controller.signal }),
    ]).then(([finance, invoiceList]) => {
      setData(finance);
      setInvoices(invoiceList);
      setError(null);
    }).catch((reason: unknown) => {
      if (reason instanceof DOMException && reason.name === 'AbortError') return;
      setError(errorMessage(reason));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);
  const sortedInvoices = useMemo(() => {
    if (!sortDirection || !sortColumn) return invoices;
    return [...invoices].sort((a, b) => {
      let cmp = 0;
      if (sortColumn === 'issuedAt') cmp = a.issuedAt.localeCompare(b.issuedAt);
      else if (sortColumn === 'dueAt') cmp = a.dueAt.localeCompare(b.dueAt);
      else if (sortColumn === 'amountCents') cmp = a.amountCents - b.amountCents;
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [invoices, sortColumn, sortDirection]);

  const handleSort = (column: string, direction: SortDirection) => {
    setSortColumn(column);
    setSortDirection(direction);
  };

  const financeColumns: DataTableColumn<PlatformInvoiceDto>[] = [
    { key: 'tenantName', header: 'Empresa', sticky: true, render: (_, invoice) => <span className="platform-primary-cell">{invoice.tenantName}</span> },
    { key: 'issuedAt', header: 'Emissão', sortable: true, render: (_, invoice) => formatEmission(invoice.issuedAt) },
    { key: 'amountCents', header: 'Valor', align: 'numeric', sortable: true, render: (_, invoice) => <span className="platform-money">{formatCurrency(invoice.amountCents)}</span> },
    { key: 'dueAt', header: 'Vencimento', sortable: true, render: (_, invoice) => formatDay(invoice.dueAt) },
    { key: 'status', header: 'Status', align: 'center', render: (_, invoice) => <span className={`platform-status status-${invoice.status.toLowerCase()}`}><i />{invoice.status}</span> },
    { key: 'paidAt', header: 'Pago em', render: (_, invoice) => (invoice.paidAt ? formatDay(invoice.paidAt) : '—') },
  ];

  if (loading && !data) return <LoadingSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="Financeiro indisponível" description="Nenhum dado financeiro foi retornado." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;

  return (
    <div className="platform-stack">
      <div className="platform-toolbar">
        <p>Receita recorrente e cobranças consolidadas de todos os workspaces.</p>
        <button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button>
      </div>
      {error && <div className="inline-error" role="alert">{error}</div>}

      <section className="platform-kpis" aria-label="Indicadores financeiros SaaS">
        <Kpi icon="analytics" label="MRR total" value={formatCurrency(data.mrrCents)} detail={`ARR ${formatCurrency(data.arrCents)}`} />
        <Kpi icon="receipt" label="Recebido hoje" value={formatCurrency(data.receivedTodayCents)} detail={`Ticket médio ${formatCurrency(data.avgTicketCents)}`} tone="success" />
        <Kpi icon="building" label="Clientes ativos / trials" value={`${formatNumber(data.activeTenants)} / ${formatNumber(data.trialTenants)}`} detail={`${formatNumber(data.totalTenants)} contas no total`} />
        <Kpi icon="warning" label="Faturas pagas / vencidas" value={`${formatNumber(data.paidInvoices)} / ${formatNumber(data.overdueInvoices)}`} detail={`${formatCurrency(data.overdueCents)} em atraso`} tone={data.overdueInvoices > 0 ? 'danger' : 'success'} />
      </section>

      <section className="platform-finance-grid">
        <article className="platform-card platform-chart-card">
          <header className="platform-card-header"><div><h2>Recebimentos mensais</h2><p>Valores recebidos e empresas pagantes por mês, nos últimos 6 meses</p></div><span className="panel-icon"><Icon name="analytics" size={16} /></span></header>
          <ReceiptsChart history={data.mrrHistory.slice(-6)} />
        </article>
        <article className="platform-card platform-composition-card">
          <header className="platform-card-header"><div><h2>Composição por plano</h2><p>Participação de cada plano no MRR de empresas em dia</p></div></header>
          <strong className="platform-total-accounts">MRR em dia: {formatCurrency(data.mrrCents)}</strong>
          {data.composition.length > 0 ? <PlanComposition finance={data} /> : <p className="platform-muted">Nenhuma composição de planos registrada.</p>}
          <footer className="platform-composition-footer"><span>Ticket médio <strong>{formatCurrency(data.avgTicketCents)}</strong></span><span>ARR 12m <strong>{formatCurrency(data.arrCents)}</strong></span></footer>
        </article>
      </section>

      <section className="platform-card platform-table-card" aria-labelledby="platform-invoices-title">
        <header className="platform-card-header"><div><h2 id="platform-invoices-title">Faturas por empresa</h2><p>Emissão, vencimento e situação dos recebimentos</p></div><span className="platform-count">{formatNumber(invoices.length)} faturas</span></header>
        {invoices.length === 0 ? <EmptyState title="Nenhuma fatura emitida" description="As faturas das empresas clientes aparecerão aqui." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} /> : (
          <DataTable<PlatformInvoiceDto>
            columns={financeColumns}
            rows={sortedInvoices}
            getRowId={(invoice) => invoice.id}
            caption="Faturas por empresa: emissão, vencimento e situação dos recebimentos"
            ariaLabel="Faturas por empresa"
            variant="operational"
            stickyHeader
            stickyFirstColumn
            {...(sortColumn ? { sortColumn } : {})}
            sortDirection={sortDirection}
            onSort={handleSort}
          />
        )}
      </section>
    </div>
  );
}

function Kpi({ icon, label, value, detail, tone = 'default' }: { icon: IconName; label: string; value: string; detail: string; tone?: 'default' | 'success' | 'danger' }) {
  return <article className={`platform-kpi tone-${tone}`}><header><span>{label}</span><span className="metric-icon"><Icon name={icon} size={16} /></span></header><strong>{value}</strong><p>{detail}</p></article>;
}

function formatDay(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dayFormatter.format(date);
}

function formatEmission(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : monthFormatter.format(date);
}

function chartMonth(value: string) {
  if (/^\d{4}-\d{2}/.test(value)) {
    return new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(new Date(`${value.slice(0, 7)}-01T12:00:00`)).replace('.', '');
  }
  return value;
}

function ReceiptsChart({ history }: { history: PlatformFinanceDto['mrrHistory'] }) {
  const patternId = `receipts-hatch-${useId().replace(/:/g, '')}`;
  if (history.length === 0) return <div className="platform-chart-empty"><Icon name="analytics" size={22} /><p>Nenhum recebimento mensal disponível.</p></div>;

  const width = 680;
  const height = 236;
  const margin = { top: 16, right: 16, bottom: 38, left: 62 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxValue = Math.max(1, ...history.map((item) => item.valueCents));
  const slot = plotWidth / history.length;
  const barWidth = Math.min(58, slot * 0.56);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <svg className="platform-mrr-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${patternId}-title ${patternId}-description`}>
      <title id={`${patternId}-title`}>Recebimentos mensais</title>
      <desc id={`${patternId}-description`}>{history.map((item) => `${chartMonth(item.month)}: ${formatCurrency(item.valueCents)} recebidos de ${item.tenants} empresas pagantes`).join('; ')}</desc>
      <defs><pattern id={patternId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="7" height="7" fill="var(--orange-50)" /><line x1="0" y1="0" x2="0" y2="7" stroke="var(--orange-500)" strokeWidth="2" /></pattern></defs>
      {ticks.map((tick) => {
        const y = margin.top + plotHeight * (1 - tick);
        return <g key={tick}><line className="platform-chart-grid" x1={margin.left} x2={width - margin.right} y1={y} y2={y} /><text className="platform-chart-axis" x={margin.left - 9} y={y + 3} textAnchor="end">{formatCurrency(maxValue * tick)}</text></g>;
      })}
      {history.map((item, index) => {
        const barHeight = Math.max(item.valueCents > 0 ? 3 : 0, item.valueCents / maxValue * plotHeight);
        const x = margin.left + slot * index + (slot - barWidth) / 2;
        const y = margin.top + plotHeight - barHeight;
        return <g key={`${item.month}-${index}`}><rect className="platform-mrr-bar" x={x} y={y} width={barWidth} height={barHeight} rx="5" fill={`url(#${patternId})`}><title>{chartMonth(item.month)}: {formatCurrency(item.valueCents)} recebidos · {item.tenants} empresas pagantes</title></rect><text className="platform-chart-month" x={x + barWidth / 2} y={height - 13} textAnchor="middle">{chartMonth(item.month)}</text></g>;
      })}
    </svg>
  );
}

function PlanComposition({ finance }: { finance: PlatformFinanceDto }) {
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="platform-composition">
      <div className="platform-donut-wrap">
        <svg className="platform-donut" viewBox="0 0 110 110" role="img" aria-label="Participação percentual de cada plano no MRR de empresas em dia">
          <circle cx="55" cy="55" r={radius} fill="none" stroke="var(--bg-subtle)" strokeWidth="13" />
          {finance.composition.map((item, index) => {
            const length = Math.max(0, Math.min(100, item.percentage)) / 100 * circumference;
            const dashOffset = -finance.composition.slice(0, index).reduce((total, previous) => total + Math.max(0, Math.min(100, previous.percentage)) / 100 * circumference, 0);
            return <circle key={item.label} cx="55" cy="55" r={radius} fill="none" stroke={donutColors[index % donutColors.length]} strokeWidth="13" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={dashOffset} transform="rotate(-90 55 55)"><title>{item.label}: {formatPercent(item.percentage)}</title></circle>;
          })}
        </svg>
        <div><strong>{formatCurrency(finance.mrrCents)}</strong><span>MRR em dia</span></div>
      </div>
      <ul className="platform-plan-legend">{finance.composition.map((item, index) => <li key={item.label}><i style={{ backgroundColor: donutColors[index % donutColors.length] }} /><span>{item.label}<small>{formatCurrency(item.value)}</small></span><strong>{formatPercent(item.percentage)}</strong></li>)}</ul>
    </div>
  );
}
