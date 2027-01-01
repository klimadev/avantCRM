import { z } from 'zod';
import ptBRLocale from 'zod/v4/locales/pt-BR.js';

/** Mensagens do zod em pt-BR (compartilhadas front/back via contracts).
 *  Sem isto, o cliente recebia "Too big: expected string..." do default EN. */
z.config(typeof ptBRLocale === 'function' ? ptBRLocale() : ptBRLocale);

/** Tradução única de issue → mensagem amigável pt-BR por campo/problema.
 *  Usada pelo pipe (back) e pelo formulário (front): uma regra, um texto. */
export function friendlyIssueMessage(issue: { code: string; path: (string | number)[]; message: string; maximum?: number; minimum?: number }): string {
  const field = String(issue.path[issue.path.length - 1] ?? '');
  const label: Record<string, string> = {
    name: 'Nome', roleTitle: 'Cargo', email: 'E-mail', phone: 'Telefone',
    document: 'Documento', companyPjId: 'Empresa', ownerId: 'Responsável',
    type: 'Tipo', origin: 'Origem', title: 'Título', valueCents: 'Valor',
    scheduledDate: 'Data', stageId: 'Etapa',
    windowStartHour: 'Hora de início da janela', windowEndHour: 'Hora de fim da janela',
    startsAt: 'Início agendado', messageVariants: 'Mensagem', aiAgentId: 'Agente de IA',
    replyAiAgentId: 'Agente de IA (respostas)', aiBriefing: 'Objetivo da mensagem',
    sendMode: 'Modo de mensagem', reviewMode: 'Revisão', connectionId: 'Conexão',
    timezone: 'Fuso horário', phoneColumn: 'Coluna de telefone', dailyLimit: 'Limite diário',
    sourceType: 'Origem', amountCents: 'Valor', category: 'Categoria', notes: 'Observações',
    modality: 'Modalidade', frequency: 'Frequência', installmentsTotal: 'Parcelas',
  };
  const name = label[field] ?? 'Campo';
  switch (issue.code) {
    case 'too_big': return issue.code === 'too_big' && field === 'phone' ? 'Telefone muito longo (máx. 15 dígitos com DDD).' : `${name} muito longo.`;
    case 'too_small': return `${name}: informe ao menos ${issue.minimum ?? 1} caractere(s).`;
    case 'invalid_format': return field === 'document' ? 'Documento inválido: confira CPF/CNPJ completo.' : field === 'email' ? 'E-mail inválido.' : `${name} inválido.`;
    case 'invalid_type': return `${name} é obrigatório.`;
    case 'invalid_value': return field === 'document' ? 'Documento inválido: confira CPF/CNPJ completo.' : `${name} inválido.`;
    case 'custom': return issue.message && /[À-ÿ]/.test(issue.message) && !/expected string/i.test(issue.message) ? issue.message : `${name} inválido.`;
    default: return /expected string|too (big|small)/i.test(issue.message) ? `${name} inválido.` : issue.message;
  }
}

export interface ValidationIssueDto { path: string; message: string }

/** safeParse → mapa campo→mensagem pt-BR. Mesma função nos dois lados. */
export function validateWithSchema<T>(schema: z.ZodType<T>, value: unknown): { data: T } | { fieldErrors: Record<string, string>; message: string } {
  const result = schema.safeParse(value);
  if (result.success) return { data: result.data };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.map(String).join('.') || '_root';
    if (!(key in fieldErrors)) fieldErrors[key] = friendlyIssueMessage(issue as never);
  }
  const first = result.error.issues[0];
  return { fieldErrors, message: first ? friendlyIssueMessage(first as never) : 'Dados inválidos. Confira os campos.' };
}

export const dataScopes = ['ALL', 'TEAM', 'OWN'] as const;
export const dealStatuses = ['OPEN', 'WON', 'LOST', 'ARCHIVED'] as const;
export const dealChannels = ['Direto', 'Indicação', 'Orgânico', 'Outbound', 'Parceiro', 'Evento'] as const;
export const financialStatuses = ['NOVO', 'MORNO', 'EM ANÁLISE', 'QUENTE', 'FATURADO'] as const;
export const permissions = [
  'vendas.create',
  'vendas.archive',
  'vendas.funnels',
  'vendas.exportCsv',
  'campaigns.view',
  'campaigns.manage',
  'ia.manage',
  'ia.use',
  'tarefas.self',
  'tarefas.manage',
  'financeiro.view',
  'equipe.view',
  'equipe.manage',
  'tenant.billing',
  'tenant.roles',
] as const;

export const taskPriorities = ['Alta', 'Média', 'Baixa'] as const;
export const taskGroups = ['Em Execução Hoje', 'Liderança e SLA', 'Backlog da Semana'] as const;
export const platformTenantStatuses = ['EM DIA', 'TRIAL', 'ATRASADO'] as const;
export const invoiceStatuses = ['PAGA', 'PENDENTE', 'ATRASADA'] as const;
export const inviteKinds = ['INTERNAL', 'COMPANY'] as const;
export const plans = ['Starter', 'Enterprise'] as const;
export const planSchema = z.enum(plans, { message: 'Plano inválido. Informe um plano válido.' });
/** Limites de recurso e carência padrão de cada plano (fonte única: cadastro,
 *  convites e setup leem daqui em vez de repetir números soltos). */
export const planDefaults: Record<(typeof plans)[number], {
  maxUsers: number;
  maxDeals: number;
  maxFunnels: number;
  maxApiCalls: number;
}> = {
  Starter: { maxUsers: 5, maxDeals: 50, maxFunnels: 2, maxApiCalls: 50_000 },
  Enterprise: { maxUsers: 25, maxDeals: 500, maxFunnels: 5, maxApiCalls: 50_000 },
};
export const defaultTrialDays = 14;
/** Estrutura inicial do "Funil padrão" criado sob demanda pelos drawers de
 *  negócio/funil (nome, cor e etapas compartilhados — sem cópias soltas). */
export const defaultFunnel = {
  name: 'Funil padrão',
  color: '#FF6A2B',
  stages: ['Prospecção', 'Diagnóstico', 'Proposta Enviada', 'Fechamento'],
} as const;
export const memberStatuses = ['Online', 'Ativo', 'Em tarefa', 'Inativo'] as const;

export type DataScope = (typeof dataScopes)[number];
export type TaskPriority = (typeof taskPriorities)[number];
export type TaskGroup = (typeof taskGroups)[number];
export type PlatformTenantStatus = (typeof platformTenantStatuses)[number];
export type InvoiceStatus = (typeof invoiceStatuses)[number];
export type InviteKind = (typeof inviteKinds)[number];
export type Plan = z.infer<typeof planSchema>;
export const isPlan = (value: string | null | undefined): value is Plan =>
  value != null && (plans as readonly string[]).includes(value);
export type MemberStatus = (typeof memberStatuses)[number];
export type DealStatus = (typeof dealStatuses)[number];
export type DealChannel = (typeof dealChannels)[number];
/** Origem comercial do contato (coluna `contacts.origin`). O protótipo Noite
 *  expõe Origem no detalhe, no expandido e no filtro; `Direto` é o default
 *  histórico dos deals e o fallback quando nada foi informado. */
export const contactOrigins = ['Direto', 'Indicação', 'Orgânico', 'Outbound', 'Parceiro', 'Evento', 'Site', 'Prospecção', 'Marketplace', 'Teste'] as const;
export type ContactOrigin = (typeof contactOrigins)[number];
/** Canal do último toque real (derivado de `contact_touches`, nunca mock). */
export const touchChannels = ['WhatsApp', 'Ligação', 'E-mail', 'Nota', 'Tarefa'] as const;
export type TouchChannel = (typeof touchChannels)[number];
export type FinancialStatus = (typeof financialStatuses)[number];
export type Permission = (typeof permissions)[number];

export const rolePresets = ['OWNER', 'SALES_MANAGER', 'SELLER_SDR'] as const;
export const rolePresetSchema = z.enum(rolePresets);
export type RolePreset = z.infer<typeof rolePresetSchema>;

export const dataScopeMetadataSchema = z.object({
  label: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1).max(240),
  defaultLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});
export type DataScopeMetadata = z.infer<typeof dataScopeMetadataSchema>;

export const dataScopeMetadata = {
  ALL: {
    label: 'Toda a organização',
    description: 'Acessa dados de todas as equipes do tenant.',
    defaultLevel: 3,
  },
  TEAM: {
    label: 'Própria equipe',
    description: 'Acessa dados próprios e da equipe sob sua gestão.',
    defaultLevel: 2,
  },
  OWN: {
    label: 'Próprios registros',
    description: 'Acessa somente os registros atribuídos ao próprio usuário.',
    defaultLevel: 1,
  },
} satisfies Record<DataScope, DataScopeMetadata>;

export const rolePresetMetadataSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().min(1).max(240),
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  dataScope: z.enum(dataScopes),
  permissions: z.array(z.enum(permissions)).min(1),
  system: z.boolean(),
  immutable: z.boolean(),
});
export type RolePresetMetadata = z.infer<typeof rolePresetMetadataSchema>;

export const rolePresetMetadata = {
  OWNER: {
    name: 'Dono',
    description: 'Acesso total ao tenant, incluindo cobrança e cargos.',
    level: 4,
    dataScope: 'ALL',
    permissions: [...permissions],
    system: true,
    immutable: true,
  },
  SALES_MANAGER: {
    name: 'Gerente Comercial',
    description: 'Gerencia negócios, tarefas e equipe; visualiza financeiro e dashboard, sem cobrança ou administração de cargos.',
    level: 2,
    dataScope: 'TEAM',
    permissions: [
      'vendas.create',
      'vendas.archive',
      'vendas.funnels',
      'campaigns.view',
      'campaigns.manage',
      'ia.manage',
      'ia.use',
      'tarefas.self',
      'tarefas.manage',
      'financeiro.view',
      'equipe.view',
      'equipe.manage',
    ],
    system: false,
    immutable: false,
  },
  SELLER_SDR: {
    name: 'Vendedor / SDR',
    description: 'Cria e edita os próprios negócios e tarefas.',
    level: 1,
    dataScope: 'OWN',
    permissions: ['vendas.create', 'tarefas.self', 'campaigns.view', 'ia.use'],
    system: false,
    immutable: false,
  },
} satisfies Record<RolePreset, RolePresetMetadata>;

