import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardDto, OnboardingProgressDto } from '@avantcrm/contracts';
import { ChannelsDonut, MonthlyChart, PerformanceHeatmap, ScoreGauge } from '../components/Charts';
import { Icon } from '../components/Icon';
import { DashboardOnboarding } from '../components/onboarding/DashboardOnboarding';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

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

  if (loading && !data) return <LoadingSkeleton variant="page" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <EmptyState title="Dashboard indisponível" description="Nenhum dado foi retornado para este período." action={<Button variant="outline" type="button" onClick={reload}>Recarregar</Button>} />;

  const onboarding = (
    <DashboardOnboarding
      progress={onboardingProgress}
      user={user}
      loading={!onboardingResolved}
    />
  );

  const scopeText = user
    ? user.role.dataScope === 'ALL' ? 'todos os dados do tenant' : user.role.dataScope === 'TEAM' ? 'dados da sua equipe' : 'seu pipeline pessoal'
    : 'seu escopo de acesso';

  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-border bg-background px-4 py-3 sm:px-6 flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="flex flex-col gap-1 min-w-0">
          <strong className="text-sm font-semibold text-ink-950">Resumo consolidado do seu escopo</strong>
          <p className="text-xs text-muted-foreground leading-none">
            {formatNumber(data.totalDeals)} {data.totalDeals === 1 ? 'negócio registrado' : 'negócios registrados'} · {scopeText}
          </p>
        </div>
        <Button variant="outline" size="sm" type="button" onClick={reload} disabled={loading}>
          <Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}
        </Button>
      </div>

      <div className="flex-1 px-4 sm:px-6 pb-8">
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Métricas comerciais">
          <MetricCard label="Vendas ativas" value={formatCurrency(data.metrics.activeSalesCents)} icon="deal" detail="Negócios em andamento" />
          <MetricCard label="Receita" value={formatCurrency(data.metrics.revenueCents)} icon="analytics" detail="Receita registrada" />
          <MetricCard label="Produtos vendidos" value={formatNumber(data.metrics.productsSold)} icon="archive" detail="Itens comercializados" />
          <MetricCard label="Taxa de conversão" value={formatPercent(data.metrics.conversionRate)} icon="funnel" detail="Conversão no período" />
        </section>

        {onboarding}

        <section className="mt-8">
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(280px,360px)_1fr] gap-6">
            <Card className="border border-border rounded-xl bg-card p-4 sm:p-6 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-ink-950">Score comercial</CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">Desempenho consolidado do seu escopo.</CardDescription>
                </div>
                <Icon name="spark" size={16} aria-hidden="true" />
              </CardHeader>
              <div data-testid="score-gauge"><ScoreGauge score={data.score} maxScore={data.maxScore} /></div>
            </Card>
            <Card className="border border-border rounded-xl bg-card p-4 sm:p-6 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-ink-950">Performance de vendas</CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">Receita e conversão ao longo dos meses.</CardDescription>
                </div>
                <Icon name="chart" size={16} aria-hidden="true" />
              </CardHeader>
              <div data-testid="analytics-chart"><MonthlyChart monthly={data.monthly} /></div>
            </Card>
          </div>
        </section>

        <section className="mt-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="border border-border rounded-xl bg-card p-4 sm:p-6 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-ink-950">Intensidade mensal</CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">Comparativo dos resultados por mês.</CardDescription>
                </div>
                <Icon name="calendar" size={16} aria-hidden="true" />
              </CardHeader>
              <PerformanceHeatmap monthly={data.monthly} />
            </Card>
            <Card className="border border-border rounded-xl bg-card p-4 sm:p-6 shadow-sm">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="text-sm font-semibold text-ink-950">Negócios por canal</CardTitle>
                  <CardDescription className="text-xs text-muted-foreground">{formatNumber(data.totalDeals)} negócios registrados.</CardDescription>
                </div>
                <Icon name="analytics" size={16} aria-hidden="true" />
              </CardHeader>
              <ChannelsDonut channels={data.channels} totalDeals={data.totalDeals} />
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}

/* KPIs com count-up (600ms máx, só montagem/mudança de valor; reduced-motion
   resolve para o valor final no hook). Moeda anima em centavos e formata igual. */
function MetricCard({ label, value, icon, detail }: { label: string; value: string; icon: React.ComponentProps<typeof Icon>['name']; detail: string }) {
  return (
    <Card className="border border-border rounded-xl bg-card p-4 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <Icon name={icon} size={16} className="text-muted-foreground shrink-0" aria-hidden="true" />
      </CardHeader>
      <CardContent className="pt-0">
        <div className="text-xl font-semibold text-ink-950 tabular-nums">{value}</div>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}
