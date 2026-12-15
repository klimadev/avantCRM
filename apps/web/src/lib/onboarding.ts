import type { OnboardingProgressDto, Permission, UserDto } from '@avantcrm/contracts';
import { canAccessDevRoute } from './dev-routes';

export type OnboardingStepKey =
  | 'funnel'
  | 'contact'
  | 'deal'
  | 'dealMoved'
  | 'team'
  | 'whatsapp'
  | 'campaign'
  | 'inbox';

export interface OnboardingStepDefinition {
  key: OnboardingStepKey;
  /** Título imperativo curto (o que fazer). */
  title: string;
  /** Para que serve, em até 2 linhas. */
  purpose: string;
  /** O próximo passo concreto, agora. */
  now: string;
  ctaLabel: string;
  to: string;
  group: 'core' | 'expansion';
  /** Permissão exigida para o CTA não virar beco sem saída; undefined = sem exigência. */
  requires?: Permission;
  done: (progress: OnboardingProgressDto) => boolean;
}

export interface OnboardingStep extends OnboardingStepDefinition {
  isDone: boolean;
}

export interface OnboardingPlan {
  /** Passos visíveis nesta conta (permissão/dev-route ok), na ordem do caminho crítico. */
  steps: OnboardingStep[];
  /** Primeiro passo incompleto visível (uma única ação primária). */
  next: OnboardingStep | null;
  coreDone: number;
  coreTotal: number;
}

const stepDefinitions: OnboardingStepDefinition[] = [
  {
    key: 'funnel',
    title: 'Crie o primeiro funil',
    purpose: 'É o caminho por onde cada negócio anda de etapa até fechar. Sem funil, não há pipeline para negociar.',
    now: 'Agora crie um funil com nome e cor — as etapas vêm depois, quando você configurar.',
    ctaLabel: 'Criar funil',
    to: '/funnel?configure=true',
    group: 'core',
    requires: 'vendas.funnels',
    done: (p) => p.hasFunnel,
  },
  {
    key: 'contact',
    title: 'Cadastre o primeiro contato',
    purpose: 'É com quem você negocia: todo negócio nasce vinculado a uma pessoa.',
    now: 'Agora cadastre um cliente só para testar o fluxo: nome e telefone bastam.',
    ctaLabel: 'Cadastrar contato',
    to: '/contacts?create=contact',
    group: 'core',
    requires: 'vendas.create',
    done: (p) => p.hasContact,
  },
  {
    key: 'deal',
    title: 'Crie o primeiro negócio',
    purpose: 'É a negociação em andamento, dentro do funil. É o que aparece no seu pipeline.',
    now: 'Agora crie um negócio para esse contato no funil — ele já nasce na primeira etapa.',
    ctaLabel: 'Criar negócio',
    to: '/funnel?create=true',
    group: 'core',
    requires: 'vendas.create',
    done: (p) => p.hasDeal,
  },
  {
    key: 'dealMoved',
    title: 'Mova o negócio de etapa',
    purpose: 'Praticar o fluxo real: arrastar entre etapas é como o pipeline anda.',
    now: 'Agora abra o negócio e mova para a próxima etapa. Se uma etapa exigir algo, o avanço é bloqueado até você cumprir — é a guarda trabalhando.',
    ctaLabel: 'Mover no funil',
    to: '/funnel',
    group: 'core',
    requires: 'vendas.create',
    done: (p) => p.hasDealMoved,
  },
  {
    key: 'team',
    title: 'Convide a equipe',
    purpose: 'Distribuir carteira e tarefas só funciona com mais gente dentro.',
    now: 'Agora envie o primeiro convite — leva menos de um minuto.',
    ctaLabel: 'Convidar membro',
    to: '/team?invite=true',
    group: 'core',
    requires: 'equipe.manage',
    done: (p) => p.teamInvited,
  },
  {
    key: 'whatsapp',
    title: 'Conecte um WhatsApp',
    purpose: 'Sem número conectado não há campanha nem conversa pela Caixa de Entrada.',
    now: 'Agora conecte o número pelo QR code — é o que destrava o resto.',
    ctaLabel: 'Conectar WhatsApp',
    to: '/conexoes',
    group: 'expansion',
    requires: 'campaigns.manage',
    done: (p) => p.whatsappConnected,
  },
  {
    key: 'campaign',
    title: 'Envie a primeira campanha',
    purpose: 'Mensagem em massa para a base, com limite diário e variantes.',
    now: 'Agora crie uma campanha pequena para um contato — o envio real vem depois que você revisar.',
    ctaLabel: 'Criar campanha',
    to: '/campanhas',
    group: 'expansion',
    requires: 'campaigns.manage',
    done: (p) => p.hasCampaign,
  },
  {
    key: 'inbox',
    title: 'Responda pela Caixa de Entrada',
    purpose: 'Conversas do WhatsApp num lugar só, sem trocar de aba.',
    now: 'Agora abra a Caixa de Entrada e responda a primeira conversa.',
    ctaLabel: 'Abrir Caixa de Entrada',
    to: '/inbox',
    group: 'expansion',
    requires: 'campaigns.view',
    done: (p) => p.hasInboxReply,
  },
];

/* Regra dos passos de expansão (5/6): só aparecem quando a rota está liberada para este
   usuário (dev-route) E a permissão do CTA existe. Sem conexão, campanha/inbox ficam
   como dependentes visíveis com o motivo (nunca CTA morto): o caminho mostra o que falta. */
export function buildOnboardingPlan(progress: OnboardingProgressDto, user: UserDto | null): OnboardingPlan {
  const permissions = user?.role.permissions ?? [];
  const steps = stepDefinitions
    .filter((step) => {
      if (!user) return false;
      if (step.requires && !permissions.includes(step.requires)) return false;
      if (!canAccessDevRoute(step.to.split('?')[0] ?? step.to, user.email)) return false;
      return true;
    })
    .map((step) => ({ ...step, isDone: step.done(progress) }));
  const core = steps.filter((step) => step.group === 'core');
  return {
    steps,
    next: steps.find((step) => !step.isDone) ?? null,
    coreDone: core.filter((step) => step.isDone).length,
    coreTotal: core.length,
  };
}
