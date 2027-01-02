import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ContactDto, DashboardDto, OnboardingProgressDto } from '@avantcrm/contracts';
import { ChannelsDonut, MonthlyChart, PerformanceHeatmap, ScoreGauge } from '../components/Charts';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { DashboardOnboarding } from '../components/onboarding/DashboardOnboarding';
import { EmptyState, ErrorState, IconTile, LoadingSkeleton, type TileTone } from '../components/Ui';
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
  const [staleCount, setStaleCount] = useState<number | undefined>(undefined);
  const [inboxUnread, setInboxUnread] = useState<number | undefined>(undefined);
  const requestsRef = useRef<{
    attempt: number;
    dashboard: Promise<DashboardDto>;
    onboarding: Promise<OnboardingProgressDto | null>;
    stale: Promise<ContactDto[] | null>;
    inbox: Promise<{ unread: number } | null>;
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
        // Contadores dos atalhos/próxima ação: dado real, falha = sem contador.
        stale: apiRequest<ContactDto[]>('/api/contacts').catch(() => null),
        inbox: apiRequest<{ unread: number }>('/api/inbox/unread').catch(() => null),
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

    void requests.stale.then((contacts) => {
      if (!active || !contacts) return;
      const now = Date.now();
      setStaleCount(contacts.filter((c) => c.lastTouch && now - Date.parse(c.lastTouch.at) >= 7 * 86_400_000).length);
    });

    void requests.inbox.then((inbox) => {
      if (!active || !inbox) return;
      setInboxUnread(inbox.unread);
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

  const permissions = user?.role.permissions ?? [];
  const canTasks = permissions.includes('tarefas.self') || permissions.includes('tarefas.manage');
  const scopeLabel = user
    ? (user.role.dataScope === 'ALL' ? 'todos os dados do tenant' : user.role.dataScope === 'TEAM' ? 'dados da sua equipe' : 'seu pipeline pessoal')
    : 'seu escopo de acesso';
  const formatBadge = (count: number | undefined) => (!count ? undefined : count > 99 ? '99+' : String(count));
  const quickActions: { label: string; icon: IconName; tone: TileTone; to: string; badge?: string | undefined }[] = [
    { label: 'Novo negócio', icon: 'plus', tone: 'orange', to: '/funnel?create=true' },
    { label: 'Novo contato', icon: 'users', tone: 'amber', to: '/contacts?create=contact' },
    { label: 'Chat', icon: 'chat', tone: 'green', to: '/inbox', badge: formatBadge(inboxUnread) },
    { label: 'Campanha', icon: 'send', tone: 'coral', to: '/campanhas' },
  ];
  const shortcuts: { label: string; sub: string; icon: IconName; tone: TileTone; to: string }[] = [
    { label: 'Negócios', sub: `${formatCurrency(data.metrics.activeSalesCents)} em andamento`, icon: 'briefcase', tone: 'orange', to: '/funnel' },
    { label: 'Contatos', sub: staleCount ? `${staleCount} sem retorno há 7d+` : 'Ver contatos', icon: 'users', tone: 'amber', to: '/contacts' },
    { label: 'Campanhas', sub: 'Disparos no WhatsApp', icon: 'send', tone: 'coral', to: '/campanhas' },
    { label: 'Conexões', sub: 'Canais conectados', icon: 'whatsapp', tone: 'green', to: '/conexoes' },
    ...(canTasks ? [{ label: 'Agenda', sub: 'Sua agenda e follow-ups', icon: 'calendar' as IconName, tone: 'sand' as TileTone, to: '/agenda' }] : []),
    ...(permissions.includes('financeiro.view') ? [{ label: 'Financeiro', sub: 'Recebíveis e comissões', icon: 'analytics' as IconName, tone: 'sand' as TileTone, to: '/finance' }] : []),
  ];
  /* Próxima ação só de dado real: lead esquecido > chat não lido. Sem sinal,
     sem card — nada de urgência inventada. */
  const nextAction = staleCount && staleCount > 0
    ? {
        title: `${staleCount} ${staleCount === 1 ? 'lead sem retorno' : 'leads sem retorno'} há mais de 7 dias`,
        text: 'Retome o contato antes que esfrie de vez.',
        cta: 'Ver contatos',
        to: '/contacts',
        icon: 'users' as IconName,
        tone: 'amber' as TileTone,
      }
    : inboxUnread && inboxUnread > 0
      ? {
          title: `${inboxUnread} ${inboxUnread === 1 ? 'conversa não lida' : 'conversas não lidas'}`,
          text: 'Responda enquanto a conversa está quente.',
          cta: 'Abrir chat',
          to: '/inbox',
          icon: 'chat' as IconName,
          tone: 'green' as TileTone,
        }
      : null;

  return (
    <div className="dashboard-page">
      <section className="dash-hero">
        <div className="dash-hero-main">
          <span className="avatar dash-hero-avatar" style={{ backgroundColor: user?.color }} aria-hidden="true">{user?.initials}</span>
          <div className="dash-hero-copy">
            <h2 className="dash-hero-title">Olá, {user?.name.split(' ')[0]}</h2>
            <p className="dash-hero-sub">{formatNumber(data.totalDeals)} {data.totalDeals === 1 ? 'negócio registrado' : 'negócios registrados'} · {scopeLabel}</p>
          </div>
        </div>
        <div className="dash-hero-kpi">
          <span className="dash-hero-kpi-label">Receita no período</span>
          <strong className="dash-hero-kpi-value">{formatCurrency(data.metrics.revenueCents)}</strong>
          <button type="button" className="dash-hero-refresh" onClick={reload} disabled={loading}><Icon name="refresh" size={14} />{loading ? 'Atualizando…' : 'Atualizar'}</button>
        </div>
      </section>
      <nav className="dash-quick" aria-label="Ações rápidas">
        {quickActions.map((action) => (
          <Link key={action.label} to={action.to} className="dash-quick-item" data-testid={`dash-quick-${action.label.toLowerCase().replace(/\s+/g, '-')}`}>
            <IconTile icon={action.icon} tone={action.tone} size={42} />
            <span>{action.label}</span>
            {action.badge && <span className="dash-quick-badge" aria-label={`${action.badge} não lidas`}>{action.badge}</span>}
          </Link>
        ))}
      </nav>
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
          <section className="dash-shortcuts-section" aria-labelledby="dash-shortcuts-title">
            <h2 id="dash-shortcuts-title" className="dash-section-title">Atalhos</h2>
            <div className="dash-shortcuts">
              {shortcuts.map((item) => (
                <Link key={item.label} to={item.to} className="dash-shortcut">
                  <IconTile icon={item.icon} tone={item.tone} size={44} />
                  <span className="dash-shortcut-copy"><strong>{item.label}</strong><small>{item.sub}</small></span>
                  <Icon name="chevron-right" size={16} />
                </Link>
              ))}
            </div>
          </section>
          {nextAction && (
            <section className="dash-next" aria-label="Próxima ação">
              <IconTile icon={nextAction.icon} tone={nextAction.tone} size={48} />
              <div className="dash-next-copy">
                <strong>{nextAction.title}</strong>
                <p>{nextAction.text}</p>
              </div>
              <Link className="button button-primary button-pill dash-next-cta" to={nextAction.to}>{nextAction.cta}<Icon name="arrow-right" size={15} /></Link>
            </section>
          )}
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
