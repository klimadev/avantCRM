import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { OnboardingProgressDto, UserDto } from '@avantcrm/contracts';
import { Icon } from '../Icon';
import { buildOnboardingPlan, type OnboardingPlan, type OnboardingStep } from '../../lib/onboarding';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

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
    <section data-testid="dashboard-onboarding" aria-label="Guia de configuração" className="rounded-xl border border-border bg-card p-4 shadow-sm animate-in fade-in slide-in-from-top-4 duration-300">
      <header className="flex items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-sm font-semibold text-ink-950">{title}</h2>
          <p className="text-[11px] text-muted-foreground leading-none" aria-live="polite">
            {`${coreDone} de ${coreTotal} do caminho principal`}
          </p>
        </div>
        <button
          type="button"
          className="p-2 rounded-md text-muted-foreground hover:text-ink-950 hover:bg-accent transition-colors"
          data-testid="onboarding-dismiss"
          aria-label="Ocultar por agora"
          title="Ocultar por agora"
          onClick={dismiss}
        >
          <Icon name="close" size={15} />
        </button>
      </header>
      {/* Barra fina do núcleo: progresso, não pontuação. */}
      <Card className="mt-4 border border-border bg-background">
        <CardContent className="p-3 pt-1">
          <Progress value={progressPercent} className="h-1.5" />
        </CardContent>
        <CardFooter className="flex items-center justify-between px-3 pb-2 text-[11px]">
          <span className="font-semibold text-ink-950">{progressPercent}%</span>
        </CardFooter>
      </Card>
      <div data-testid={`onboarding-next:${next.key}`} className="mt-4 flex items-start gap-3">
        <span className="shrink-0 h-4 w-0.5 rounded-full bg-border" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-medium text-muted-foreground leading-none">
            <span className="mr-1.5 text-xs">{steps.indexOf(next) + 1}</span>
            {isExpansionNext ? ' Próximo passo · quando quiser expandir' : ' Próximo passo'}
          </p>
          <h3 className="text-sm font-semibold text-ink-950 leading-none">{next.title}</h3>
          <p className="text-[11px] text-muted-foreground">{next.purpose}</p>
          <p className="text-[11px] text-muted-foreground">{next.now}</p>
          <div className="mt-2 flex items-center gap-2">
            <Button asChild data-testid={`onboarding-cta:${next.key}`} size="sm" className="h-9 px-3">
              <Link to={next.to}>{next.ctaLabel}</Link>
            </Button>
            {hiddenCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="onboarding-toggle"
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? 'Recolher' : 'Ver tudo'}
                <Icon name="chevron-down" size={14} className="ml-1" />
              </Button>
            )}
          </div>
        </div>
      </div>
      {expanded && (
        <ul id={listId} data-testid="onboarding-list" className="mt-3 space-y-2">
          {visibleRest.map((step) => (
            <li
              key={step.key}
              className={`rounded-lg p-3 border ${step.isDone ? 'is-done bg-success/10 border-success/20' : 'border-border/50 bg-accent/40 hover:bg-accent/50 transition-colors'}`}
              data-testid={`onboarding-item:${step.key}`}
            >
              <span data-testid={`onboarding-checkbox:${step.key}`} aria-hidden="true" className="shrink-0 h-5 w-5 rounded border border-border flex items-center justify-center text-[11px] font-semibold leading-none">
                {step.isDone && <Icon name="check" size={13} className="text-success" />}
              </span>
              <span className="ml-2 min-w-0">
                <p className="text-sm font-medium text-ink-950 leading-none">
                  {step.title}
                  {step.isDone && <span className="sr-only ml-1">(concluído)</span>}
                  {!step.isDone && step.group === 'expansion' && blockedByConnection(step, plan) && (
                    <span className="text-[11px] text-muted-foreground ml-1"> — conecte um WhatsApp primeiro</span>
                  )}
                </p>
                {!step.isDone && !blockedByConnection(step, plan) && (
                  <Link data-testid={`onboarding-action:${step.key}`} to={step.to} className="text-xs text-primary underline-offset-4 hover:underline">
                    {step.ctaLabel}<Icon name="arrow-right" size={12} className="ml-1" />
                  </Link>
                )}
              </span>
            </li>
            ))}
        </ul>
      )}
    </section>
  );
}

function blockedByConnection(step: OnboardingStep, plan: OnboardingPlan): boolean {
  const whatsappStep = plan.steps.find((candidate) => candidate.key === 'whatsapp');
  return (
    !step.isDone &&
    step.group === 'expansion' &&
    step.key !== 'whatsapp' &&
    whatsappStep !== undefined &&
    !whatsappStep.isDone
  );
}

/* Skeleton do tamanho do card: sem layout shift enquanto o progresso carrega. */
export function DashboardOnboardingSkeleton() {
  return (
    <section role="status" aria-live="polite" aria-label="Carregando guia de configuração" data-testid="dashboard-onboarding-skeleton" className="rounded-xl border border-border bg-card p-4 shadow-sm animate-pulse">
      <span className="sr-only">Carregando guia de configuração…</span>
      <div className="h-4 w-1/3 rounded bg-muted" />
      <div className="mt-3 h-1.5 w-full rounded-full bg-muted" />
      <div className="mt-4 h-10 w-3/4 rounded-lg bg-muted" />
      <div className="mt-3 h-10 w-full rounded-lg bg-muted" />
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
