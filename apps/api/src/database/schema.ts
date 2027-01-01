import type {
  AiGovernanceProviderId,
  AiPlanTier,
  DataScope,
  DealStatus,
  FinanceEntryKind,
  FinanceEntryType,
  FinanceFrequency,
  FinanceInstallmentStatus,
  FinancialStatus,
  Permission,
  Plan,
} from '@avantcrm/contracts';
import { relations, sql } from 'drizzle-orm';
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const tenants = sqliteTable('tenants', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  documentType: text('document_type').$type<'CNPJ' | 'CPF'>().notNull().default('CNPJ'),
  cnpj: text('cnpj'),
  cpf: text('cpf'),
  ownerName: text('owner_name').notNull().default(''),
  plan: text('plan').$type<Plan>().notNull().default('Enterprise'),
  mrrCents: integer('mrr_cents').notNull().default(0),
  status: text('status').$type<'EM DIA' | 'TRIAL' | 'ATRASADO'>().notNull().default('EM DIA'),
  trialDays: integer('trial_days').notNull().default(0),
  trialEndsAt: text('trial_ends_at'),
  maxUsers: integer('max_users').notNull().default(25),
  maxDeals: integer('max_deals').notNull().default(500),
  maxFunnels: integer('max_funnels').notNull().default(5),
  maxApiCalls: integer('max_api_calls').notNull().default(50_000),
  modules: text('modules', { mode: 'json' }).$type<{ financeiro: boolean; equipe: boolean; exportCsv: boolean }>().notNull().default({ financeiro: true, equipe: true, exportCsv: true }),
  createdAt: text('created_at').notNull(),
});

export const teams = sqliteTable('teams', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  name: text('name').notNull(),
  desc: text('desc').notNull().default(''),
  color: text('color').notNull().default('#FA541C'),
  managerId: text('manager_id'),
});

export const roles = sqliteTable('roles', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  name: text('name').notNull(),
  level: integer('level').$type<1 | 2 | 3 | 4>().notNull(),
  dataScope: text('data_scope').$type<DataScope>().notNull(),
  permissions: text('permissions', { mode: 'json' }).$type<Permission[]>().notNull(),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  roleId: text('role_id').notNull().references(() => roles.id),
  email: text('email').notNull(),
  name: text('name').notNull(),
  initials: text('initials').notNull(),
  color: text('color').notNull(),
  isSuperAdmin: integer('is_super_admin', { mode: 'boolean' }).notNull().default(false),
  kind: text('kind', { enum: ['human', 'ai'] }).notNull().default('human'),
  passwordHash: text('password_hash').notNull(),
  managerId: text('manager_id'),
  lastLoginAt: text('last_login_at'),
  lastSeenAt: text('last_seen_at'),
}, (table) => [
  uniqueIndex('users_email_unique').on(table.email),
  index('users_tenant_team_idx').on(table.tenantId, table.teamId),
]);

export const companies = sqliteTable('companies', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  razao: text('razao').notNull(),
  documentType: text('document_type').$type<'CNPJ' | 'CPF'>().notNull().default('CNPJ'),
  cnpj: text('cnpj'),
  cpf: text('cpf'),
  segment: text('segment').notNull(),
}, (table) => [
  uniqueIndex('companies_tenant_document_unique').on(table.tenantId, table.documentType, table.cnpj, table.cpf),
]);

export const contacts = sqliteTable('contacts', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  companyPjId: text('company_pj_id').references(() => companies.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  roleTitle: text('role_title').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  type: text('type').$type<'Lead' | 'Cliente'>().notNull(),
  origin: text('origin').notNull().default('Direto'),
  documentType: text('document_type').$type<'CNPJ' | 'CPF'>(),
  cnpj: text('cnpj'),
  cpf: text('cpf'),
}, (table) => [
  index('contacts_tenant_owner_idx').on(table.tenantId, table.ownerId),
]);

/** Último toque real por contato (WhatsApp/ligação/e-mail/nota/tarefa).
 *  Alimenta a coluna ÚLTIMO, a view "Sem retorno há 7d" e o HISTÓRICO. */
export const contactTouches = sqliteTable('contact_touches', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  contactId: text('contact_id').notNull().references(() => contacts.id),
  channel: text('channel').notNull(),
  summary: text('summary').notNull().default(''),
  at: text('at').notNull(),
  actorId: text('actor_id'),
}, (table) => [
  index('touches_tenant_contact_idx').on(table.tenantId, table.contactId),
]);

