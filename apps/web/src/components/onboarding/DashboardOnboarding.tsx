import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { OnboardingProgressDto, UserDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { buildOnboardingPlan, type OnboardingPlan, type OnboardingStep } from '../../lib/onboarding';

/* Guia dinâmico do Dashboard: sequência ordenada pelo caminho crítico, conclusão
   derivada dos dados reais (progress do servidor). Anti-modal: é painel no Dashboard,
   nunca tour preso. Intenção por elemento: ver design-spec.md §"Onboarding do Dashboard". */
export function DashboardOnboarding({
  progress,
  user,
  loading = false,
}: {
  progress: OnboardingProgressDto | null;
  user: UserDto | null;
  loading?: boolean;
}) {
  const plan = progress && user ? buildOnboardingPlan(progress, user) : null;
  const storageKey = user?.id ? `avantcrm:onboarding:${user.id}` : null;
  const [dismissed, setDismissed] = useState(() => readDismissed(storageKey));
  const [expanded, setExpanded] = useState(false);
  const listId = useId();

  if (loading) return <DashboardOnboardingSkeleton />;
  // Erro da fonte de progresso: o card some em silêncio (Dashboard não quebra pelo onboarding).
  if (!plan || !plan.next) return null;
  if (dismissed) return null;

  const { next, steps, coreDone, coreTotal } = plan;
  const isExpansionNext = next.group === 'expansion';
  const title = coreDone === 0 && !isExpansionNext ? 'Comece por aqui' : 'Continue configurando';
  const visibleRest = expanded ? steps.filter((step) => step.key !== next.key) : [];
  const hiddenCount = steps.filter((step) => step.key !== next.key).length - visibleRest.length;
  const progressPercent = coreTotal > 0 ? Math.round((coreDone / coreTotal) * 100) : 0;

  const dismiss = () => {
    setDismissed(true);
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ dismissed: true }));
    } catch {
      /* sem storage disponível: só oculta nesta sessão */
    }
  };

  return (
    <section className="dashboard-onboarding" data-testid="dashboard-onboarding" aria-label="Guia de configuração">
      {/* Intenção: uma única ação primária (o próximo passo). O título muda de Comece
          para Continue conforme o saldo — veterano parcial não recomeça do zero. */}
      <header className="dashboard-onboarding-header">
        <div>
          <h2>{title}</h2>
          <p className="dashboard-onboarding-count" aria-live="polite">
            {`${coreDone} de ${coreTotal} do caminho principal`}
          </p>
        </div>
        <button
          type="button"
          className="icon-button dashboard-onboarding-dismiss"
          data-testid="onboarding-dismiss"
          aria-label="Ocultar por agora"
          title="Ocultar por agora"
          onClick={dismiss}
        >
          <Icon name="close" size={15} />
        </button>
      </header>
      {/* Barra fina do núcleo: progresso, não pontuação. */}
      <div className="dashboard-onboarding-progress" role="progressbar" aria-valuenow={coreDone} aria-valuemin={0} aria-valuemax={coreTotal} aria-label="Progresso do caminho principal">
        <span style={{ transform: `scaleX(${progressPercent / 100})` }} />
      </div>
      <div className="dashboard-onboarding-next" data-testid={`onboarding-next:${next.key}`}>
        <span className="dashboard-onboarding-rail" aria-hidden="true" />
        <div className="dashboard-onboarding-next-copy">
          <p className="dashboard-onboarding-step-label">
            <span className="dashboard-onboarding-step-number" aria-hidden="true">{steps.indexOf(next) + 1}</span>
            {isExpansionNext ? ' Próximo passo · quando quiser expandir' : ' Próximo passo'}
          </p>
          <h3>{next.title}</h3>
          <p className="dashboard-onboarding-purpose">{next.purpose}</p>
          <p className="dashboard-onboarding-now">{next.now}</p>
          <div className="dashboard-onboarding-actions">
            <Link className="button button-primary" data-testid={`onboarding-cta:${next.key}`} to={next.to}>{next.ctaLabel}</Link>
            {hiddenCount > 0 && (
              <button
                type="button"
                className="button button-secondary button-compact"
                data-testid="onboarding-toggle"
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? 'Recolher' : 'Ver tudo'}
                <Icon name="chevron-down" size={14} />
              </button>
            )}
          </div>
        </div>
      </div>
      {expanded && (
        <ul className="dashboard-onboarding-list" id={listId} data-testid="onboarding-list">
          {visibleRest.map((step) => (
            <OnboardingListItem key={step.key} step={step} plan={plan} />
          ))}
        </ul>
      )}
    </section>
  );
}

/* Lista compacta: concluídos com check (prova do que já foi feito), pendentes seguintes
   atenuados mas visíveis. Dependente de conexão sem conexão = item visível com motivo,
   sem CTA (nunca ação morta). */
function OnboardingListItem({ step, plan }: { step: OnboardingStep; plan: OnboardingPlan }) {
  const whatsappStep = plan.steps.find((candidate) => candidate.key === 'whatsapp');
  const blockedByConnection =
    !step.isDone &&
    step.group === 'expansion' &&
    step.key !== 'whatsapp' &&
    whatsappStep !== undefined &&
    !whatsappStep.isDone;
  return (
    <li className={`dashboard-onboarding-item${step.isDone ? ' is-done' : ''}`} data-testid={`onboarding-item:${step.key}`}>
      <span className="dashboard-onboarding-check" data-testid={`onboarding-checkbox:${step.key}`} aria-hidden="true">
        {step.isDone && <Icon name="check" size={13} />}
      </span>
      <span className="dashboard-onboarding-item-label">
        {step.title}
        {step.isDone && <span className="sr-only"> (concluído)</span>}
        {!step.isDone && step.group === 'expansion' && blockedByConnection && (
          <span className="dashboard-onboarding-item-reason"> — conecte um WhatsApp primeiro</span>
        )}
      </span>
      {!step.isDone && !blockedByConnection && (
        <Link className="dashboard-onboarding-item-action" data-testid={`onboarding-action:${step.key}`} to={step.to}>
          {step.ctaLabel}<Icon name="arrow-right" size={12} />
        </Link>
      )}
    </li>
  );
}

/* Skeleton do tamanho do card: sem layout shift enquanto o progresso carrega. */
export function DashboardOnboardingSkeleton() {
  return (
    <section className="dashboard-onboarding dashboard-onboarding-skeleton" role="status" aria-live="polite" aria-label="Carregando guia de configuração" data-testid="dashboard-onboarding-skeleton">
      <span className="sr-only">Carregando guia de configuração…</span>
      <div className="skeleton-heading shimmer" />
      <div className="dashboard-onboarding-skeleton-bar shimmer" />
      <div className="dashboard-onboarding-skeleton-next shimmer" />
      <div className="dashboard-onboarding-skeleton-row shimmer" />
    </section>
  );
}

function readDismissed(storageKey: string | null): boolean {
  if (!storageKey) return false;
  try {
    return (JSON.parse(localStorage.getItem(storageKey) ?? 'null') as { dismissed?: boolean } | null)?.dismissed ?? false;
  } catch {
    return false;
  }
}