export interface RoleDto {
  id: string;
  name: string;
  level: 1 | 2 | 3 | 4;
  dataScope: DataScope;
  permissions: Permission[];
}

export interface UserDto {
  id: string;
  tenantId: string;
  homeTenantId: string;
  impersonatedTenantId: string | null;
  teamId: string;
  email: string;
  name: string;
  initials: string;
  color: string;
  isSuperAdmin: boolean;
  role: RoleDto;
}
export interface CompanyDto {
  id: string;
  razao: string;
  documentType: DocumentType;
  cnpj: string | null;
  cpf: string | null;
  segment: string;
}

export interface CnpjIntegrationDto {
  razaoSocial: string;
  nomeFantasia: string;
  cnaePrincipal: { codigo: string; descricao: string };
  segmento: string;
  situacaoCadastral: string;
}

export interface ContactDto {
  id: string;
  name: string;
  roleTitle: string;
  email: string;
  phone: string;
  type: 'Lead' | 'Cliente';
  /** Origem comercial (`contacts.origin`); 'Direto' quando nunca informada. */
  origin: ContactOrigin | string;
  /** Contato criado pelo chat de teste da IA (origem 'Teste'): nunca confundir com lead real. */
  isTest?: boolean;
  ownerId: string;
  ownerName: string | null;
  documentType: DocumentType | null;
  cnpj: string | null;
  cpf: string | null;
  companyPjId: string | null;
  company: CompanyDto | null;
  /** Último toque real registrado (null = nunca houve). Alimenta a coluna
   *  ÚLTIMO, a view "Sem retorno há 7d" e o HISTÓRICO do detalhe. */
  lastTouch: { at: string; channel: TouchChannel | string; summary: string } | null;
  /** Próximo follow-up aberto derivado das tarefas dos negócios do contato
   *  (null = sem tarefa pendente). Alimenta a coluna FOLLOW-UP. */
  nextFollowUp: { date: string; title: string } | null;
}

export interface ChecklistItemDto {
  key: string;
  label: string;
  done: boolean;
}

export interface StageDto {
  id: string;
  name: string;
  position: number;
  reqs: string[];
}

export interface FunnelDto {
  id: string;
  name: string;
  dot: string;
  stages: StageDto[];
  openDeals: number;
}

export interface DealHistoryDto {
  id: string;
  at: string;
  actor: string;
  actorRole: string;
  type: 'CREATE' | 'STAGE' | 'CHECKLIST' | 'NOTE' | 'FINANCE' | 'VALUE' | 'PRODUCT' | 'EDIT' | 'GUARD_BLOCK' | 'OUTCOME';
  summary: string;
  detail: string;
}

export interface DealDto {
  id: string;
  funnelId: string;
  stageId: string;
  /** Nome da etapa atual (resolvido no servidor a partir de `stages`). */
  stageName: string;
  title: string;
  contactId: string;
  contact: ContactDto;
  valueCents: number;
  ownerId: string;
  ownerName: string;
  stalledDays: number;
  finStatus: FinancialStatus;
  status: DealStatus;
  checklist: ChecklistItemDto[];
  history: DealHistoryDto[];
  notes: DealNoteDto[];
  products: DealProductDto[];
}

/* Progresso do onboarding derivado dos dados reais da conta (GET /api/onboarding/progress).
   Cada predicado é escopado por tenant + escopo do ator (ALL/TEAM/OWN) no servidor;
   o cliente não decide conclusão — só exibe. */
export interface OnboardingProgressDto {
  hasFunnel: boolean;
  hasContact: boolean;
  hasDeal: boolean;
  hasDealMoved: boolean;
  teamInvited: boolean;
  whatsappConnected: boolean;
  hasCampaign: boolean;
  hasInboxReply: boolean;
}

export interface DashboardDto {
  metrics: {
    activeSalesCents: number;
    revenueCents: number;
    productsSold: number;
    conversionRate: number;
  };
  monthly: Array<{ month: string; revenueCents: number; conversionRate: number }>;
  score: number;
  maxScore: number;
  totalDeals: number;
  channels: Array<{ name: string; value: number; percentage: number }>;
}

export interface TaskSubtaskDto {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskAssigneeDto {
  id: string;
  name: string;
  initials: string;
  color: string;
}

export interface TaskDto {
  id: string;
  title: string;
  notes: string;
  priority: TaskPriority;
  assigneeId: string;
  assigneeName: string;
  assigneeInitials: string;
  assigneeColor: string;
  dealId: string | null;
  dealTitle: string | null;
  group: TaskGroup;
  scheduledDate: string;
  startHour: number;
  durationHours: number;
  elapsedSeconds: number;
  runningSince: string | null;
  done: boolean;
  subtasks: TaskSubtaskDto[];
  createdAt: string;
}

/** Usuário humano ou usuário-sombra da IA (sem login). Ausente = legado/humano. */
export type UserKind = 'human' | 'ai';

export interface MemberDto {
  id: string;
  kind?: UserKind;
  name: string;
  email: string;
  initials: string;
  color: string;
  roleId: string;
  roleName: string;
  level: 1 | 2 | 3 | 4;
  dataScope: DataScope;
  teamId: string;
  teamName: string;
  managerId: string | null;
  managerName: string | null;
  status: MemberStatus;
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  openDeals: number;
  openTasks: number;
  pipelineCents: number;
  trackedSeconds: number;
}

export interface TeamDto {
  id: string;
  name: string;
  desc: string;
  color: string;
  managerId: string | null;
  managerName: string | null;
  members: MemberDto[];
}

export interface TeamLoadDto {
  weekdays: string[];
  slots: string[];
  values: number[][];
}

export interface InviteDto {
  id: string;
  kind: InviteKind;
  token: string;
  email: string | null;
  roleName: string | null;
  teamName: string | null;
  plan: string | null;
  maxUsers: number | null;
  maxDeals: number | null;
  maxFunnels: number | null;
  trialDays: number | null;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  status: 'ATIVO' | 'ACEITO' | 'EXPIRADO';
}

export interface InvitePreviewDto {
  kind: InviteKind;
  email: string | null;
  companyName: string | null;
  tenantName: string | null;
  roleName: string | null;
  teamName: string | null;
  plan: string | null;
  maxUsers: number | null;
  maxDeals: number | null;
  maxFunnels: number | null;
  trialDays: number | null;
  expiresAt: string;
}

export interface InviteValidationDto {
  /** E-mail mascarado; o endereço completo permanece associado ao token no servidor. */
  email: string | null;
  organizationName: string;
  roleName: string;
}


export interface ProductDto {
  id: string;
  name: string;
  priceCents: number;
  active: boolean;
}

export interface DealProductDto {
  id: string;
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
}

export interface DealNoteDto {
  id: string;
  at: string;
  author: string;
  text: string;
}

export interface ContactProfileDto {
  contact: ContactDto;
  deals: DealDto[];
  totalCents: number;
}
/**
 * Workspace de lead: agrega dados existentes do perfil do contato,
 * campanhas/destinatários, enriquecimento e sinais, sem inventar campos.
 * Toda informação vem de tabelas existentes (contacts, companies, deals,
 * contactTouches, campaignRecipients, campaignEvents).
 */
export interface ContactWorkspaceDto {
  contact: ContactDto;
  profile: ContactProfileDto;
  /** Campanhas nas quais o contato é destinatário (dados do destinatário). */
  recipients: ContactCampaignRecipientDto[];
  /** Eventos de campanha associados aos destinatários do contato. */
  events: ContactCampaignEventDto[];
  /** Sinais comerciais derivados de dados existentes (não mock). */
  signals: ContactSignalDto[];
  /** Estado de enriquecimento do lead (dados adicionais disponíveis). */
  enrichment: ContactEnrichmentDto[];
  /** Contatos associados à mesma empresa (excluindo o próprio lead). */
  associatedContacts: ContactDto[];
  /** Notas reais registradas no contato (toques com canal 'Nota'). */
  notes: ContactNoteDto[];
}

export interface ContactNoteDto {
  id: string;
  text: string;
  at: string;
}

export interface ContactCampaignRecipientDto {
  campaignId: string;
  campaignName: string;
  status: CampaignRecipientDto['status'];
  reviewStatus: CampaignRecipientDto['reviewStatus'];
  sentAt: string | null;
  deliveredAt: string | null;
  viewedAt: string | null;
  repliedAt: string | null;
  lastError: string | null;
}

export interface ContactCampaignEventDto {
  campaignId: string;
  campaignName: string;
  event: CampaignEventDto['event'];
  occurredAt: string;
  source: CampaignEventDto['source'];
}

export interface ContactSignalDto {
  key: string;
  label: string;
  value: string | number;
  kind: 'positive' | 'neutral' | 'negative';
}

export interface ContactEnrichmentDto {
  source: string;
  field: string;
  value: string;
  state: 'available' | 'pending' | 'unavailable';
}


export interface FinanceSummaryDto {
  pipelineCents: number;
  openDeals: number;
  billedCents: number;
  wonDeals: number;
  avgTicketCents: number;
  aboveAvgPct: number;
  conversionPct: number;
  readinessPct: number;
  stalledOver3: number;
  stageDistribution: Array<{ stageId: string; stageName: string; valueCents: number; count: number }>;
}

/** Meu Financeiro: lançamentos persistidos em `finance_entries` (por tenant). */
export const financeEntryKinds = ['statement', 'scheduled', 'recurrence', 'installment'] as const;
export type FinanceEntryKind = (typeof financeEntryKinds)[number];
export const financeEntryTypes = ['in', 'out'] as const;
export type FinanceEntryType = (typeof financeEntryTypes)[number];
export const financeFrequencies = ['Semanal', 'Mensal', 'Anual', 'Personalizada'] as const;
export type FinanceFrequency = (typeof financeFrequencies)[number];
export const financeModalities = ['realized', 'scheduled', 'recurring', 'installment'] as const;
export type FinanceModality = (typeof financeModalities)[number];
export const financeInstallmentStatuses = ['open', 'paid'] as const;
export type FinanceInstallmentStatus = (typeof financeInstallmentStatuses)[number];
export const financeCategories = [
  'Receita Recorrente', 'Serviços', 'Infraestrutura', 'Comissões', 'Software', 'Hardware', 'Pessoal', 'Marketing',
] as const;
export type FinanceCategory = (typeof financeCategories)[number];

export interface FinanceBaseItemDto {
  id: string;
  title: string;
  entity: string;
  category: string;
  tone: number;
  type: FinanceEntryType;
  amountCents: number;
  date: string;
  notes: string;
}

export interface FinanceStatementItemDto extends FinanceBaseItemDto {
  origin: string;
}

export interface FinanceRecurrenceDto extends FinanceBaseItemDto {
  frequency: FinanceFrequency;
  /** Dias do intervalo quando frequency === 'Personalizada'. */
  intervalDays: number | null;
  active: boolean;
  cycleCount: number;
}

export interface FinanceInstallmentDto extends FinanceBaseItemDto {
  current: number;
  total: number;
  status: FinanceInstallmentStatus;
}

export type FinanceScheduledItemDto = FinanceBaseItemDto;

export interface FinanceChartPointDto {
  label: string;
  incCents: number;
  expCents: number;
}

export interface FinanceWorkspaceDto {
  statement: FinanceStatementItemDto[];
  recurrences: FinanceRecurrenceDto[];
  installments: FinanceInstallmentDto[];
  scheduled: FinanceScheduledItemDto[];
  balanceCents: number;
  charts: Record<'6m' | '12m', FinanceChartPointDto[]>;
}

export interface FinanceEntryDto extends FinanceBaseItemDto {
  kind: FinanceEntryKind;
}

export interface FinanceActionResultDto {
  ok: boolean;
  /** Mensagem canônica do servidor sobre o efeito real da ação. */
  message?: string;
}

export interface PlatformTenantDto {
  id: string;
  name: string;
  documentType: DocumentType;
  cnpj: string | null;
  cpf: string | null;
  ownerName: string;
  plan: string;
  mrrCents: number;
  status: PlatformTenantStatus;
  trialDays: number;
  usersUsed: number;
  maxUsers: number;
  dealsUsed: number;
  maxDeals: number;
  funnelsUsed: number;
  maxFunnels: number;
  apiCallsToday: number;
  maxApiCalls: number;
  modules: { financeiro: boolean; equipe: boolean; exportCsv: boolean };
  createdAt: string;
}

export interface PlatformInvoiceDto {
  id: string;
  tenantId: string;
  tenantName: string;
  amountCents: number;
  status: InvoiceStatus;
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
}

export interface PlatformFinanceDto {
  mrrCents: number;
  arrCents: number;
  receivedTodayCents: number;
  paidInvoices: number;
  activeTenants: number;
  trialTenants: number;
  overdueInvoices: number;
  overdueCents: number;
  totalTenants: number;
  avgTicketCents: number;
  mrrHistory: Array<{ month: string; valueCents: number; tenants: number }>;
  composition: Array<{ label: string; value: number; percentage: number }>;
}

export interface EquipeOverviewDto {
  teams: TeamDto[];
  members: MemberDto[];
  load: TeamLoadDto;
  roles: RoleDto[];
  agents?: AiAgentDto[];
}

export interface RegistrationResultDto {
  ok: boolean;
  email: string;
  tenantId: string | null;
}

export interface AcceptInviteResultDto {
  token: string;
  user: UserDto;
  maxAge: number;
}

export interface PlatformImpersonationDto {
  ok: boolean;
  tenantId: string | null;
}

export interface SearchResultDto {
  kind: 'DEAL' | 'CONTACT' | 'TASK' | 'MEMBER' | 'FUNNEL';
  id: string;
  title: string;
  subtitle: string;
  route: string;
}

export interface CommandSearchDto {
  results: SearchResultDto[];
}

export interface AuditLogDto {
  id: string;
  at: string;
  actorName: string;
  action: string;
  detail: string;
  tenantId: string | null;
  tenantName: string | null;
}

export interface PlatformAuditPageDto {
  items: AuditLogDto[];
  total: number;
  page: number;
  pageSize: number;
}

// Governança de IA no Console SaaS (superadmin).
// Os planos da governança SÃO os planos reais do produto (`plans` acima:
// Starter/Enterprise) — nenhuma lista paralela Free/Pro/Enterprise.
export const aiPlanTiers = plans;
export type AiPlanTier = Plan;

export const aiGovernanceProviders = [
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'groq', label: 'Groq' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'cinf', label: 'Cinf (OmniRoute)' },
] as const;
export type AiGovernanceProviderId = (typeof aiGovernanceProviders)[number]['id'];

