import { useCallback, useEffect, useState } from 'react';
import type { FinanceSummaryDto } from '@avantcrm/contracts';
import { FinanceGauge } from '../components/finance/FinanceGauge';
import { StageDistribution } from '../components/finance/StageDistribution';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import '../styles/finance.css';

export function FinancePage() {
  const [data, setData] = useState<FinanceSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<FinanceSummaryDto>('/api/finance/summary', { signal: controller.signal })
      .then(setData)
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(errorMessage(reason));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  if (loading && !data) return <LoadingSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) {
    return <EmptyState title="Resumo financeiro indisponível" description="Nenhum dado financeiro foi retornado para o seu escopo." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;
  }

  const isEmpty = data.pipelineCents === 0 && data.billedCents === 0 && data.openDeals === 0 && data.wonDeals === 0 && data.stageDistribution.length === 0;
  if (isEmpty) {
    return <EmptyState title="Nenhum dado financeiro ainda" description="Os indicadores aparecerão quando houver negócios no seu funil." action={<button className="button button-secondary" type="button" onClick={reload}>Atualizar resumo</button>} />;
  }

  return (
    <div className="finance-page">
      <div className="page-toolbar">
        <div className="period-label"><Icon name="receipt" size={15} /><span>Resumo financeiro do seu escopo</span></div>
        <button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}>
          <Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}
        </button>
      </div>
      {error && <div className="inline-error" role="alert">{error}</div>}

      <section className="finance-kpis" aria-label="Indicadores financeiros">
        <FinanceKpi label="Pipeline aberto" value={formatCurrency(data.pipelineCents)} detail={`${formatNumber(data.openDeals)} ${data.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}`} icon="funnel" badge="Em andamento" />
        <FinanceKpi label="Faturado" value={formatCurrency(data.billedCents)} detail={`${formatNumber(data.wonDeals)} ${data.wonDeals === 1 ? 'negócio ganho' : 'negócios ganhos'}`} icon="receipt" badge="Fechados" />
        <FinanceKpi label="Ticket médio" value={formatCurrency(data.avgTicketCents)} detail="Média dos negócios abertos" icon="analytics" badge="Ativo" />
        <FinanceKpi label="Conversão" value={formatPercent(data.conversionPct)} detail="Negócios ganhos no funil" icon="target" badge="Taxa" />
      </section>

      <section className="finance-main-grid" aria-label="Análise do pipeline">
        <article className="finance-card finance-gauge-card">
          <header className="finance-card-header"><div><h2>Saúde do pipeline</h2><p>Prontidão média dos guards</p></div><span className="finance-card-tag">Score real</span></header>
          <FinanceGauge value={data.readinessPct} />
          <div className="finance-diagnosis">
            <strong>Diagnóstico computado</strong>
            <p>Índice calculado sobre {formatNumber(data.openDeals)} {data.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'} no seu escopo.</p>
          </div>
        </article>

        <article className="finance-card finance-distribution-card">
          <header className="finance-card-header"><div><h2>Distribuição financeira por etapa</h2><p>Valor, quantidade de negócios e participação sobre o total distribuído</p></div><span className="finance-card-tag">Valores reais</span></header>
          <StageDistribution stages={data.stageDistribution} />
        </article>
      </section>

      <section className="finance-card" aria-labelledby="finance-health-title">
        <header className="finance-card-header"><div><h2 id="finance-health-title">Indicadores de saúde</h2><p>Sinais calculados a partir dos negócios abertos</p></div><Icon name="shield" size={18} /></header>
        <div className="finance-health-grid">
          <article className="finance-health-item">
            <span className="finance-health-icon"><Icon name="analytics" size={18} /></span>
            <div className="finance-health-copy"><strong>Acima do ticket médio</strong><span>Participação dos negócios com valor igual ou superior à média ativa.</span></div>
            <strong className="finance-health-value">{formatPercent(data.aboveAvgPct)}</strong>
          </article>
          <article className="finance-health-item" data-alert={data.stalledOver3 > 0}>
            <span className="finance-health-icon"><Icon name={data.stalledOver3 > 0 ? 'warning' : 'clock'} size={18} /></span>
            <div className="finance-health-copy"><strong>Parados há 3 dias ou mais</strong><span>{data.stalledOver3 > 0 ? 'Atenção: estes negócios precisam de uma próxima ação.' : 'Nenhum negócio exige atenção por inatividade.'}</span></div>
            <strong className="finance-health-value">{formatNumber(data.stalledOver3)}</strong>
          </article>
        </div>
      </section>
    </div>
  );
}

function FinanceKpi({ label, value, detail, icon, badge }: { label: string; value: string; detail: string; icon: IconName; badge: string }) {
  return (
    <article className="finance-kpi">
      <header><span>{label}</span><span className="finance-kpi-icon"><Icon name={icon} size={16} /></span></header>
      <strong>{value}</strong>
      <footer><span>{detail}</span><span className="finance-kpi-badge">{badge}</span></footer>
    </article>
  );
}
