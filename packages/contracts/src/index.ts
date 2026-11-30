import { z } from 'zod';

export const dataScopes = ['ALL', 'TEAM', 'OWN'] as const;
export const dealStatuses = ['OPEN', 'WON', 'LOST', 'ARCHIVED'] as const;
export const dealChannels = ['Direto', 'Indicação', 'Orgânico', 'Outbound', 'Parceiro', 'Evento'] as const;
export const financialStatuses = ['NOVO', 'MORNO', 'EM ANÁLISE', 'QUENTE', 'FATURADO'] as const;
export const permissions = [
  'vendas.create',
  'vendas.archive',
  'vendas.funnels',
  'vendas.exportCsv',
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
export const memberStatuses = ['Online', 'Ativo', 'Em tarefa', 'Inativo'] as const;

export type DataScope = (typeof dataScopes)[number];
export type TaskPriority = (typeof taskPriorities)[number];
export type TaskGroup = (typeof taskGroups)[number];
export type PlatformTenantStatus = (typeof platformTenantStatuses)[number];
export type InvoiceStatus = (typeof invoiceStatuses)[number];
export type InviteKind = (typeof inviteKinds)[number];
export type MemberStatus = (typeof memberStatuses)[number];
export type DealStatus = (typeof dealStatuses)[number];
export type DealChannel = (typeof dealChannels)[number];
export type FinancialStatus = (typeof financialStatuses)[number];
export type Permission = (typeof permissions)[number];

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
  cnpj: string;
  segment: string;
}

export interface ContactDto {
  id: string;
  name: string;
  roleTitle: string;
  email: string;
  phone: string;
  type: 'Lead' | 'Cliente';
  ownerId: string;
  companyPjId: string;
  company: CompanyDto;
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

export interface MemberDto {
  id: string;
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
  email: string;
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
  email: string;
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

export interface PlatformTenantDto {
  id: string;
  name: string;
  cnpj: string;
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
}

export interface RegistrationResultDto {
  ok: boolean;
  email: string;
  tenantId: string | null;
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

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  body: string;
  at: string;
  readAt: string | null;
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
  code?: 'STAGE_GUARD' | 'FORBIDDEN_SCOPE' | 'INVALID_STAGE' | 'INVALID_CREDENTIALS' | 'QUOTA_EXCEEDED' | 'TOKEN_EXPIRED' | 'TOKEN_INVALID' | 'CONFLICT' | 'SETUP_UNAVAILABLE';
  missing?: ChecklistItemDto[];
  targetStageId?: string;
}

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
  channel: z.enum(dealChannels).optional(),
});

export const createContactSchema = z.object({
  name: z.string().trim().min(2).max(160),
  roleTitle: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().min(8).max(32),
  type: z.enum(['Lead', 'Cliente']),
  companyPjId: z.string().min(1),
});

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

export const createInviteSchema = z.object({
  kind: z.enum(inviteKinds),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  roleId: z.string().min(1).optional(),
  teamId: z.string().min(1).optional(),
  plan: z.string().trim().min(2).max(40).optional(),
  maxUsers: z.number().int().min(1).max(10_000).optional(),
  maxDeals: z.number().int().min(1).max(1_000_000).optional(),
  maxFunnels: z.number().int().min(1).max(1_000).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  companyName: z.string().trim().min(2).max(160).optional(),
  cnpj: z.string().trim().min(11).max(18).optional(),
});

export const acceptInviteSchema = z.object({
  name: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  companyName: z.string().trim().min(2).max(160).optional(),
  cnpj: z.string().trim().min(11).max(18).optional(),
});

export const createCompanySchema = z.object({
  razao: z.string().trim().min(2).max(160),
  cnpj: z.string().trim().min(11).max(18),
  segment: z.string().trim().min(2).max(80),
});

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
  plan: z.string().trim().min(2).max(40).optional(),
  status: z.enum(platformTenantStatuses).optional(),
  mrrCents: z.number().int().nonnegative().max(1_000_000_000_000).optional(),
  trialDays: z.number().int().min(0).max(365).optional(),
  maxUsers: z.number().int().min(1).max(10_000).optional(),
  maxDeals: z.number().int().min(1).max(1_000_000).optional(),
  maxFunnels: z.number().int().min(1).max(1_000).optional(),
  maxApiCalls: z.number().int().min(1).max(100_000_000).optional(),
});
export const toggleSuperAdminSchema = z.object({ isSuperAdmin: z.boolean() });

export const impersonateSchema = z.object({ tenantId: z.string().min(1) });
export const readNotificationsSchema = z.object({ ids: z.array(z.string().min(1)).max(200).default([]) });
export const commandSearchSchema = z.object({ query: z.string().trim().min(1).max(120) });

export type LoginInput = z.infer<typeof loginSchema>;
export type SetupInput = z.infer<typeof setupSchema>;
export type CreateDealInput = z.infer<typeof createDealSchema>;
export type CreateContactInput = z.infer<typeof createContactSchema>;
export type MoveDealInput = z.infer<typeof moveDealSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type CreateFunnelInput = z.infer<typeof createFunnelSchema>;
export type CreateStageInput = z.infer<typeof createStageSchema>;
export type UpdateStageInput = z.infer<typeof updateStageSchema>;
export type UpdatePlatformTenantInput = z.infer<typeof updatePlatformTenantSchema>;
export type ToggleSuperAdminInput = z.infer<typeof toggleSuperAdminSchema>;