export interface PlatformAiProviderDto {
  provider: AiGovernanceProviderId;
  label: string;
  enabled: boolean;
  baseUrl: string | null;
  hasKey: boolean;
  keyHint: string | null;
  updatedAt: string | null;
}

export interface PlatformAiGovernanceDto {
  embeddedEnabled: boolean;
  fallbackModel: string | null;
  modelsByPlan: Record<AiPlanTier, string[]>;
  providers: PlatformAiProviderDto[];
  updatedAt: string | null;
}

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  at: string;
  readAt: string | null;
}

export type ReleaseCategory = 'feature' | 'improvement' | 'fix' | 'security';

export interface ReleaseItemDto {
  category: ReleaseCategory;
  title: string;
  description: string;
}

export interface ReleaseDto {
  version: string;
  releasedAt: string;
  summary: string;
  items: ReleaseItemDto[];
  readAt: string | null;
}

export interface ReleaseFeedDto {
  currentVersion: string;
  unreadCount: number;
  releases: ReleaseDto[];
}

export interface ReleaseReadDto {
  version: string;
  readAt: string;
}

export interface AppMetaDto {
  version: string;
  commitSha: string | null;
}
export interface StageConfigDto {
  id: string;
  name: string;
  position: number;
  reqs: Array<{ key: string; label: string }>;
}

export interface FunnelConfigDto {
  id: string;
  name: string;
  dot: string;
  stages: StageConfigDto[];
  openDeals: number;
}

export interface ChecklistCatalogDto {
  key: string;
  label: string;
  position: number;
}

export interface QuotaDto {
  users: { used: number; max: number };
  deals: { used: number; max: number };
  funnels: { used: number; max: number };
  apiCalls: { used: number; max: number };
}

export interface ApiErrorDto {
  statusCode: number;
  message: string;
  issues?: ValidationIssueDto[];
  fieldErrors?: Record<string, string>;
  code?: 'STAGE_GUARD' | 'FORBIDDEN_SCOPE' | 'INVALID_STAGE' | 'INVALID_CREDENTIALS' | 'QUOTA_EXCEEDED' | 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'CONFLICT' | 'SETUP_UNAVAILABLE';
  missing?: ChecklistItemDto[];
  targetStageId?: string;
}

export type DocumentType = 'CNPJ' | 'CPF';

export const cnpjSchema = z.string()
  .trim()
  .min(11)
  .max(18)
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{14}$/));

export const cpfSchema = z.string()
  .trim()
  .min(11)
  .max(14)
  .transform((value) => value.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{11}$/))
  .refine((cpf: string) => {
    // Reject repeated digits (111.111.111-11, etc.)
    if (!cpf || cpf.length !== 11) return false;
    if (/^(\d)\1{10}$/.test(cpf)) return false;
    // Mod 11 validation for CPF
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += parseInt(cpf[i]!, 10) * (10 - i);
    let d1 = 11 - (sum % 11);
    if (d1 >= 10) d1 = 0;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(cpf[i]!, 10) * (11 - i);
    let d2 = 11 - (sum % 11);
    if (d2 >= 10) d2 = 0;
    return d1 === parseInt(cpf[9]!, 10) && d2 === parseInt(cpf[10]!, 10);
  }, 'CPF inválido');

export const documentInputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('CNPJ'), value: cnpjSchema }),
  z.object({ type: z.literal('CPF'), value: cpfSchema }),
]);

export type DocumentInput = z.infer<typeof documentInputSchema>;

/** Format a CNPJ or CPF for display. */
export function formatDocument(type: DocumentType, value: string): string {
  const digits = value.replace(/\D/g, '');
  if (type === 'CNPJ' && digits.length === 14) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
  }
  if (type === 'CPF' && digits.length === 11) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  return value; // fallback: return as-is if malformed
}

/** Normalize a document string to { type, digits }. */
export function normalizeDocument(value: string): { type: DocumentType; digits: string } {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 14) return { type: 'CNPJ', digits };
  if (digits.length === 11) return { type: 'CPF', digits };
  throw new Error('Documento deve ter 11 (CPF) ou 14 (CNPJ) dígitos');
}

/** Contratante único derivado de um contato: empresa vinculada ou o próprio contato PF. */
export interface ContractingPartyDto {
  contact: ContactDto;
  /** Nome de exibição: razão social da empresa vinculada ou, na ausência, o nome do contato. */
  displayName: string;
  /** Documento de exibição (da empresa vinculada, senão do contato PF) formatado. */
  document: { type: DocumentType; formatted: string } | null;
  kind: 'PF' | 'PF_EMPRESA' | 'PJ_EMPRESA';
}

/** Monta o contratante único a partir de um ContactDto.
   kind segue o documento da empresa quando há vínculo (CNPJ→PJ_EMPRESA, CPF→PF_EMPRESA);
   sem empresa é sempre PF. */
export function toContractingParty(contact: ContactDto): ContractingPartyDto {
  const company = contact.company ?? null;
  if (company) {
    const kind: ContractingPartyDto['kind'] = company.documentType === 'CNPJ' ? 'PJ_EMPRESA' : 'PF_EMPRESA';
    const companyDigits = company.documentType === 'CNPJ' ? company.cnpj : company.cpf;
    let document: ContractingPartyDto['document'] = null;
    if (companyDigits) {
      document = { type: company.documentType, formatted: formatDocument(company.documentType, companyDigits) };
    } else if (contact.documentType) {
      const digits = contact.documentType === 'CNPJ' ? contact.cnpj : contact.cpf;
      if (digits) document = { type: contact.documentType, formatted: formatDocument(contact.documentType, digits) };
    }
    return { contact, displayName: company.razao, document, kind };
  }
  let document: ContractingPartyDto['document'] = null;
  if (contact.documentType) {
    const digits = contact.documentType === 'CNPJ' ? contact.cnpj : contact.cpf;
    if (digits) document = { type: contact.documentType, formatted: formatDocument(contact.documentType, digits) };
  }
  return { contact, displayName: contact.name, document, kind: 'PF' };
}