export const funnels = sqliteTable('funnels', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  name: text('name').notNull(),
  dot: text('dot').notNull(),
});

export const stages = sqliteTable('stages', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  funnelId: text('funnel_id').notNull().references(() => funnels.id),
  name: text('name').notNull(),
  position: integer('position').notNull(),
});

export const stageRequirements = sqliteTable('stage_requirements', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  stageId: text('stage_id').notNull().references(() => stages.id),
  key: text('key').notNull(),
  label: text('label').notNull(),
  position: integer('position').notNull(),
}, (table) => [
  primaryKey({ columns: [table.stageId, table.key] }),
]);

export const checklistCatalog = sqliteTable('checklist_catalog', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  key: text('key').notNull(),
  label: text('label').notNull(),
  position: integer('position').notNull(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.key] }),
]);

export const deals = sqliteTable('deals', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  funnelId: text('funnel_id').notNull().references(() => funnels.id),
  stageId: text('stage_id').notNull().references(() => stages.id),
  contactId: text('contact_id').notNull().references(() => contacts.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  title: text('title').notNull(),
  valueCents: integer('value_cents').notNull(),
  stalledDays: integer('stalled_days').notNull().default(0),
  finStatus: text('fin_status').$type<FinancialStatus>().notNull(),
  status: text('status').$type<DealStatus>().notNull(),
  channel: text('channel').notNull().default('Direto'),
  createdAt: text('created_at').notNull(),
  closedAt: text('closed_at'),
}, (table) => [
  index('deals_tenant_owner_idx').on(table.tenantId, table.ownerId),
  index('deals_tenant_stage_idx').on(table.tenantId, table.stageId),
]);

export const checklistItems = sqliteTable('checklist_items', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  dealId: text('deal_id').notNull().references(() => deals.id),
  key: text('key').notNull(),
  label: text('label').notNull(),
  done: integer('done', { mode: 'boolean' }).notNull(),
  position: integer('position').notNull(),
}, (table) => [
  primaryKey({ columns: [table.dealId, table.key] }),
  index('checklist_tenant_deal_idx').on(table.tenantId, table.dealId),
]);

export const dealHistory = sqliteTable('deal_history', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  dealId: text('deal_id').notNull().references(() => deals.id),
  at: text('at').notNull(),
  actorId: text('actor_id').notNull().references(() => users.id),
  actor: text('actor').notNull(),
  actorRole: text('actor_role').notNull(),
  type: text('type').$type<'CREATE' | 'STAGE' | 'CHECKLIST' | 'NOTE' | 'FINANCE' | 'VALUE' | 'PRODUCT' | 'EDIT' | 'GUARD_BLOCK' | 'OUTCOME'>().notNull(),
  summary: text('summary').notNull(),
  detail: text('detail').notNull(),
}, (table) => [
  index('history_tenant_deal_idx').on(table.tenantId, table.dealId),
]);

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  userId: text('user_id').notNull().references(() => users.id),
  impersonateTenantId: text('impersonate_tenant_id'),
  expiresAt: integer('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('sessions_user_idx').on(table.userId),
]);

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  name: text('name').notNull(),
  priceCents: integer('price_cents').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
}, (table) => [
  index('products_tenant_idx').on(table.tenantId),
]);

export const dealProducts = sqliteTable('deal_products', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  dealId: text('deal_id').notNull().references(() => deals.id),
  productId: text('product_id').notNull().references(() => products.id),
  name: text('name').notNull(),
  priceCents: integer('price_cents').notNull(),
  quantity: integer('quantity').notNull().default(1),
}, (table) => [
  index('deal_products_deal_idx').on(table.dealId),
]);

