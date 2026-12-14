import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DashboardDto, OnboardingProgressDto } from '@avantcrm/contracts';
import { ChannelsDonut, MonthlyChart, PerformanceHeatmap, ScoreGauge } from '../components/Charts';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { DashboardOnboarding } from '../components/onboarding/DashboardOnboarding';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import { useAnimatedNumber } from '../lib/useAnimatedNumber';


export function DashboardPage() {
  const [data, setData] = useState<DashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [onboardingProgress, setOnboardingProgress] = useState<OnboardingProgressDto | null>(null);
  const [onboardingResolved, setOnboardingResolved] = useState(false);
  const requestsRef = useRef<{
    attempt: number;
    dashboard: Promise<DashboardDto>;
    onboarding: Promise<OnboardingProgressDto | null>;
  } | null>(null);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    if (requestsRef.current?.attempt !== attempt) {
      requestsRef.current = {
        attempt,
        dashboard: apiRequest<DashboardDto>('/api/dashboard'),
        // Progresso reavaliado a cada montagem: dado fresco, sem cache mentiroso.
        // Falha aqui só apaga o card (catch → null), nunca a página.
        onboarding: apiRequest<OnboardingProgressDto>('/api/onboarding/progress')
          .catch(() => null),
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

    void requests.onboarding.then((progress) => {
      if (!active) return;
      setOnboardingProgress(progress);
      setOnboardingResolved(true);
    });

    return () => { active = false; };
  }, [attempt]);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setOnboardingProgress(null);
    setOnboardingResolved(false);
    setAttempt((value) => value + 1);
  }, []);

  if (loading && !data) return <LoadingSkeleton />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="Dashboard indisponível" description="Nenhum dado foi retornado para este período." action={<button className="button button-secondary" type="button" onClick={reload}>Recarregar</button>} />;

  const onboarding = (
    <DashboardOnboarding
      progress={onboardingProgress}
      user={user}
      loading={!onboardingResolved}
    />
  );

  return (
    <div className="dashboard-page">
      <div className="page-toolbar">
        <div className="period-label">
          <span className="period-label-icon"><Icon name="calendar" size={15} /></span>
          <span className="period-label-copy"><strong>Resumo consolidado do seu escopo</strong><small>{formatNumber(data.totalDeals)} {data.totalDeals === 1 ? 'negócio registrado' : 'negócios registrados'} · {user ? (user.role.dataScope === 'ALL' ? 'todos os dados do tenant' : user.role.dataScope === 'TEAM' ? 'dados da sua equipe' : 'seu pipeline pessoal') : 'seu escopo de acesso'}</small></span>
        </div>
        <button className="button button-secondary button-compact" type="button" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button>
      </div>
      {data.totalDeals === 0 ? (
        <>
          {onboarding}
          <EmptyState
            title="Você ainda não tem negócios"
            description="Cadastre contatos (pessoa física ou vinculada a uma empresa), crie um negócio para começar a acompanhar o pipeline. Assim que ele nascer na primeira etapa, este painel ganha receita, conversão e score."
            eyebrow="Pipeline vazio"
            steps={['Empresa', 'Contato', 'Primeiro negócio']}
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
          {onboarding}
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