export const campaignStatuses = ['generating', 'awaiting_review', 'running', 'paused', 'finished'] as const;
export const campaignSourceTypes = ['csv', 'contacts'] as const;
export const recipientStatuses = ['pending', 'sending', 'sent', 'delivered', 'viewed', 'failed', 'replied', 'awaiting_review', 'rejected', 'skipped', 'reviewed'] as const;
export const campaignSendModes = ['template', 'ai'] as const;
export const campaignReviewModes = ['required', 'auto'] as const;
export const recipientReviewStatuses = ['none', 'awaiting', 'approved', 'rejected'] as const;

export type CampaignStatus = (typeof campaignStatuses)[number];
export type CampaignSourceType = (typeof campaignSourceTypes)[number];
export type RecipientStatus = (typeof recipientStatuses)[number];
export type CampaignSendMode = (typeof campaignSendModes)[number];
export type CampaignReviewMode = (typeof campaignReviewModes)[number];
export type RecipientReviewStatus = (typeof recipientReviewStatuses)[number];

/** Janela comercial da campanha: hora do dia (0-23) no fuso da campanha em que
    o envio é permitido. Nula = sem limite (envia a qualquer hora). */
export const campaignHourSchema = z.number().int().min(0).max(23);

/** Aceita hora enviada como string (multipart/FormData) ou número (JSON).
 *  String vazia vira null (sem limite); valores como 'abc' são rejeitados pelo schema de hora. */
export const campaignHourInputSchema = z.preprocess(
  (v) => (typeof v === 'string' ? (v.trim() === '' ? null : Number(v)) : v),
  campaignHourSchema.nullable().optional()
);

/** datetime-local do navegador ('2026-12-21T09:00', com ou sem segundos) sem fuso vira UTC-Z;
 *  strings já com Z/offset e não-strings passam adiante; ''/undefined viram null. */
export const campaignStartsAtInputSchema = z.preprocess((v) => {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string') return v;
  const s = v.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) {
    // Sem fuso: interpreta como UTC (Z). '...:mm' precisa dos segundos; '...:ss' só ganha o Z.
    return /:\d{2}:\d{2}$/.test(s) ? s + 'Z' : s + ':00Z';
  }
  return s;
}, z.string().datetime().nullable().optional());

/** Provedores de canal suportados na criação de conexões. Só `baileygate` está
    ativo; os demais entram no catálogo como "em breve" para a seleção já nascer
    extensível (ex.: Instagram) sem retrabalhar o formulário. */
export const channelConnectionProviders = ['baileygate', 'instagram'] as const;
export type ChannelConnectionProvider = (typeof channelConnectionProviders)[number];

export const channelConnectionProviderCatalog: Array<{
  id: ChannelConnectionProvider;
  label: string;
  description: string;
  available: boolean;
}> = [
  { id: 'baileygate', label: 'Baileygate (WhatsApp)', description: 'Conexão WhatsApp via Baileygate. A chave de acesso é configurada automaticamente no primeiro uso.', available: true },
  { id: 'instagram', label: 'Instagram', description: 'Conexão via Instagram.', available: false },
];

export interface ChannelConnectionDto {
  id: string;
  name: string;
  instance: string;
  provider: ChannelConnectionProvider;
  baseUrl: string;
  ownerId: string;
  aiAgentId?: string | null;
  phone: string | null;
  color: string;
  status: 'connected' | 'disconnected' | 'error' | 'connecting';
  createdAt: string;
}


export interface CampaignStatsDto {
  total: number;
  pending: number;
  sending: number;
  sent: number;
  delivered: number;
  viewed: number;
  failed: number;
  replied: number;
  awaitingReview?: number;
  rejected?: number;
  /** Mensagens já aprovadas/revisadas (reviewStatus 'approved'). */
  reviewed?: number;
  skipped: number;
}
export const campaignEventSources = ['webhook', 'worker', 'manual'] as const;
export type CampaignEventSource = (typeof campaignEventSources)[number];
export type CampaignEvent = 'generated' | 'sent' | 'delivered' | 'viewed' | 'replied' | 'failed' | 'skipped' | 'reviewed' | 'rejected';
export interface CampaignEventDto {
  id: string;
  tenantId: string;
  connectionId: string;
  campaignId: string;
  recipientId: string | null;
  providerMessageId: string | null;
  event: CampaignEvent;
  occurredAt: string;
  source: CampaignEventSource;
  payload: Record<string, unknown> | null;
}

export interface CampaignFunnelMetricsDto {
  generationTotal: number;
  reviewTotal: number;
  reviewedTotal: number;
  sentTotal: number;
  deliveredTotal: number;
  viewedTotal: number;
  repliedTotal: number;
  deliveryRate: number | null;
  viewRate: number | null;
  responseRate: number | null;
}

export interface CampaignFunnelQuery {
  from?: string | null;
  to?: string | null;
}

export interface CampaignTodayDto {
  attempts: number;
  sent: number;
  limit: number;
  remaining: number;
}

export interface CampaignDto {
  id: string;
  name: string;
  status: CampaignStatus;
  sourceType: CampaignSourceType;
  connectionId: string;
  dailyLimit: number;
  timezone: string;
  messageVariants: string[];
  /** Agente de IA que ESCREVE a mensagem da campanha (modo IA). Independente do agente de resposta. */
  aiAgentId?: string | null;
  /** Agente de IA que responde automaticamente aos leads que respondem à campanha.
   *  Nulo/ausente = campanha não força respostas por IA (atendimento humano). */
  replyAiAgentId?: string | null;
  sendMode: CampaignSendMode;
  reviewMode: CampaignReviewMode;
  aiBriefing: string | null;
  /** Início do envio (ISO). Nulo = imediato (envia assim que a campanha roda). */
  startsAt: string | null;
  /** Janela comercial diária no fuso da campanha (hora 0-23, inclusiva no início,
      exclusiva no fim). Nulo = sem limite de horário. */
  windowStartHour: number | null;
  windowEndHour: number | null;
  blockedUntil: string | null;
  /** Pular números cujo primeiro dígito após DDI+DDD for 3 (maioria é fixo, sem WhatsApp). */
  skipLandlines: boolean;
  createdAt: string;
  updatedAt: string;
  ownerId: string;
  teamId: string;
  stats: CampaignStatsDto;
  today: CampaignTodayDto;
}

export interface CampaignRecipientDto {
  id: string;
  contactId: string | null;
  phone: string;
  chatId: string;
  context: Record<string, string>;
  status: RecipientStatus;
  attempts: number;
  chosenVariant: string | null;
  renderedMessage: string | null;
  providerMessageId: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  viewedAt: string | null;
  lastError: string | null;
  reviewStatus: RecipientReviewStatus;
  aiMessage: string | null;
  reviewedAt: string | null;
  /** Primeira resposta do lead nesta campanha (ISO), para medir tempo até resposta. */
  repliedAt: string | null;
}

export interface RecipientPage {
  items: CampaignRecipientDto[];
  page: number;
  pageSize: number;
  total: number;
}

export interface CreateCampaignResult {
  campaign: CampaignDto;
  importSummary: {
    created: number;
    duplicates: number;
    invalid: number;
  };
}

export interface ApproveAllRecipientsResult {
  approved: number;
}

export const channelConnectionBaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  instance: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/, 'Instância deve conter apenas letras, números, _ e -'),
  provider: z.enum(channelConnectionProviders).default('baileygate'),
  baseUrl: z.string().url().max(512).optional(),
  apiKey: z.string().trim().min(1).max(512).optional(),
});

export const createChannelConnectionSchema = channelConnectionBaseSchema.superRefine((data, ctx) => {
  /* Refinamento só na criação: o schema base segue objeto puro para .pick()
     (schema de edição no controller) — refine/superRefine bloqueiam .pick() no Zod v4. */
  if (data.provider !== 'baileygate') {
    ctx.addIssue({ code: 'custom', path: ['provider'], message: 'Este provedor ainda não está disponível.' });
  }
});

export const campaignCsvPreviewSchema = z.object({
  headers: z.array(z.string()),
  rows: z.array(z.record(z.string(), z.string())).max(5),
});

const campaignMessageVariantsSchema = z.array(z.string().trim().min(1).max(4096)).min(1).max(10);
const campaignSendModeSchema = z.enum(campaignSendModes).optional().default('template');
const campaignReviewModeSchema = z.enum(campaignReviewModes).optional().default('required');
const campaignAiBriefingSchema = z.string().trim().max(2000).nullable().optional();
export const reviewRecipientSchema = z.object({
  action: z.enum(['approve', 'reject', 'edit']),
  message: z.string().trim().min(1).max(4096).optional(),
}).superRefine((data, ctx) => {
  if (data.action === 'edit' && !data.message) {
    ctx.addIssue({ code: 'custom', path: ['message'], message: 'Informe o texto editado.' });
  }
});
export const generateRecipientMessageSchema = z.object({
  aiAgentId: z.string().min(1).optional(),
});
export const generatePendingMessagesSchema = z.object({
  aiAgentId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
});
export type ReviewRecipientInput = z.infer<typeof reviewRecipientSchema>;
export type GenerateRecipientMessageInput = z.infer<typeof generateRecipientMessageSchema>;
export type GeneratePendingMessagesInput = z.infer<typeof generatePendingMessagesSchema>;
export type CampaignBulkScope = 'all' | 'pending';

export const generateBulkMessagesSchema = z.object({
  scope: z.enum(['all', 'pending']),
  aiAgentId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(200),
  concurrency: z.coerce.number().int().min(1).max(8).optional().default(4),
});
export type GenerateBulkMessagesInput = z.infer<typeof generateBulkMessagesSchema>;

export interface GenerateBulkMessagesResult {
  total: number;
  queued: number;
  generated: number;
  failed: number;
  skipped: number;
  aborted: boolean;
  results: Array<{ recipientId: string; ok: boolean; error?: string | null }>;
}
const campaignTimezoneSchema = z.string().trim().min(1).max(80).default('America/Sao_Paulo');

