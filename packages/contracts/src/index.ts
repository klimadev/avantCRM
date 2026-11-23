import { z } from 'zod';

export const dataScopes = ['ALL', 'TEAM', 'OWN'] as const;
export const dealStatuses = ['OPEN', 'WON', 'LOST', 'ARCHIVED'] as const;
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

export type DataScope = (typeof dataScopes)[number];
export type DealStatus = (typeof dealStatuses)[number];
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
  totalVisits: number;
  channels: Array<{ name: string; value: number; percentage: number }>;
}

export interface ApiErrorDto {
  statusCode: number;
  message: string;
  code?: 'STAGE_GUARD' | 'FORBIDDEN_SCOPE' | 'INVALID_STAGE' | 'INVALID_CREDENTIALS';
  missing?: ChecklistItemDto[];
  targetStageId?: string;
}

export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
});

export const createDealSchema = z.object({
  title: z.string().trim().min(3).max(160),
  valueCents: z.number().int().nonnegative().max(1_000_000_000_000),
  contactId: z.string().min(1),
  funnelId: z.string().min(1),
});

export const moveDealSchema = z.object({ targetStageId: z.string().min(1) });
export const checklistSchema = z.object({ done: z.boolean() });
export const outcomeSchema = z.object({ status: z.enum(['WON', 'LOST', 'ARCHIVED']) });

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateDealInput = z.infer<typeof createDealSchema>;
export type MoveDealInput = z.infer<typeof moveDealSchema>;
