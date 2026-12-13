import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CompanyDto, ContactDto, DashboardDto, FunnelDto } from '@avantcrm/contracts';
import { ChannelsDonut, MonthlyChart, PerformanceHeatmap, ScoreGauge } from '../components/Charts';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { Spotlight } from '../components/Spotlight';
import { EmptyState, ErrorState, LoadingSkeleton, OnboardingChecklist } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import { useAnimatedNumber } from '../lib/useAnimatedNumber';

interface AuxiliaryCounts {
  funnels: number | null;
  companies: number | null;
  contacts: number | null;
}

const emptyAuxiliaryCounts: AuxiliaryCounts = { funnels: null, companies: null, contacts: null };

export function DashboardPage() {
  const [data, setData] = useState<DashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [auxiliaryCounts, setAuxiliaryCounts] = useState<AuxiliaryCounts>(emptyAuxiliaryCounts);
  const [auxiliaryResolved, setAuxiliaryResolved] = useState(false);
  const [spotlightTarget, setSpotlightTarget] = useState<string | null>(null);
  const requestsRef = useRef<{
    attempt: number;
    dashboard: Promise<DashboardDto>;
    auxiliary: Promise<[
      PromiseSettledResult<FunnelDto[]>,
      PromiseSettledResult<CompanyDto[]>,
      PromiseSettledResult<ContactDto[]>,
    ]>;
  } | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();

  const showScore = useCallback(() => setSpotlightTarget('score'), []);
  const closeSpotlight = useCallback(() => setSpotlightTarget(null), []);

  useEffect(() => {
    let active = true;
    if (requestsRef.current?.attempt !== attempt) {
      requestsRef.current = {
        attempt,
        dashboard: apiRequest<DashboardDto>('/api/dashboard'),
        auxiliary: Promise.allSettled([
          apiRequest<FunnelDto[]>('/api/funnels'),
          apiRequest<CompanyDto[]>('/api/companies'),
          apiRequest<ContactDto[]>('/api/contacts'),
        ]),
      };
    }
    const requests = requestsRef.current;

    requests.dashboard
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((reason: unknown) => {
        if (active) setError(errorMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    void requests.auxiliary.then(([funnels, companies, contacts]) => {
      if (!active) return;
      setAuxiliaryCounts({
        funnels: funnels.status === 'fulfilled' ? funnels.value.length : null,
        companies: companies.status === 'fulfilled' ? companies.value.length : null,
        contacts: contacts.status === 'fulfilled' ? contacts.value.length : null,
      });
      setAuxiliaryResolved(true);
    });

    return () => { active = false; };
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setAuxiliaryCounts(emptyAuxiliaryCounts);
    setAuxiliaryResolved(false);
    setAttempt((value) => value + 1);
  }, []);

  const onboardingItems = useMemo(
    () => [
      { key: 'dashboard', label: 'Acompanhe o score e o pipeline do dia', actionLabel: 'Ver score', done: data !== null, onClick: showScore },
      { key: 'funil', label: 'Configure as etapas do seu funil comercial', actionLabel: 'Configurar', done: (auxiliaryCounts.funnels ?? 0) > 0, to: '/funnel?configure=true' },
      { key: 'empresa', label: 'Cadastre a primeira empresa (PJ)', actionLabel: 'Cadastrar', done: (auxiliaryCounts.companies ?? 0) > 0, to: '/base?create=company' },
      { key: 'contato', label: 'Cadastre o primeiro contato', actionLabel: 'Cadastrar', done: (auxiliaryCounts.contacts ?? 0) > 0, to: '/base?create=contact' },
      { key: 'negocio', label: 'Crie o primeiro negócio', actionLabel: 'Criar negócio', done: (data?.totalDeals ?? 0) > 0, to: '/funnel?create=true' },
    ],
    [auxiliaryCounts, data, showScore],
  );

  if (loading && !data) return <LoadingSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="Dashboard indisponível" description="Nenhum dado foi retornado para este período." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;

  const checklist = (!auxiliaryResolved || onboardingItems.some((item) => !item.done))
    ? <OnboardingChecklist user={user} items={onboardingItems} loading={!auxiliaryResolved} />
    : null;

  return (
    <div className="dashboard-page">
      <div className="page-toolbar"><div className="period-label"><Icon name="calendar" size={15} /><span>Resumo consolidado do seu escopo</span></div><button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button></div>
      {data.totalDeals === 0 ? (
        <>
          {checklist}
          <EmptyState
            title="Você ainda não tem negócios"
            description="Cadastre a primeira empresa e o primeiro contato, depois crie um negócio para começar a acompanhar o pipeline."
            action={
              <button className="button button-primary" type="button" onClick={() => { void navigate('/funnel?create=true'); }}>
                Criar primeiro negócio
              </button>
            }
          />
        </>
      ) : (
        <>
          <MetricsGrid
            activeSalesCents={data.metrics.activeSalesCents}
            revenueCents={data.metrics.revenueCents}
            productsSold={data.metrics.productsSold}
            conversionRate={data.metrics.conversionRate}
          />
          {checklist}
          <section className="analytics-primary">
            <article className="panel score-panel">
              <header className="panel-header"><div><h2>Score comercial</h2><p>Desempenho consolidado</p></div><span className="panel-icon"><Icon name="spark" size={16} /></span></header>
              <div data-testid="score-gauge" data-spotlight-id="score"><ScoreGauge score={data.score} maxScore={data.maxScore} /></div>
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
      <Spotlight
        targetId={spotlightTarget}
        message="Aqui você acompanha a saúde da sua operação em tempo real."
        onClose={closeSpotlight}
      />
    </div>
  );
}

/* KPIs com count-up (600ms máx, só montagem/mudança de valor; reduced-motion
   resolve para o valor final no hook). Moeda anima em centavos e formata igual. */
function MetricsGrid({ activeSalesCents, revenueCents, productsSold, conversionRate }: { activeSalesCents: number; revenueCents: number; productsSold: number; conversionRate: number }) {
  const animatedActive = useAnimatedNumber(activeSalesCents);
  const animatedRevenue = useAnimatedNumber(revenueCents);
  const animatedProducts = useAnimatedNumber(productsSold);
  const animatedConversion = useAnimatedNumber(conversionRate);
  return (
    <section className="metrics-grid" aria-label="Métricas comerciais">
      <MetricCard label="Vendas ativas" value={formatCurrency(activeSalesCents)} animatedValue={formatCurrency(animatedActive)} icon="deal" detail="Negócios em andamento" />
      <MetricCard label="Receita" value={formatCurrency(revenueCents)} animatedValue={formatCurrency(animatedRevenue)} icon="analytics" detail="Receita registrada" />
      <MetricCard label="Produtos vendidos" value={formatNumber(productsSold)} animatedValue={formatNumber(animatedProducts)} icon="archive" detail="Itens comercializados" />
      <MetricCard label="Taxa de conversão" value={formatPercent(conversionRate)} animatedValue={formatPercent(animatedConversion)} icon="funnel" detail="Conversão no período" />
    </section>
  );
}

function MetricCard({ label, value, detail, icon, animatedValue }: { label: string; value: string; detail: string; icon: IconName; animatedValue?: string }) {
  return (
    <article className="metric-card">
      <header><span>{label}</span><span className="metric-icon"><Icon name={icon} size={16} /></span></header>
      <strong>{animatedValue ?? value}</strong>
      <footer><span>{detail}</span><span className="metric-detail-arrow"><Icon name="arrow-right" size={13} /></span></footer>
    </article>
  );
}