/** Booleano enviado como boolean (JSON) ou string (multipart/FormData). */
const skipLandlinesInputSchema = z.preprocess(
  (v) => (v === 'true' || v === '1' ? true : v === 'false' || v === '0' ? false : v),
  z.boolean().optional(),
);

function parseMultipartJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export const createCampaignFromContactsSchema = z.object({
  connectionId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  sourceType: z.literal('contacts'),
  contactIds: z.array(z.string().min(1)).min(1).max(10000),
  dailyLimit: z.number().int().min(1).max(10000).default(10),
  timezone: campaignTimezoneSchema,
  messageVariants: campaignMessageVariantsSchema.optional(),
  aiAgentId: z.string().min(1).nullable().optional(),
  replyAiAgentId: z.string().min(1).nullable().optional(),
  sendMode: campaignSendModeSchema,
  reviewMode: campaignReviewModeSchema,
  aiBriefing: campaignAiBriefingSchema,
  startsAt: campaignStartsAtInputSchema,
  windowStartHour: campaignHourInputSchema,
  windowEndHour: campaignHourInputSchema,
  skipLandlines: skipLandlinesInputSchema,
  skipAlreadyMessaged: skipLandlinesInputSchema,
}).superRefine((data, ctx) => {
  validateCampaignSchedule(data, ctx);
  if (data.sendMode === 'ai') {
    if (!data.aiAgentId) ctx.addIssue({ code: 'custom', path: ['aiAgentId'], message: 'Escolha o agente de IA.' });
    if (!data.aiBriefing?.trim()) ctx.addIssue({ code: 'custom', path: ['aiBriefing'], message: 'Descreva o objetivo da mensagem.' });
  } else if (!data.messageVariants?.length) {
    ctx.addIssue({ code: 'custom', path: ['messageVariants'], message: 'Escreva ao menos uma variante.' });
  }
});

export const createCampaignFromCsvSchema = z.object({
  connectionId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  sourceType: z.literal('csv'),
  phoneColumn: z.string().min(1),
  dailyLimit: z.coerce.number().int().min(1).max(10000).default(10),
  timezone: campaignTimezoneSchema,
  messageVariants: z.preprocess((v) => (v === undefined || v === '' || v === '[]' ? [] : parseMultipartJson(v)), z.array(z.string().trim().min(1).max(4096)).max(10)),
  aiAgentId: z.string().min(1).nullable().optional(),
  replyAiAgentId: z.string().min(1).nullable().optional(),
  sendMode: z.preprocess((v) => (v === undefined ? 'template' : v), z.enum(campaignSendModes).default('template')),
  reviewMode: z.preprocess((v) => (v === undefined ? 'required' : v), z.enum(campaignReviewModes).default('required')),
  aiBriefing: campaignAiBriefingSchema,
  startsAt: campaignStartsAtInputSchema,
  windowStartHour: campaignHourInputSchema,
  windowEndHour: campaignHourInputSchema,
  skipLandlines: skipLandlinesInputSchema,
  skipAlreadyMessaged: skipLandlinesInputSchema,
}).superRefine((data, ctx) => {
  validateCampaignSchedule(data, ctx);
  if (data.sendMode === 'ai') {
    if (!data.aiAgentId) ctx.addIssue({ code: 'custom', path: ['aiAgentId'], message: 'Escolha o agente de IA.' });
    if (!data.aiBriefing?.trim()) ctx.addIssue({ code: 'custom', path: ['aiBriefing'], message: 'Descreva o objetivo da mensagem.' });
  } else if (!data.messageVariants?.length) {
    ctx.addIssue({ code: 'custom', path: ['messageVariants'], message: 'Escreva ao menos uma variante.' });
  }
});

export const updateCampaignSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  dailyLimit: z.number().int().min(1).max(10000).optional(),
  messageVariants: campaignMessageVariantsSchema.optional(),
  aiAgentId: z.string().min(1).nullable().optional(),
  replyAiAgentId: z.string().min(1).nullable().optional(),
  sendMode: z.enum(campaignSendModes).optional(),
  reviewMode: z.enum(campaignReviewModes).optional(),
  aiBriefing: z.string().trim().max(2000).nullable().optional(),
  startsAt: campaignStartsAtInputSchema,
  windowStartHour: campaignHourInputSchema,
  windowEndHour: campaignHourInputSchema,
}).superRefine((data, ctx) => validateCampaignSchedule(data, ctx));

function validateCampaignSchedule(
  data: { windowStartHour?: number | null | undefined; windowEndHour?: number | null | undefined },
  ctx: z.RefinementCtx,
): void {
  const { windowStartHour, windowEndHour } = data;
  if ((windowStartHour == null) !== (windowEndHour == null)) {
    ctx.addIssue({
      code: 'custom',
      path: [windowStartHour == null ? 'windowStartHour' : 'windowEndHour'],
      message: 'Informe início e fim da janela comercial (ou deixe sem limite).',
    });
    return;
  }
  if (windowStartHour != null && windowEndHour != null && windowEndHour <= windowStartHour) {
    ctx.addIssue({
      code: 'custom',
      path: ['windowEndHour'],
      message: 'O fim da janela deve ser depois do início.',
    });
  }
}

export const campaignRecipientsQuerySchema = z.object({
  status: z.enum(recipientStatuses).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

/** Entrada (pré-default do schema): `provider` omitido = Baileygate, aplicado no serviço. */
export type CreateChannelConnectionInput = z.input<typeof createChannelConnectionSchema>;

/* Pareamento WhatsApp (passo "Parear" da jornada Criar -> Parear).
   Contrato interno único: a UI consome só isto; o formato real do Baileygate
   (GET /v1/instances/:instance[/qr], POST .../pairing-code) fica atrás do
   adaptador no backend (apps/api/src/crm/baileygate-pairing.ts).
   `qrSvg` é o SVG renderizado pelo gate (fundo claro garantido pelo servidor);
   o cliente nunca recebe a api key nem o qr bruto com estrutura do fornecedor. */
export type PairingStatus = 'disconnected' | 'qr' | 'pairing' | 'connected' | 'error';

export interface PairingQrDto {
  status: PairingStatus;
  /** SVG do QR (viewBox quadrado), pronto para <img>/inline. Ausente quando conectado/erro. */
  qrSvg?: string;
  /** Hash curto do payload do QR (calculado no backend a partir do QR bruto do gate,
      nunca o payload cru). Muda a cada rotação do WhatsApp (~20s): a UI troca o QR
      exibido assim que `version` muda, sem clique. Ausente sem QR. */
  version?: string | null;
  /** ISO do instante em que o backend observou esta versão do QR pela primeira vez.
      Âncora honesta do countdown: a UI mostra 'atualiza sozinho' em vez de um número
      quando não há ciclo medido confiável. */
  rotatedAt?: string | null;
  /** ISO do teto de frescor estimado (gate não informa validade; ver adaptador). */
  expiresAt?: string | null;
  /** Telefone conectado (dígitos) quando status==='connected' e o gate informar. */
  phone?: string | null;
  /** Erro transitório do gate (sem QR ainda, connecting, indisponibilidade, timeout de
      rede): true = a UI tenta de novo sozinha com backoff antes de virar banner final.
      Erros de credencial/escopo/instância são false (erro imediato legível). */
  retryable?: boolean;
  /** Mensagem pt-BR pronta para o usuário (erro/precondição), nunca stack nem payload do fornecedor cru. */
  message?: string;
}

export interface PairingStatusDto {
  status: PairingStatus;
  phone?: string | null;
  /** Mesmo significado de PairingQrDto.retryable, para o polling de status. */
  retryable?: boolean;
  message?: string;
}

export const pairingCodeRequestSchema = z.object({
  phone: z.string().trim().min(8).max(20).regex(/^[0-9+()\- ]+$/, 'Informe um número válido com DDD, ex.: 11 99999-9999.'),
});
export type PairingCodeRequestInput = z.infer<typeof pairingCodeRequestSchema>;

export interface PairingCodeDto {
  status: PairingStatus;
  /** Código agrupado para exibição (ex.: ABCD-1234); copiar usa o mesmo valor. */
  code?: string;
  /** Telefone usado no código (dígitos com DDI), para a instrução "digite no aparelho +55…". */
  phone?: string | null;
  message?: string;
  /** Mesmo significado de PairingQrDto.retryable: erro transitório pede nova tentativa. */
  retryable?: boolean;
}
export type CampaignCsvPreview = z.infer<typeof campaignCsvPreviewSchema>;
export type CreateCampaignFromContactsInput = z.infer<typeof createCampaignFromContactsSchema>;
export type CreateCampaignFromCsvInput = z.infer<typeof createCampaignFromCsvSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;
export type CampaignRecipientsQuery = z.infer<typeof campaignRecipientsQuerySchema>;

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
});
export const setupSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
  tenantName: z.string().trim().min(1).max(160).optional(),
});
export const createDealSchema = z.object({
  title: z.string().trim().min(3).max(160),
  valueCents: z.number().int().nonnegative().max(1_000_000_000_000),
  contactId: z.string().min(1),
  funnelId: z.string().min(1),
  stageId: z.string().min(1).optional(),
  channel: z.enum(dealChannels).optional(),
});

export const createContactSchema = z.object({
  name: z.string().trim().min(2, 'Informe ao menos 2 caracteres.').max(160, 'Nome muito longo (máx. 160).'),
  roleTitle: z.string().trim().min(2, 'Informe o cargo.').max(120, 'Cargo muito longo (máx. 120).'),
  email: z.string().trim().max(254).transform((value) => value.toLowerCase()).refine((value) => value === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value), { message: 'E-mail inválido' }).optional().default(''),
  phone: z.string().trim().min(8, 'Telefone curto demais: informe DDD + número.').max(20, 'Telefone muito longo (máx. 15 dígitos com DDD).').regex(/^[0-9+()\- ]+$/, 'Informe um número válido com DDD, ex.: 11 99999-9999.'),
  type: z.enum(['Lead', 'Cliente']),
  origin: z.enum(contactOrigins).optional(),
  document: documentInputSchema.optional(),
  companyPjId: z.string().min(1).optional(),
}).refine((data) => {
  // If document is CNPJ, companyPjId is required
  if (data.document?.type === 'CNPJ' && !data.companyPjId) {
    return false;
  }
  return true;
}, {
  message: 'Selecione a empresa deste CNPJ.',
  path: ['companyPjId'],
}).refine((data) => {
  // companyPjId informado exige documento (CPF ou CNPJ)
  if (data.companyPjId && !data.document) {
    return false;
  }
  return true;
}, {
  message: 'Informe o documento (CPF ou CNPJ) ao vincular o contato a uma empresa.',
  path: ['document'],
});