export const dealNotes = sqliteTable('deal_notes', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  dealId: text('deal_id').notNull().references(() => deals.id),
  authorId: text('author_id').notNull().references(() => users.id),
  author: text('author').notNull(),
  text: text('text').notNull(),
  at: text('at').notNull(),
}, (table) => [
  index('deal_notes_deal_idx').on(table.dealId),
]);

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  title: text('title').notNull(),
  notes: text('notes').notNull().default(''),
  priority: text('priority').$type<'Alta' | 'Média' | 'Baixa'>().notNull().default('Média'),
  assigneeId: text('assignee_id').notNull().references(() => users.id),
  dealId: text('deal_id').references(() => deals.id),
  group: text('group').$type<'Em Execução Hoje' | 'Liderança e SLA' | 'Backlog da Semana'>().notNull().default('Em Execução Hoje'),
  scheduledDate: text('scheduled_date').notNull(),
  startHour: integer('start_hour').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  elapsedSeconds: integer('elapsed_seconds').notNull().default(0),
  runningSince: text('running_since'),
  done: integer('done', { mode: 'boolean' }).notNull().default(false),
  createdById: text('created_by_id').notNull().references(() => users.id),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('tasks_tenant_assignee_idx').on(table.tenantId, table.assigneeId),
  index('tasks_tenant_date_idx').on(table.tenantId, table.scheduledDate),
]);

export const taskSubtasks = sqliteTable('task_subtasks', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull().references(() => tasks.id),
  text: text('text').notNull(),
  done: integer('done', { mode: 'boolean' }).notNull().default(false),
  position: integer('position').notNull().default(0),
}, (table) => [
  index('task_subtasks_task_idx').on(table.taskId),
]);

export const invites = sqliteTable('invites', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  kind: text('kind').$type<'INTERNAL' | 'COMPANY'>().notNull(),
  token: text('token').notNull(),
  email: text('email'),
  roleId: text('role_id'),
  teamId: text('team_id'),
  plan: text('plan').$type<Plan>(),
  maxUsers: integer('max_users'),
  maxDeals: integer('max_deals'),
  maxFunnels: integer('max_funnels'),
  trialDays: integer('trial_days'),
  companyName: text('company_name'),
  documentType: text('document_type').$type<'CNPJ' | 'CPF'>(),
  cnpj: text('cnpj'),
  cpf: text('cpf'),
  expiresAt: text('expires_at').notNull(),
  acceptedAt: text('accepted_at'),
  createdById: text('created_by_id').notNull().references(() => users.id),
  createdAt: text('created_at').notNull(),
}, (table) => [
  uniqueIndex('invites_token_unique').on(table.token),
  index('invites_tenant_idx').on(table.tenantId),
]);

export const platformInvoices = sqliteTable('platform_invoices', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  amountCents: integer('amount_cents').notNull(),
  status: text('status').$type<'PAGA' | 'PENDENTE' | 'ATRASADA'>().notNull(),
  issuedAt: text('issued_at').notNull(),
  dueAt: text('due_at').notNull(),
  paidAt: text('paid_at'),
}, (table) => [
  index('platform_invoices_tenant_idx').on(table.tenantId),
]);

export const platformAiSettings = sqliteTable('platform_ai_settings', {
  id: text('id').primaryKey(),
  embeddedEnabled: integer('embedded_enabled', { mode: 'boolean' }).notNull().default(true),
  fallbackModel: text('fallback_model'),
  modelsByPlan: text('models_by_plan', { mode: 'json' }).$type<Record<AiPlanTier, string[]>>().notNull(),
  updatedAt: text('updated_at').notNull(),
  updatedById: text('updated_by_id'),
});

export const platformAiProviderKeys = sqliteTable('platform_ai_provider_keys', {
  provider: text('provider').$type<AiGovernanceProviderId>().primaryKey(),
  apiKeyEncrypted: text('api_key_encrypted'),
  apiKeyHint: text('api_key_hint'),
  baseUrl: text('base_url'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  updatedAt: text('updated_at').notNull(),
});

export const auditLogs = sqliteTable('audit_logs', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id'),
  actorId: text('actor_id'),
  actorName: text('actor_name').notNull(),
  action: text('action').notNull(),
  detail: text('detail').notNull(),
  at: text('at').notNull(),
}, (table) => [
  index('audit_logs_at_idx').on(table.at),
]);

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  userId: text('user_id').references(() => users.id),
  type: text('type').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  at: text('at').notNull(),
  readAt: text('read_at'),
}, (table) => [
  index('notifications_tenant_idx').on(table.tenantId),
]);

export const releaseReads = sqliteTable('release_reads', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  userId: text('user_id').notNull().references(() => users.id),
  version: text('version').notNull(),
  readAt: text('read_at').notNull(),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.userId, table.version] }),
  index('release_reads_tenant_user_idx').on(table.tenantId, table.userId),
  index('release_reads_version_idx').on(table.version),
]);
export const tenantUsage = sqliteTable('tenant_usage', {
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  day: text('day').notNull(),
  apiCalls: integer('api_calls').notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.tenantId, table.day] }),
]);

