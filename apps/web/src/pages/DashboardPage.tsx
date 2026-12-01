import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DashboardDto } from '@avantcrm/contracts';
import { ChannelsDonut, MonthlyChart, PerformanceHeatmap, ScoreGauge } from '../components/Charts';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton, OnboardingChecklist } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import { useAuth } from '../auth/auth-context';
export function DashboardPage() {
  const [data, setData] = useState<DashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { user } = useAuth();
  const navigate = useNavigate();

  const onboardingItems = useMemo(
    () => [
      { key: 'dashboard', label: 'Acompanhe o score e o pipeline do dia', done: true },
      { key: 'funil', label: 'Configure as etapas do seu funil comercial', to: '/funnel' },
      { key: 'empresa', label: 'Cadastre a primeira empresa (PJ)', to: '/base' },
      { key: 'contato', label: 'Cadastre o primeiro contato', to: '/base' },
      { key: 'negocio', label: 'Crie o primeiro negócio', to: '/funnel' },
    ],
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    apiRequest<DashboardDto>('/api/dashboard', { signal: controller.signal })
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
  if (!data) return <EmptyState title="Dashboard indisponível" description="Nenhum dado foi retornado para este período." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;

  return (
    <div className="dashboard-page">
      <div className="page-toolbar"><div className="period-label"><Icon name="calendar" size={15} /><span>Resultados consolidados</span></div><button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button></div>
    {data && data.totalDeals > 0 && <OnboardingChecklist user={user} items={onboardingItems} />}
    {data.totalDeals === 0 ? (
      <EmptyState
        title="Você ainda não tem negócios"
        description="Cadastre a primeira empresa e o primeiro contato, depois crie um negócio para começar a acompanhar o pipeline."
        action={
          <button className="button" type="button" onClick={() => { void navigate('/funnel?create=true'); }}>
            Criar primeiro negócio
          </button>
        }
      />
    ) : (
      <>
        <section className="metrics-grid" aria-label="Métricas comerciais">
          <MetricCard label="Vendas ativas" value={formatCurrency(data.metrics.activeSalesCents)} icon="deal" detail="Negócios em andamento" />
          <MetricCard label="Receita" value={formatCurrency(data.metrics.revenueCents)} icon="analytics" detail="Receita registrada" />
          <MetricCard label="Produtos vendidos" value={formatNumber(data.metrics.productsSold)} icon="archive" detail="Itens comercializados" />
          <MetricCard label="Taxa de conversão" value={formatPercent(data.metrics.conversionRate)} icon="funnel" detail="Conversão no período" />
        </section>
        <section className="analytics-primary">
          <article className="panel score-panel">
            <header className="panel-header"><div><h2>Score comercial</h2><p>Desempenho consolidado</p></div><span className="panel-icon"><Icon name="spark" size={16} /></span></header>
            <div data-testid="score-gauge"><ScoreGauge score={data.score} maxScore={data.maxScore} /></div>
            <div className="score-note"><Icon name="arrow-right" size={15} /><p>Acompanhe a pontuação junto à receita e à conversão do seu escopo.</p></div>
          </article>
          <article className="panel sales-panel">
            <header className="panel-header"><div><h2>Performance de vendas</h2><p>Receita e conversão ao longo dos meses</p></div><span className="chart-key"><i /> Receita mensal</span></header>
            <div data-testid="analytics-chart"><MonthlyChart monthly={data.monthly} /></div>
          </article>
        </section>
        <section className="analytics-secondary">
          <article className="panel heatmap-panel"><header className="panel-header"><div><h2>Intensidade mensal</h2><p>Comparativo dos resultados por mês</p></div><Icon name="calendar" size={16} /></header><PerformanceHeatmap monthly={data.monthly} /></article>
          <article className="panel channels-panel"><header className="panel-header"><div><h2>Negócios por canal</h2><p>{formatNumber(data.totalDeals)} negócios registrados</p></div><Icon name="analytics" size={16} /></header><ChannelsDonut channels={data.channels} totalDeals={data.totalDeals} /></article>
        </section>
      </>
    )}
    </div>
  );
}

function MetricCard({ label, value, detail, icon }: { label: string; value: string; detail: string; icon: IconName }) {
  return (
    <article className="metric-card">
      <header><span>{label}</span><span className="metric-icon"><Icon name={icon} size={16} /></span></header>
      <strong>{value}</strong>
      <footer><span>{detail}</span><span className="metric-detail-arrow"><Icon name="arrow-right" size={13} /></span></footer>
    </article>
  );
}