export const updateContactSchema = z.object({
  name: z.string().trim().min(2, 'Informe ao menos 2 caracteres.').max(160, 'Nome muito longo (máx. 160).').optional(),
  roleTitle: z.string().trim().min(2, 'Informe o cargo.').max(120, 'Cargo muito longo (máx. 120).').optional(),
  email: z.string().trim().max(254).transform((value) => value.toLowerCase()).refine((value) => value === '' || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value), { message: 'E-mail inválido' }).optional(),
  phone: z.string().trim().min(8, 'Telefone curto demais: informe DDD + número.').max(20, 'Telefone muito longo (máx. 15 dígitos com DDD).').regex(/^[0-9+()\- ]+$/, 'Informe um número válido com DDD, ex.: 11 99999-9999.').optional(),
  type: z.enum(['Lead', 'Cliente']).optional(),
  origin: z.enum(contactOrigins).optional(),
  document: documentInputSchema.optional(),
  companyPjId: z.string().min(1).nullable().optional(),
  ownerId: z.string().min(1).optional(),
}).refine((data) => Object.keys(data).length > 0, { message: 'Informe ao menos um campo para atualizar' });

export const moveDealSchema = z.object({ targetStageId: z.string().min(1) });
export const checklistSchema = z.object({ done: z.boolean() });
export const outcomeSchema = z.object({ status: z.enum(['WON', 'LOST', 'ARCHIVED']) });

export const createTaskSchema = z.object({
  title: z.string().trim().min(3).max(160),
  notes: z.string().trim().max(2000).default(''),
  priority: z.enum(taskPriorities).default('Média'),
  assigneeId: z.string().min(1),
  dealId: z.string().min(1).nullable().default(null),
  group: z.enum(taskGroups).default('Em Execução Hoje'),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startHour: z.number().min(0).max(23.5),
  durationHours: z.number().min(0.5).max(12),
  subtasks: z.array(z.object({ text: z.string().trim().min(1).max(200) })).max(20).default([]),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
  priority: z.enum(taskPriorities).optional(),
  assigneeId: z.string().min(1).optional(),
  dealId: z.string().min(1).nullable().optional(),
  group: z.enum(taskGroups).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startHour: z.number().min(0).max(23.5).optional(),
  durationHours: z.number().min(0.5).max(12).optional(),
  done: z.boolean().optional(),
});

export const taskTimerSchema = z.object({ running: z.boolean() });

export const taskSubtaskSchema = z.object({
  text: z.string().trim().min(1).max(200).optional(),
  done: z.boolean().optional(),
});

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(80),
  desc: z.string().trim().max(200).default(''),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#FA541C'),
  managerId: z.string().min(1).nullable().default(null),
});

export const updateMemberSchema = z.object({
  roleId: z.string().min(1).optional(),
  teamId: z.string().min(1).optional(),
  managerId: z.string().min(1).nullable().optional(),
  name: z.string().trim().min(2).max(120).optional(),
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  dataScope: z.enum(dataScopes).optional(),
  permissions: z.array(z.enum(permissions)).optional(),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(60),
  dataScope: z.enum(dataScopes),
  permissions: z.array(z.enum(permissions)).min(1),
});

const legacyDocumentPreprocess = (data: unknown): unknown => {
  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    if (record.document === undefined && typeof record.cnpj === 'string' && record.cnpj.trim() !== '') {
      return { ...record, document: { type: 'CNPJ', value: record.cnpj } };
    }
  }
  return data;
};

export const createInviteSchema = z.preprocess(legacyDocumentPreprocess, z.object({
  kind: z.enum(inviteKinds),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
  roleId: z.string().min(1).optional(),
  teamId: z.string().min(1).optional(),
  plan: planSchema.optional(),
  maxUsers: z.number().int().min(1).max(10_000).optional(),
  maxDeals: z.number().int().min(1).max(1_000_000).optional(),
  maxFunnels: z.number().int().min(1).max(1_000).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  companyName: z.string().trim().min(2).max(160).optional(),
  document: documentInputSchema.optional(),
  cnpj: z.string().optional(),
}).refine((data) => {
  if (data.kind === 'INTERNAL') {
    return typeof data.email === 'string' && data.email.length > 0;
  }
  return true;
}, {
  message: 'E-mail é obrigatório para convites internos',
  path: ['email'],
}));

/** Contrato legado de POST /api/registration/:token. */
export const acceptInviteSchema = z.preprocess(legacyDocumentPreprocess, z.object({
  name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  companyName: z.string().trim().min(2).max(160).optional(),
  document: documentInputSchema.optional(),
  cnpj: z.string().optional(),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()).optional(),
}));

const inviteTokenSchema = z.string().trim().min(1).max(512);

export const validateInviteQuerySchema = z.object({
  token: inviteTokenSchema,
}).strict();

export const acceptInviteRequestSchema = z.object({
  token: inviteTokenSchema,
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128),
  name: z.string().trim().min(2).max(120).optional(),
}).strict().refine((input) => input.password === input.confirmPassword, {
  message: 'As senhas não coincidem',
  path: ['confirmPassword'],
});

export const createCompanySchema = z.preprocess(legacyDocumentPreprocess, z.object({
  razao: z.string().trim().min(2).max(160),
  document: documentInputSchema,
  cnpj: z.string().optional(),
  segment: z.string().trim().min(2).max(80),
}));

/** A resposta do PATCH permanece CompanyDto; apenas a entrada usa razaoSocial/segmento. */
export const updateCompanySchema = z.object({
  razaoSocial: z.string().trim().min(2).max(160).optional(),
  document: documentInputSchema.optional(),
  segmento: z.string().trim().min(2).max(80).optional(),
}).strict().refine(
  (input) => input.razaoSocial !== undefined || input.document !== undefined || input.segmento !== undefined,
  { message: 'Informe ao menos um campo para atualização' },
).transform((input) => ({
  ...(input.razaoSocial === undefined ? {} : { razao: input.razaoSocial }),
  ...(input.document === undefined ? {} : { document: input.document }),
  ...(input.segmento === undefined ? {} : { segment: input.segmento }),
}));

export const cnpjLookupParamsSchema = z.object({ cnpj: cnpjSchema }).strict();

export const createProductSchema = z.object({
  name: z.string().trim().min(2).max(120),
  priceCents: z.number().int().nonnegative().max(1_000_000_000_000),
  active: z.boolean().default(true),
});

export const updateProductSchema = createProductSchema.partial();

export const addDealProductSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(10_000).default(1),
  priceCents: z.number().int().nonnegative().max(1_000_000_000_000).optional(),
});
export const addDealNoteSchema = z.object({ text: z.string().trim().min(1).max(2000) });

const financeAmountSchema = z.number().int().positive().max(1_000_000_000_000);
const financeDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida (use AAAA-MM-DD).');

export const createFinanceEntrySchema = z.object({
  type: z.enum(financeEntryTypes),
  modality: z.enum(financeModalities),
  title: z.string().trim().min(1).max(160),
  entity: z.string().trim().max(160).default(''),
  category: z.enum(financeCategories).default('Serviços'),
  amountCents: financeAmountSchema,
  date: financeDateSchema.optional(),
  frequency: z.enum(financeFrequencies).default('Mensal'),
  intervalDays: z.number().int().min(1).max(365).optional(),
  installmentsTotal: z.number().int().min(2).max(48).default(6),
  notes: z.string().trim().max(2000).default(''),
});
export type CreateFinanceEntryInput = z.infer<typeof createFinanceEntrySchema>;

export const financeActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('pay-recurrence'), id: z.string().min(1) }),
  z.object({ action: z.literal('pay-installment'), id: z.string().min(1) }),
  z.object({ action: z.literal('settle-scheduled'), id: z.string().min(1) }),
  z.object({ action: z.literal('anticipate-installment'), id: z.string().min(1), discountPct: z.number().min(0).max(60) }),
  z.object({ action: z.literal('toggle-recurrence'), id: z.string().min(1) }),
  z.object({
    action: z.literal('update'),
    id: z.string().min(1),
    title: z.string().trim().min(1).max(160).optional(),
    entity: z.string().trim().max(160).optional(),
    amountCents: financeAmountSchema.optional(),
    date: financeDateSchema.optional(),
    notes: z.string().trim().max(2000).optional(),
    frequency: z.enum(financeFrequencies).optional(),
    intervalDays: z.number().int().min(1).max(365).optional(),
  }),
]);
export type FinanceActionInput = z.infer<typeof financeActionSchema>;

export const createFunnelSchema = z.object({
  name: z.string().trim().min(2).max(80),
  dot: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#FA541C'),
});

export const createStageSchema = z.object({
  name: z.string().trim().min(2).max(80),
  position: z.number().int().min(0).max(200).optional(),
  reqs: z.array(z.string().min(1)).max(20).default([]),
});

export const updateStageSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  position: z.number().int().min(0).max(200).optional(),
  reqs: z.array(z.string().min(1)).max(20).optional(),
});

export const createChecklistKeySchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9_]{3,40}$/),
  label: z.string().trim().min(3).max(120),
});

export const updatePlatformTenantSchema = z.object({
  plan: planSchema.optional(),
  status: z.enum(platformTenantStatuses).optional(),
  mrrCents: z.number().int().nonnegative().max(1_000_000_000_000).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  maxUsers: z.number().int().min(1).max(10_000).optional(),
  maxDeals: z.number().int().min(1).max(1_000_000).optional(),
  maxFunnels: z.number().int().min(1).max(1_000).optional(),
  maxApiCalls: z.number().int().min(1).max(100_000_000).optional(),
});
export const toggleSuperAdminSchema = z.object({ isSuperAdmin: z.boolean() });

export const aiGovernanceProviderSchema = z.enum(
  aiGovernanceProviders.map((provider) => provider.id) as [AiGovernanceProviderId, ...AiGovernanceProviderId[]],
);
const aiModelIdSchema = z.string().trim().min(1, 'Informe o modelo.').max(120);