export const channelConnections = sqliteTable('channel_connections', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  instance: text('instance').notNull(),
  provider: text('provider', { enum: ['baileygate', 'instagram'] }).notNull().default('baileygate'),
  baseUrl: text('base_url').notNull(),
  aiAgentId: text('ai_agent_id').references(() => aiAgents.id),
  webhookSecret: text('webhook_secret'),
  apiKeyEncrypted: text('api_key_encrypted'),
  phone: text('phone'),
  color: text('color').notNull().default('#2563EB'),
  status: text('status', { enum: ['connected', 'disconnected', 'error', 'connecting'] }).notNull().default('connecting'),
  createdAt: text('created_at').notNull(),
  deletedAt: text('deleted_at'),
}, (table) => [
  index('channel_connections_tenant_idx').on(table.tenantId),
  index('channel_connections_owner_idx').on(table.ownerId),
]);

export const campaigns = sqliteTable('campaigns', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  teamId: text('team_id').notNull().references(() => teams.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  connectionId: text('connection_id').notNull().references(() => channelConnections.id),
  name: text('name').notNull(),
  status: text('status', { enum: ['generating', 'awaiting_review', 'running', 'paused', 'finished'] }).notNull().default('generating'),
  sourceType: text('source_type', { enum: ['csv', 'contacts'] }).notNull(),
  dailyLimit: integer('daily_limit').notNull().default(10),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  messageVariants: text('message_variants', { mode: 'json' }).notNull().$type<string[]>(),
  aiAgentId: text('ai_agent_id').references(() => aiAgents.id),
  /** Agente de resposta automática: nulo = campanha não força IA nas respostas. */
  replyAiAgentId: text('reply_ai_agent_id').references(() => aiAgents.id),
  sendMode: text('send_mode', { enum: ['template', 'ai'] }).notNull().default('template'),
  reviewMode: text('review_mode', { enum: ['required', 'auto'] }).notNull().default('required'),
  aiBriefing: text('ai_briefing'),
  startsAt: text('starts_at'),
  windowStartHour: integer('window_start_hour'),
  windowEndHour: integer('window_end_hour'),
  blockedUntil: text('blocked_until'),
  skipLandlines: integer('skip_landlines', { mode: 'boolean' }).notNull().default(false),
  skipAlreadyMessaged: integer('skip_already_messaged', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  index('campaigns_tenant_idx').on(table.tenantId),
  index('campaigns_connection_idx').on(table.connectionId),
  index('campaigns_status_idx').on(table.status),
  index('campaigns_owner_idx').on(table.ownerId),
  index('campaigns_team_idx').on(table.teamId),
]);

export const campaignRecipients = sqliteTable('campaign_recipients', {
  id: text('id').primaryKey(),
  campaignId: text('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  contactId: text('contact_id').references(() => contacts.id),
  phone: text('phone').notNull(),
  chatId: text('chat_id').notNull(),
  context: text('context', { mode: 'json' }).notNull().$type<Record<string, string>>(),
  status: text('status', { enum: ['pending', 'sending', 'sent', 'delivered', 'viewed', 'failed', 'replied', 'awaiting_review', 'rejected', 'skipped'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  chosenVariant: text('chosen_variant'),
  renderedMessage: text('rendered_message'),
  reviewStatus: text('review_status', { enum: ['none', 'awaiting', 'approved', 'rejected'] }).notNull().default('none'),
  aiMessage: text('ai_message'),
  reviewedAt: text('reviewed_at'),
  repliedAt: text('replied_at'),
  providerMessageId: text('provider_message_id'),
  sentAt: text('sent_at'),
  deliveredAt: text('delivered_at'),
  viewedAt: text('viewed_at'),
  lastError: text('last_error'),
}, (table) => [
  index('campaign_recipients_campaign_idx').on(table.campaignId),
  index('campaign_recipients_status_idx').on(table.status),
  index('campaign_recipients_phone_idx').on(table.phone),
  uniqueIndex('campaign_recipients_campaign_phone_unique').on(table.campaignId, table.phone),
]);

export const campaignEvents = sqliteTable('campaign_events', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  connectionId: text('connection_id').notNull().references(() => channelConnections.id),
  campaignId: text('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  recipientId: text('recipient_id').references(() => campaignRecipients.id, { onDelete: 'cascade' }),
  providerMessageId: text('provider_message_id'),
  event: text('event', { enum: ['generated', 'sent', 'delivered', 'viewed', 'replied', 'failed', 'skipped', 'reviewed', 'rejected'] }).notNull(),
  source: text('source', { enum: ['webhook', 'worker', 'manual'] }).notNull(),
  occurredAt: text('occurred_at').notNull(),
  payload: text('payload', { mode: 'json' }),
}, (table) => [
  index('campaign_events_campaign_idx').on(table.campaignId),
  index('campaign_events_occurred_idx').on(table.occurredAt),
  index('campaign_events_provider_idx').on(table.providerMessageId),
  uniqueIndex('campaign_events_conn_provider_event_unique').on(table.connectionId, table.providerMessageId, table.event).where(sql`${table.providerMessageId} IS NOT NULL`),
]);

export const aiAgents = sqliteTable('ai_agents', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  userId: text('user_id').notNull().references(() => users.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  model: text('model').notNull(),
  fallbackModel: text('fallback_model'),
  instructions: text('instructions').notNull().default(''),
  kbText: text('kb_text').notNull().default(''),
  kbFileName: text('kb_file_name'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  maxDealValueCents: integer('max_deal_value_cents').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('ai_agents_user_unique').on(table.userId),
  index('ai_agents_tenant_idx').on(table.tenantId),
  index('ai_agents_owner_idx').on(table.ownerId),
]);

export const aiChatState = sqliteTable('ai_chat_state', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  connectionId: text('connection_id').notNull().references(() => channelConnections.id),
  chatId: text('chat_id').notNull(),
  contactId: text('contact_id').references(() => contacts.id),
  agentId: text('agent_id').references(() => aiAgents.id),
  mode: text('mode', { enum: ['off', 'ai', 'human', 'handoff'] }).notNull().default('off'),
  handoffReason: text('handoff_reason'),
  lastSeenProviderMsgId: text('last_seen_provider_msg_id'),
  lastIncomingAt: text('last_incoming_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, (table) => [
  uniqueIndex('ai_chat_state_connection_chat_unique').on(table.connectionId, table.chatId),
  index('ai_chat_state_tenant_idx').on(table.tenantId),
]);

export const messageOrigins = sqliteTable('message_origins', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  connectionId: text('connection_id').notNull().references(() => channelConnections.id),
  providerMessageId: text('provider_message_id').notNull(),
  origin: text('origin', { enum: ['human', 'ai', 'campaign'] }).notNull(),
  actorId: text('actor_id').references(() => users.id),
  createdAt: text('created_at').notNull(),
}, (table) => [
  uniqueIndex('message_origins_connection_provider_unique').on(table.connectionId, table.providerMessageId),
  index('message_origins_provider_idx').on(table.providerMessageId),
]);

export const followUps = sqliteTable('follow_ups', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  contactId: text('contact_id').references(() => contacts.id),
  connectionId: text('connection_id').notNull().references(() => channelConnections.id),
  chatId: text('chat_id').notNull(),
  message: text('message').notNull(),
  runAt: text('run_at').notNull(),
  status: text('status', { enum: ['pending', 'sending', 'sent', 'cancelled', 'failed'] }).notNull().default('pending'),
  idempotencyKey: text('idempotency_key').unique(),
  attempts: integer('attempts').notNull().default(0),
  createdBy: text('created_by').notNull().references(() => users.id),
  sentAt: text('sent_at'),
  cancelledReason: text('cancelled_reason'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('follow_ups_status_run_idx').on(table.status, table.runAt),
  index('follow_ups_tenant_run_idx').on(table.tenantId, table.runAt),
]);

export const webhookDeliveries = sqliteTable('webhook_deliveries', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').references(() => tenants.id),
  connectionId: text('connection_id').references(() => channelConnections.id),
  providerMessageId: text('provider_message_id'),
  event: text('event').notNull(),
  instance: text('instance').notNull(),
  receivedAt: text('received_at').notNull(),
  processedAt: text('processed_at'),
  status: text('status', { enum: ['received', 'processed', 'ignored', 'failed'] }).notNull(),
  error: text('error'),
}, (table) => [
  uniqueIndex('webhook_deliveries_conn_provider_unique').on(table.connectionId, table.providerMessageId).where(sql`${table.providerMessageId} IS NOT NULL`),
]);

/** Telemetria por chamada ao provedor de IA: cada tentativa (incl. retries) gera uma linha. */
export const aiLlmCalls = sqliteTable('ai_llm_calls', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  agentId: text('agent_id').references(() => aiAgents.id),
  runId: text('run_id').notNull(),
  connectionId: text('connection_id').notNull().references(() => channelConnections.id),
  chatId: text('chat_id').notNull(),
  contactId: text('contact_id').references(() => contacts.id),
  model: text('model').notNull(),
  step: integer('step').notNull(),
  attempt: integer('attempt').notNull(),
  maxCompletionTokens: integer('max_completion_tokens').notNull(),
  finishReason: text('finish_reason'),
  outcome: text('outcome', { enum: ['ok', 'empty', 'length', 'provider_error', 'timeout', 'no_tools', 'no_choice'] }).notNull(),
  promptTokens: integer('prompt_tokens'),
  completionTokens: integer('completion_tokens'),
  totalTokens: integer('total_tokens'),
  contentChars: integer('content_chars').notNull().default(0),
  toolCallCount: integer('tool_call_count').notNull().default(0),
  latencyMs: integer('latency_ms').notNull(),
  error: text('error'),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('ai_llm_calls_run_idx').on(table.runId),
  index('ai_llm_calls_tenant_created_idx').on(table.tenantId, table.createdAt),
  index('ai_llm_calls_created_idx').on(table.createdAt),
]);

export const campaignDailyUsage = sqliteTable('campaign_daily_usage', {
  campaignId: text('campaign_id').notNull().references(() => campaigns.id, { onDelete: 'cascade' }),
  day: text('day').notNull(),
  attempts: integer('attempts').notNull().default(0),
  sent: integer('sent').notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.campaignId, table.day] }),
]);

