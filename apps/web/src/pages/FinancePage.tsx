"use client";
import { useCallback, useEffect, useState } from 'react';
import type { FinanceSummaryDto } from '@avantcrm/contracts';
import { FinanceGauge } from '../components/finance/FinanceGauge';
import { StageDistribution } from '../components/finance/StageDistribution';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/Ui';
import { apiRequest, errorMessage } from '../lib/api';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

function FinanceKpi({ label, value, detail, icon, badge }: { label: string; value: string; detail: string; icon: IconName; badge: string }) {
  return (
    <Card className="p-4">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{label}</span>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-100 text-orange-600">
            <Icon name={icon} size={16} />
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0 space-y-2">
        <strong className="text-2xl font-bold tabular-nums">{value}</strong>
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">{detail}</span>
          <Badge variant="secondary" className="text-xs font-medium">{badge}</Badge>
        </div>
      </CardContent>
    </Card>
  );
}

function FinanceHealthItem({ icon, label, detail, value, alert }: { icon: IconName; label: string; detail: string; value: string; alert?: boolean }) {
  return (
    <Card className={alert ? 'bg-orange-50 border border-orange-200' : ''}>
      <CardContent className="pt-3 pb-3">
        <div className="flex items-center gap-3">
          <div className={cn(
            "flex h-8 w-8 items-center justify-center rounded-lg",
            alert ? "bg-orange-100 text-orange-600" : "bg-success-bg text-success"
          )}>
            <Icon name={icon} size={18} />
          </div>
          <div className="flex-1 min-w-0 space-y-1">
            <strong className="text-sm">{label}</strong>
            <span className="text-xs text-muted-foreground">{detail}</span>
          </div>
          <div className="text-right">
            <strong className={cn("text-2xl font-bold tabular-nums", alert ? "text-orange-600" : "text-foreground")}>
              {value}
            </strong>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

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
    return (
      <EmptyState
        title="Resumo financeiro indisponível"
        description="Nenhum dado financeiro foi retornado para o seu escopo."
        action={<Button variant="outline" type="button" onClick={reload}>Recarregar</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <FinanceKpi label="Pipeline" value={formatCurrency(data.pipelineCents)} detail="Valor total" icon="analytics" badge={`${data.openDeals} abertos`} />
        <FinanceKpi label="Faturado" value={formatCurrency(data.billedCents)} detail="Este período" icon="receipt" badge={`${data.wonDeals} fechados`} />
        <FinanceKpi label="Ticket médio" value={formatCurrency(data.avgTicketCents)} detail="Por negócio" icon="deal" badge={`Acima da média: ${formatPercent(data.aboveAvgPct)}`} />
        <FinanceKpi label="Conversão" value={formatPercent(data.conversionPct)} detail="Fechamento / oportunidades" icon="chart" badge={`Prontidão: ${formatPercent(data.readinessPct)}`} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(240px,1fr)_minmax(0,2fr)]">
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Saúde do pipeline</CardTitle>
            <CardDescription>Percentual de prontidão do pipeline</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col items-center justify-center p-4">
            <FinanceGauge value={data.readinessPct} />
            <div className="mt-4 w-full space-y-1">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Progresso</span>
                <strong>{formatPercent(data.readinessPct)}</strong>
              </div>
              <Progress value={data.readinessPct} className="h-2" />
            </div>
            <div className="mt-4 w-full border-t pt-4">
              <strong className="text-sm">Diagnóstico</strong>
              <p className="text-xs text-muted-foreground mt-1">
                {data.stalledOver3 > 0
                  ? `${data.stalledOver3} negócios parados há mais de 3 dias`
                  : 'Pipeline saudável, sem negócios estagnados.'}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Distribuição por estágio</CardTitle>
            <CardDescription>Valor total e contagem de negócios por estágio</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 p-4">
            <StageDistribution stages={data.stageDistribution} />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FinanceHealthItem
          icon="check"
          label="Negócios em dia"
          detail="Sem atraso no SLA"
          value={formatNumber(data.openDeals - data.stalledOver3)}
        />
        <FinanceHealthItem
          icon="warning"
          label="Estagnados"
          detail="Parados há mais de 3 dias"
          value={formatNumber(data.stalledOver3)}
          alert={data.stalledOver3 > 0}
        />
        <FinanceHealthItem
          icon="chart"
          label="Taxa de conversão"
          detail="Fechamento / oportunidades"
          value={formatPercent(data.conversionPct)}
        />
        <FinanceHealthItem
          icon="finance"
          label="Valor faturado"
          detail="Total ganho no período"
          value={formatCurrency(data.billedCents)}
        />
      </div>
    </div>
  );
}