export const updatePlatformAiGovernanceSchema = z.object({
  embeddedEnabled: z.boolean().optional(),
  fallbackModel: aiModelIdSchema.nullable().optional(),
  modelsByPlan: z.record(z.enum(plans), z.array(aiModelIdSchema).max(100)).optional(),
}).refine((data) => Object.keys(data).length > 0, { message: 'Informe ao menos um campo para atualizar' });

export const updatePlatformAiProviderSchema = z.object({
  apiKey: z.string().trim().min(1, 'Informe a chave.').max(500).nullable().optional(),
  baseUrl: z.string().trim().url('Informe uma URL válida.').max(500).nullable().optional(),
  enabled: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, { message: 'Informe ao menos um campo para atualizar' });

export const impersonateSchema = z.object({ tenantId: z.string().min(1) });
export const readNotificationsSchema = z.object({ ids: z.array(z.string().min(1)).max(200).default([]) });
export const commandSearchSchema = z.object({ query: z.string().trim().min(1).max(120) });

export type LoginInput = z.infer<typeof loginSchema>;
export type SetupInput = z.infer<typeof setupSchema>;
export type CreateDealInput = z.infer<typeof createDealSchema>;
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type UpdateContactInput = z.infer<typeof updateContactSchema>;
export type MoveDealInput = z.infer<typeof moveDealSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type ValidateInviteQueryInput = z.infer<typeof validateInviteQuerySchema>;
export type AcceptInviteRequestInput = z.infer<typeof acceptInviteRequestSchema>;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyDto = z.input<typeof updateCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type CnpjLookupParams = z.infer<typeof cnpjLookupParamsSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateFunnelInput = z.infer<typeof createFunnelSchema>;
export type CreateStageInput = z.infer<typeof createStageSchema>;
export type UpdateStageInput = z.infer<typeof updateStageSchema>;
export type UpdatePlatformTenantInput = z.infer<typeof updatePlatformTenantSchema>;
export type ToggleSuperAdminInput = z.infer<typeof toggleSuperAdminSchema>;
export type UpdatePlatformAiGovernanceInput = z.infer<typeof updatePlatformAiGovernanceSchema>;
export type UpdatePlatformAiProviderInput = z.infer<typeof updatePlatformAiProviderSchema>;
// Inbox (WhatsApp via Baileygate)
export type InboxMessageType = 'text' | 'media' | 'poll' | 'reaction' | 'contact' | 'system' | 'unknown';
export type InboxMediaKind = 'image' | 'video' | 'audio' | 'sticker' | 'document';
export type InboxMessageStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';

/** Quem enviou a mensagem no CRM. Ausente/null = legado ou externo (inbound). */
export type MessageOrigin = 'human' | 'ai' | 'campaign';

export interface InboxMessageDto {
  id: string;
  origin?: MessageOrigin | null;
  instance: string;
  chatId: string;
  sender: { id: string; name?: string };
  fromMe: boolean;
  type: InboxMessageType;
  text?: string;
  editedAt?: number;
  media?: {
    kind: InboxMediaKind;
    mime: string;
    size?: number;
    path?: string;
  };
  replyTo?: { id: string; text?: string };
  mentions?: string[];
  timestamp: number;
  status?: InboxMessageStatus;
  revoked?: boolean;
  needsResolution?: boolean;
}

export interface InboxContactMatchDto {
  id: string;
  name: string;
  /** Contato de teste da IA (origem 'Teste'). */
  isTest?: boolean;
}

export interface InboxSyncStateDto {
  state: 'initial' | 'syncing' | 'synced' | 'error';
  progress?: number;
  syncedAt?: number;
  messagesCount?: number;
  error?: string;
}

export interface InboxChatSummaryDto {
  chatId: string;
  lastMessage: InboxMessageDto;
  totalMessages: number;
  /** CRM contact matched by phone (1:1 chats only), when the tenant has one. */
  contact: InboxContactMatchDto | null;
  /** Resolved display name (CRM contact > group subject > saved name/pushname > phone). */
  displayName: string;
  isGroup: boolean;
  /** Canonical PN JID digits when this chat is a LID with a known mapping (real phone number). */
  resolvedPhone?: string;
  /** WhatsApp portrait URL when the gate has fetched it. */
  avatarUrl?: string;
  /** Saved WhatsApp name or pushName (before CRM-contact resolution). */
  whatsappName?: string;
  /** Não lidas vindas do contato (badge na lista). Opcional: gate antigo não expõe. */
  unreadCount?: number;
  /** Origem da última mensagem, quando conhecida no CRM. */
  origin?: MessageOrigin | null;
}

export interface InboxChatsPageDto {
  chats: InboxChatSummaryDto[];
  pagination: { limit: number; offset: number; total: number };
  sync?: InboxSyncStateDto;
}

export interface InboxMessagesPageDto {
  messages: InboxMessageDto[];
  sync?: InboxSyncStateDto;
}

export interface InboxGroupDto {
  jid: string;
  subject: string;
}

export interface UnifiedConversationDto {
  chatId: string;
  connectionId: string;
  instanceColor: string;
  instancePhone: string | null;
  instanceName: string;
  icon: 'whatsapp';
  lastMessage: InboxMessageDto;
  totalMessages: number;
  contact: InboxContactMatchDto | null;
  displayName: string;
  isGroup: boolean;
  resolvedPhone?: string;
  avatarUrl?: string;
  whatsappName?: string;
  unreadCount?: number;
  /** Conversa sintética do chat de teste da IA (conexão `ai-test`): sem WhatsApp real; clicar reabre o teste. */
  isTest?: boolean;
  /** Agente do teste dono desta conversa (quando `isTest`). */
  testAgentId?: string | null;
}

export interface UnifiedConversationsPageDto {
  conversations: UnifiedConversationDto[];
  pagination: { limit: number; offset: number; total: number };
  /** Per-connection history-sync state (keyed by connectionId) for progress feedback. */
  syncByConnection?: Record<string, InboxSyncStateDto>;
}

export const sendInboxMessageSchema = z.object({
  text: z.string().trim().min(1, 'Mensagem vazia').max(4096),
  replyToId: z.string().trim().min(1).max(256).optional(),
});

export const sendInboxMediaSchema = z.object({
  caption: z.string().trim().max(4096).optional(),
  replyToId: z.string().trim().min(1).max(256).optional(),
});

export const inboxReadSchema = z.object({
  ids: z.array(z.string().min(1).max(256)).min(1).max(100),
});

export const editInboxMessageSchema = z.object({
  text: z.string().trim().min(1, 'Mensagem vazia').max(4096),
});

export type EditInboxMessageInput = z.infer<typeof editInboxMessageSchema>;
export type SendInboxMessageInput = z.infer<typeof sendInboxMessageSchema>;
export type SendInboxMediaInput = z.infer<typeof sendInboxMediaSchema>;
export type InboxReadInput = z.infer<typeof inboxReadSchema>;

// IA no inbox (agente por usuário-sombra kind='ai'; actor RBAC = owner criador)
export const aiChatModes = ['off', 'ai', 'human', 'handoff'] as const;
export type AiChatMode = (typeof aiChatModes)[number];

export const followUpStatuses = ['pending', 'sending', 'sent', 'cancelled', 'failed'] as const;
export type FollowUpStatus = (typeof followUpStatuses)[number];

export const aiModelCapabilities = ['text', 'vision', 'audio'] as const;
export type AiModelCapability = (typeof aiModelCapabilities)[number];

export const aiModelCapabilityLabels: Record<AiModelCapability, string> = {
  text: 'Texto',
  vision: 'Visão/Imagem',
  audio: 'Áudio',
};

export interface AiModelCatalogEntry {
  id: string;
  label: string;
  provider: AiGovernanceProviderId;
  capabilities: AiModelCapability[];
}

/**
 * Catálogo único de modelos exibido no seletor de agentes e na governança SaaS.
 * Contém apenas o modelo realmente suportado/configurado no ambiente
 * (`AI_MODEL=gemini/gemini-3.5-flash-lite`): nada de modelos fictícios de
 * provedores não configurados. Liberado globalmente para todos os planos.
 */
export const aiModelCatalog: readonly AiModelCatalogEntry[] = [
  { id: 'gemini/gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', provider: 'gemini', capabilities: ['text', 'vision', 'audio'] },
];

export function aiModelCapabilitiesFor(modelId: string): AiModelCapability[] {
  return aiModelCatalog.find((model) => model.id === modelId)?.capabilities ?? ['text'];
}

export interface AiAgentDto {
  id: string;
  userId: string;
  name: string;
  model: string;
  /** Modelo alternativo quando o primário falha/esgota tentativas (opcional). */
  fallbackModel: string | null;
  instructions: string;
  kbFileName: string | null;
  hasKnowledge: boolean;
  enabled: boolean;
  /** Teto (centavos) p/ `create_deal` da IA; 0 = deal apenas sem valor. */
  maxDealValueCents: number;
  ownerId: string;
  ownerName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiChatStateDto {
  id: string;
  connectionId: string;
  chatId: string;
  contactId: string | null;
  agentId: string | null;
  /** Nome do agente vinculado (preenchido no join, sem N+1). */
  agentName: string | null;
  mode: AiChatMode;
  handoffReason: string | null;
  /** true enquanto o AiRunnerService tem execução atual para connectionId+chatId. */
  processing: boolean;
  lastIncomingAt: string | null;
  updatedAt: string;
}

export const aiCopilotActions = ['suggest', 'analyze', 'rewrite'] as const;
export type AiCopilotAction = (typeof aiCopilotActions)[number];

/** Copilot do inbox: gera texto para o atendente revisar — nunca envia. */
export const aiCopilotActionSchema = z.object({
  action: z.enum(aiCopilotActions),
  draft: z.string().trim().max(4096).optional(),
}).refine((data) => data.action !== 'rewrite' || !!data.draft, {
  message: 'Informe o texto a melhorar.',
  path: ['draft'],
});
export type AiCopilotActionInput = z.infer<typeof aiCopilotActionSchema>;

export interface AiCopilotResultDto {
  action: AiCopilotAction;
  /** Rascunho utilizável; em `analyze`, o resumo da conversa. */
  text: string;
  summary?: string;
  intent?: string;
  sentiment?: string;
  nextStep?: string;
}

export interface FollowUpDto {
  id: string;
  contactId: string | null;
  connectionId: string;
  chatId: string;
  message: string;
  runAt: string;
  status: FollowUpStatus;
  createdBy: string;
  createdAt: string;
}

const aiAgentNameSchema = z.string().trim().min(1, 'Informe o nome do agente.').max(120);
const aiAgentModelSchema = z.string().trim().min(1, 'Informe o modelo.').max(120);
const aiAgentInstructionsSchema = z.string().trim().max(20000);

/** Teto de valor (centavos) que a IA pode lançar num deal; 0 = sem valor. */
export const aiAgentMaxDealValueSchema = z.number().int().min(0).max(1_000_000_000_000);

export const createAiAgentSchema = z.object({
  name: aiAgentNameSchema,
  /** Opcional: sem modelo explícito o servidor usa AI_MODEL (configuração de ambiente). */
  model: aiAgentModelSchema.optional(),
  fallbackModel: aiAgentModelSchema.nullable().optional(),
  instructions: aiAgentInstructionsSchema.optional(),
  maxDealValueCents: aiAgentMaxDealValueSchema.optional(),
});

export const updateAiAgentSchema = z.object({
  name: aiAgentNameSchema.optional(),
  model: aiAgentModelSchema.optional(),
  fallbackModel: aiAgentModelSchema.nullable().optional(),
  instructions: aiAgentInstructionsSchema.optional(),
  maxDealValueCents: aiAgentMaxDealValueSchema.optional(),
  enabled: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, { message: 'Informe ao menos um campo para atualizar' });

export const setConnectionAiAgentSchema = z.object({
  agentId: z.string().min(1).nullable(),
});

/** Simulação/teste da IA no inbox: histórico fictício enviado a cada turno; última mensagem é do cliente de teste. */
export const aiSimulationRoles = ['customer', 'ai', 'human'] as const;
export type AiSimulationRole = (typeof aiSimulationRoles)[number];

export const aiSimulationAttachmentKinds = ['image', 'audio'] as const;
export type AiSimulationAttachmentKind = (typeof aiSimulationAttachmentKinds)[number];

/**
 * Anexo da simulação: metadados + `data` (dataURL/base64 com os bytes) para a
 * requisição multimodal chegar ao modelo — sem os bytes a IA só vê um rótulo
 * "[imagem]" e tende a pedir handoff por "falta de contexto".
 */
export const aiSimulationAttachmentSchema = z.object({
  kind: z.enum(aiSimulationAttachmentKinds),
  mime: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(160).optional(),
  size: z.number().int().nonnegative().max(25 * 1024 * 1024).optional(),
  data: z.string().max(12_000_000).optional(),
});
export type AiSimulationAttachmentInput = z.infer<typeof aiSimulationAttachmentSchema>;

export const aiSimulationMessageSchema = z.object({
  role: z.enum(aiSimulationRoles),
  text: z.string().trim().max(4096).default(''),
  attachment: aiSimulationAttachmentSchema.optional(),
}).refine((data) => data.text.length > 0 || Boolean(data.attachment), {
  message: 'Mensagem vazia',
  path: ['text'],
});

export const aiSimulationSchema = z.object({
  agentId: z.string().min(1, 'Informe o agente de IA.'),
  /** Contato de teste (origem 'Teste') criado em turno anterior; validado no servidor (tenant + escopo + origem). */
  testContactId: z.string().min(1).optional(),
  messages: z.array(aiSimulationMessageSchema).min(1, 'Informe ao menos uma mensagem.').max(40),
}).refine((data) => data.messages[data.messages.length - 1]?.role === 'customer', {
  message: 'A última mensagem deve ser do cliente de teste.',
  path: ['messages'],
});
export type AiSimulationInput = z.infer<typeof aiSimulationSchema>;

/** Ação executada sobre o contato/conversa de teste (efeito real no CRM, sem WhatsApp). */
export interface AiSimulationActionDto {
  tool: string;
  summary: string;
}

export const aiLlmOutcomes = ['ok', 'empty', 'length', 'provider_error', 'timeout', 'no_tools', 'no_choice'] as const;
export type AiLlmOutcome = (typeof aiLlmOutcomes)[number];

export interface AiSimulationStepDto {
  step: number;
  attempt: number;
  model: string;
  outcome: AiLlmOutcome;
  finishReason: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  latencyMs: number;
  toolCallCount: number;
  error: string | null;
}

export interface AiSimulationToolCallDto {
  step: number;
  id: string;
  tool: string;
  arguments: string;
  result: unknown;
  error: string | null;
}

export interface AiSimulationInspectorDto {
  /** System prompt compilado (estático por agente: persona + instruções + KB).
   *  Histórico e contexto dinâmico NÃO entram aqui — vão no array de mensagens,
   *  o que mantém o prefixo cacheável (prompt caching) turno a turno. */
  prompt: string;
  model: string;
  steps: AiSimulationStepDto[];
  toolCalls: AiSimulationToolCallDto[];
}

export interface AiSimulationTestContactDto {
  id: string;
  name: string;
  type: 'Lead' | 'Cliente';
  phone: string;
}

export interface AiSimulationResultDto {
  agentId: string;
  agentName: string;
  /** Textos que a IA enviaria ao cliente via send_text_message (nunca enviados ao WhatsApp real). */
  replies: string[];
  /** Tools de efeito (contato/deal/nota/aprovação/follow-up/handoff) executadas de verdade no contato de teste. */
  actions: AiSimulationActionDto[];
  handoffReason: string | null;
  /** Contato de teste vinculado ao fim do turno (null se a IA ainda não criou nenhum). */
  testContact: AiSimulationTestContactDto | null;
  /** Telemetria real da última execução para o Modo Inspetor. */
  inspector: AiSimulationInspectorDto;
}

/**
 * Timeline "harness" do chat: eventos do agente intercalados cronologicamente
 * com as mensagens normais (texto/áudio/imagem/sticker) no inbox real e no
 * simulador. No simulador nascem da telemetria real (`AiSimulationToolCallDto`);
 * no chat real, das transições observáveis (estado da IA, contato, follow-ups).
 */
export const chatEventKinds = ['TOOL_CALL', 'HANDOFF', 'FOLLOW_UP', 'AGENT_SWITCH'] as const;
export type ChatEventKind = (typeof chatEventKinds)[number];

export interface ChatTimelineEventDto {
  id: string;
  kind: ChatEventKind;
  /** Epoch ms — posição cronológica no fluxo da conversa. */
  timestamp: number;
  /** TOOL_CALL: nome da ferramenta executada (ex.: create_contact). */
  tool?: string | undefined;
  /** TOOL_CALL: desfecho da execução. */
  status?: 'running' | 'ok' | 'error' | undefined;
  /** Resumo curto, em linguagem do operador (ex.: `Contato "Maria" criado`). */
  summary?: string | undefined;
  /** HANDOFF: motivo do transbordo para atendimento humano. */
  reason?: string | undefined;
  /** FOLLOW_UP: quando o retorno dispara (ISO) + texto programado em `summary`. */
  runAt?: string | undefined;
  /** AGENT_SWITCH: agente que assumiu a conversa. */
  agentName?: string | undefined;
  /** Detalhe expansível (argumentos/resultado resumido da tool), já serializado. */
  detail?: string | undefined;
}

export const setAiChatModeSchema = z.object({
  mode: z.enum(aiChatModes),
  agentId: z.string().min(1).nullable().optional(),
}).refine((data) => data.mode !== 'ai' || !!data.agentId, {
  message: 'Informe o agente para ligar a IA nesta conversa.',
  path: ['agentId'],
});

/** GET /api/ai/chats/states: `chatIds` vem como CSV (máx. 200) num único
 *  query param; o schema já devolve o array normalizado e validado. */
export const chatStatesQuerySchema = z.object({
  connectionId: z.string().min(1, 'Informe a conexão.'),
  chatIds: z
    .string()
    .trim()
    .min(1, 'Informe ao menos um chat.')
    .transform((value) =>
      value.split(',').map((id) => id.trim()).filter(Boolean),
    )
    .pipe(z.array(z.string().min(1).max(256, 'ID de chat muito longo.')).max(200, 'Máximo de 200 chats por consulta.')),
});
export type ChatStatesQueryInput = z.infer<typeof chatStatesQuerySchema>;

export const createFollowUpSchema = z.object({
  connectionId: z.string().min(1),
  chatId: z.string().trim().min(1).max(256),
  contactId: z.string().min(1).optional(),
  message: z.string().trim().min(1, 'Mensagem vazia').max(4096),
  runAt: z.iso.datetime({ offset: true }),
});

export const createContactFromChatSchema = z.object({
  name: z.string().trim().min(2, 'Informe ao menos 2 caracteres.').max(160, 'Nome muito longo (máx. 160).'),
  phone: z.string().trim().min(8, 'Telefone curto demais: informe DDD + número.').max(20).regex(/^[0-9+()\- ]+$/, 'Informe um número válido com DDD, ex.: 11 99999-9999.'),
  type: z.enum(['Lead', 'Cliente']).default('Lead'),
});

export type CreateAiAgentInput = z.infer<typeof createAiAgentSchema>;
export type UpdateAiAgentInput = z.infer<typeof updateAiAgentSchema>;
export type SetConnectionAiAgentInput = z.infer<typeof setConnectionAiAgentSchema>;
export type SetAiChatModeInput = z.infer<typeof setAiChatModeSchema>;
export type CreateFollowUpInput = z.infer<typeof createFollowUpSchema>;
export type CreateContactFromChatInput = z.infer<typeof createContactFromChatSchema>;

/** Retorno do upload de base de conhecimento (kb truncada = chars originais > limite guardado). */
export interface AiKnowledgeUploadResultDto {
  agent: AiAgentDto;
  truncated: boolean;
  originalChars: number;
}

/** Item unificado do calendário (GET /agenda): tarefa existente ou follow-up da IA. */
export type AgendaItemDto =
  | { kind: 'task'; id: string; title: string; scheduledDate: string; done: boolean; contactId: string | null; chatId: string | null; status: string }
  | { kind: 'follow_up'; id: string; message: string; runAt: string; contactId: string | null; chatId: string; status: FollowUpStatus };