/** Lançamentos do Meu Financeiro (extrato, agendados, recorrências e parcelamentos). */
export const financeEntries = sqliteTable('finance_entries', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  kind: text('kind').$type<FinanceEntryKind>().notNull(),
  title: text('title').notNull(),
  entity: text('entity').notNull().default(''),
  category: text('category').notNull().default('Serviços'),
  tone: integer('tone').notNull().default(0),
  type: text('type').$type<FinanceEntryType>().notNull(),
  amountCents: integer('amount_cents').notNull(),
  date: text('date').notNull(),
  notes: text('notes').notNull().default(''),
  origin: text('origin').notNull().default('À vista'),
  frequency: text('frequency').$type<FinanceFrequency>(),
  intervalDays: integer('interval_days'),
  active: integer('active', { mode: 'boolean' }).notNull().default(true),
  cycleCount: integer('cycle_count').notNull().default(0),
  current: integer('current'),
  total: integer('total'),
  status: text('status').$type<FinanceInstallmentStatus>(),
  createdById: text('created_by_id').notNull().references(() => users.id),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('finance_entries_tenant_kind_idx').on(table.tenantId, table.kind),
  index('finance_entries_tenant_date_idx').on(table.tenantId, table.date),
]);

export const dealRelations = relations(deals, ({ one, many }) => ({
  contact: one(contacts, { fields: [deals.contactId], references: [contacts.id] }),
  owner: one(users, { fields: [deals.ownerId], references: [users.id] }),
  checklist: many(checklistItems),
  history: many(dealHistory),
}));

export const schema = {
  tenants,
  teams,
  roles,
  users,
  companies,
  contacts,
  contactTouches,
  funnels,
  stages,
  stageRequirements,
  checklistCatalog,
  deals,
  checklistItems,
  dealHistory,
  sessions,
  products,
  dealProducts,
  dealNotes,
  tasks,
  taskSubtasks,
  invites,
  platformInvoices,
  platformAiSettings,
  platformAiProviderKeys,
  auditLogs,
  notifications,
  releaseReads,
  tenantUsage,
  channelConnections,
  campaigns,
  campaignRecipients,
  campaignDailyUsage,
  aiAgents,
  aiChatState,
  messageOrigins,
  followUps,
  webhookDeliveries,
  aiLlmCalls,
  financeEntries,
};
