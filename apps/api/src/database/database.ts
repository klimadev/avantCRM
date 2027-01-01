import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { schema } from './schema.js';

export const DATABASE = Symbol('DATABASE');
export type AppDatabase = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

const migration = `
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  level INTEGER NOT NULL CHECK(level BETWEEN 1 AND 4),
  data_scope TEXT NOT NULL CHECK(data_scope IN ('ALL', 'TEAM', 'OWN')),
  permissions TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  team_id TEXT NOT NULL REFERENCES teams(id),
  role_id TEXT NOT NULL REFERENCES roles(id),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  initials TEXT NOT NULL,
  color TEXT NOT NULL,
  is_super_admin INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'human' CHECK(kind IN ('human', 'ai')),
  password_hash TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);
CREATE INDEX IF NOT EXISTS users_tenant_team_idx ON users(tenant_id, team_id);
CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  razao TEXT NOT NULL,
  cnpj TEXT,
  segment TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  company_pj_id TEXT REFERENCES companies(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('Lead', 'Cliente')),
  origin TEXT NOT NULL DEFAULT 'Direto'
);
CREATE INDEX IF NOT EXISTS contacts_tenant_owner_idx ON contacts(tenant_id, owner_id);
CREATE TABLE IF NOT EXISTS contact_touches (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  contact_id TEXT NOT NULL REFERENCES contacts(id),
  channel TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL,
  actor_id TEXT
);
CREATE INDEX IF NOT EXISTS touches_tenant_contact_idx ON contact_touches(tenant_id, contact_id);
CREATE TABLE IF NOT EXISTS funnels (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  dot TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  name TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS stage_requirements (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  stage_id TEXT NOT NULL REFERENCES stages(id),
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(stage_id, key)
);
CREATE TABLE IF NOT EXISTS checklist_catalog (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(tenant_id, key)
);
CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  funnel_id TEXT NOT NULL REFERENCES funnels(id),
  stage_id TEXT NOT NULL REFERENCES stages(id),
  contact_id TEXT NOT NULL REFERENCES contacts(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  value_cents INTEGER NOT NULL CHECK(value_cents >= 0),
  stalled_days INTEGER NOT NULL DEFAULT 0 CHECK(stalled_days >= 0),
  fin_status TEXT NOT NULL CHECK(fin_status IN ('NOVO', 'MORNO', 'EM ANÁLISE', 'QUENTE', 'FATURADO')),
  status TEXT NOT NULL CHECK(status IN ('OPEN', 'WON', 'LOST', 'ARCHIVED')),
  channel TEXT NOT NULL DEFAULT 'Direto',
  created_at TEXT NOT NULL,
  closed_at TEXT
);
CREATE INDEX IF NOT EXISTS deals_tenant_owner_idx ON deals(tenant_id, owner_id);
CREATE INDEX IF NOT EXISTS deals_tenant_stage_idx ON deals(tenant_id, stage_id);
CREATE TABLE IF NOT EXISTS checklist_items (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  done INTEGER NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY(deal_id, key)
);
CREATE INDEX IF NOT EXISTS checklist_tenant_deal_idx ON checklist_items(tenant_id, deal_id);
CREATE TABLE IF NOT EXISTS deal_history (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  at TEXT NOT NULL,
  actor_id TEXT NOT NULL REFERENCES users(id),
  actor TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('CREATE', 'STAGE', 'CHECKLIST', 'NOTE', 'FINANCE', 'VALUE', 'PRODUCT', 'EDIT', 'GUARD_BLOCK', 'OUTCOME')),
  summary TEXT NOT NULL,
  detail TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS history_tenant_deal_idx ON deal_history(tenant_id, deal_id);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);
CREATE TRIGGER IF NOT EXISTS deal_history_no_update
BEFORE UPDATE ON deal_history BEGIN SELECT RAISE(ABORT, 'deal history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS deal_history_no_delete
BEFORE DELETE ON deal_history BEGIN SELECT RAISE(ABORT, 'deal history is append-only'); END;
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS products_tenant_idx ON products(tenant_id);
CREATE TABLE IF NOT EXISTS deal_products (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK(price_cents >= 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 1)
);
CREATE INDEX IF NOT EXISTS deal_products_deal_idx ON deal_products(deal_id);
CREATE TABLE IF NOT EXISTS deal_notes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  deal_id TEXT NOT NULL REFERENCES deals(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  author TEXT NOT NULL,
  text TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS deal_notes_deal_idx ON deal_notes(deal_id);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL CHECK(priority IN ('Alta','Média','Baixa')),
  assignee_id TEXT NOT NULL REFERENCES users(id),
  deal_id TEXT REFERENCES deals(id),
  "group" TEXT NOT NULL CHECK("group" IN ('Em Execução Hoje','Liderança e SLA','Backlog da Semana')),
  scheduled_date TEXT NOT NULL,
  start_hour INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0),
  elapsed_seconds INTEGER NOT NULL DEFAULT 0,
  running_since TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  created_by_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_tenant_assignee_idx ON tasks(tenant_id, assignee_id);
CREATE INDEX IF NOT EXISTS tasks_tenant_date_idx ON tasks(tenant_id, scheduled_date);
CREATE TABLE IF NOT EXISTS task_subtasks (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id),
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS task_subtasks_task_idx ON task_subtasks(task_id);
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('INTERNAL','COMPANY')),
  token TEXT NOT NULL,
  email TEXT NOT NULL,
  role_id TEXT,
  team_id TEXT,
  plan TEXT,
  max_users INTEGER,
  max_deals INTEGER,
  max_funnels INTEGER,
  trial_days INTEGER,
  company_name TEXT,
  cnpj TEXT,
  expires_at TEXT NOT NULL,
  accepted_at TEXT,
  created_by_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS invites_token_unique ON invites(token);
CREATE INDEX IF NOT EXISTS invites_tenant_idx ON invites(tenant_id);
CREATE TABLE IF NOT EXISTS platform_invoices (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
  status TEXT NOT NULL CHECK(status IN ('PAGA','PENDENTE','ATRASADA')),
  issued_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS platform_invoices_tenant_idx ON platform_invoices(tenant_id);
CREATE TABLE IF NOT EXISTS platform_ai_settings (
  id TEXT PRIMARY KEY,
  embedded_enabled INTEGER NOT NULL DEFAULT 1,
  fallback_model TEXT,
  models_by_plan TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL,
  updated_by_id TEXT
);
CREATE TABLE IF NOT EXISTS platform_ai_provider_keys (
  provider TEXT PRIMARY KEY,
  api_key_encrypted TEXT,
  api_key_hint TEXT,
  base_url TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT,
  actor_id TEXT,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_logs_at_idx ON audit_logs(at);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT REFERENCES users(id),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS notifications_tenant_idx ON notifications(tenant_id);
CREATE TABLE IF NOT EXISTS release_reads (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  version TEXT NOT NULL,
  read_at TEXT NOT NULL,
  PRIMARY KEY(tenant_id, user_id, version)
);
CREATE INDEX IF NOT EXISTS release_reads_tenant_user_idx ON release_reads(tenant_id, user_id);
CREATE INDEX IF NOT EXISTS release_reads_version_idx ON release_reads(version);
CREATE TABLE IF NOT EXISTS tenant_usage (
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  day TEXT NOT NULL,
  api_calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(tenant_id, day)
);
CREATE TABLE IF NOT EXISTS channel_connections (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  instance TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'baileygate',
  base_url TEXT NOT NULL,
  ai_agent_id TEXT REFERENCES ai_agents(id),
  api_key_encrypted TEXT,
  phone TEXT,
  color TEXT NOT NULL DEFAULT '#2563EB',
  status TEXT NOT NULL CHECK(status IN ('connected', 'disconnected', 'error', 'connecting')) DEFAULT 'connecting',
  created_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS channel_connections_tenant_idx ON channel_connections(tenant_id);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  team_id TEXT NOT NULL REFERENCES teams(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('generating', 'awaiting_review', 'running', 'paused', 'finished')) DEFAULT 'generating',
  source_type TEXT NOT NULL CHECK(source_type IN ('csv', 'contacts')),
  daily_limit INTEGER NOT NULL DEFAULT 10,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  message_variants TEXT NOT NULL,
  ai_agent_id TEXT REFERENCES ai_agents(id),
  reply_ai_agent_id TEXT REFERENCES ai_agents(id),
  send_mode TEXT NOT NULL DEFAULT 'template' CHECK(send_mode IN ('template', 'ai')),
  review_mode TEXT NOT NULL DEFAULT 'required' CHECK(review_mode IN ('required', 'auto')),
  ai_briefing TEXT,
  starts_at TEXT,
  window_start_hour INTEGER,
  window_end_hour INTEGER,
  blocked_until TEXT,
  skip_landlines INTEGER NOT NULL DEFAULT 0,
  skip_already_messaged INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS campaigns_tenant_idx ON campaigns(tenant_id);
CREATE INDEX IF NOT EXISTS campaigns_connection_idx ON campaigns(connection_id);
CREATE INDEX IF NOT EXISTS campaigns_status_idx ON campaigns(status);
CREATE INDEX IF NOT EXISTS campaigns_owner_idx ON campaigns(owner_id);
CREATE INDEX IF NOT EXISTS campaigns_team_idx ON campaigns(team_id);
CREATE TABLE IF NOT EXISTS campaign_recipients (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES contacts(id),
  phone TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  context TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending', 'sending', 'sent', 'delivered', 'viewed', 'failed', 'replied', 'awaiting_review', 'rejected', 'skipped')) DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  chosen_variant TEXT,
  rendered_message TEXT,
  review_status TEXT NOT NULL DEFAULT 'none' CHECK(review_status IN ('none', 'awaiting', 'approved', 'rejected')),
  ai_message TEXT,
  reviewed_at TEXT,
  replied_at TEXT,
  provider_message_id TEXT,
  sent_at TEXT,
  delivered_at TEXT,
  viewed_at TEXT,
  last_error TEXT
);
CREATE TABLE IF NOT EXISTS campaign_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES campaign_recipients(id) ON DELETE CASCADE,
  provider_message_id TEXT,
  event TEXT NOT NULL CHECK(event IN ('generated', 'sent', 'delivered', 'viewed', 'replied', 'failed', 'skipped', 'reviewed', 'rejected')),
  source TEXT NOT NULL CHECK(source IN ('webhook', 'worker', 'manual')),
  occurred_at TEXT NOT NULL,
  payload TEXT
);
CREATE INDEX IF NOT EXISTS campaign_events_campaign_idx ON campaign_events(campaign_id);
CREATE INDEX IF NOT EXISTS campaign_events_occurred_idx ON campaign_events(occurred_at);
CREATE INDEX IF NOT EXISTS campaign_events_provider_idx ON campaign_events(provider_message_id);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_events_conn_provider_event_unique ON campaign_events(connection_id, provider_message_id, event) WHERE provider_message_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS campaign_recipients_campaign_idx ON campaign_recipients(campaign_id);
CREATE INDEX IF NOT EXISTS campaign_recipients_status_idx ON campaign_recipients(status);
CREATE INDEX IF NOT EXISTS campaign_recipients_phone_idx ON campaign_recipients(phone);
CREATE UNIQUE INDEX IF NOT EXISTS campaign_recipients_campaign_phone_unique ON campaign_recipients(campaign_id, phone);
CREATE TABLE IF NOT EXISTS campaign_daily_usage (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(campaign_id, day)
);
CREATE TABLE IF NOT EXISTS ai_agents (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  model TEXT NOT NULL,
  fallback_model TEXT,
  instructions TEXT NOT NULL DEFAULT '',
  kb_text TEXT NOT NULL DEFAULT '',
  kb_file_name TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  max_deal_value_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_agents_user_unique ON ai_agents(user_id);
CREATE INDEX IF NOT EXISTS ai_agents_tenant_idx ON ai_agents(tenant_id);
CREATE INDEX IF NOT EXISTS ai_agents_owner_idx ON ai_agents(owner_id);
CREATE TABLE IF NOT EXISTS ai_chat_state (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  chat_id TEXT NOT NULL,
  contact_id TEXT REFERENCES contacts(id),
  agent_id TEXT REFERENCES ai_agents(id),
  mode TEXT NOT NULL DEFAULT 'off' CHECK(mode IN ('off', 'ai', 'human', 'handoff')),
  handoff_reason TEXT,
  last_seen_provider_msg_id TEXT,
  last_incoming_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_chat_state_connection_chat_unique ON ai_chat_state(connection_id, chat_id);
CREATE INDEX IF NOT EXISTS ai_chat_state_tenant_idx ON ai_chat_state(tenant_id);
CREATE TABLE IF NOT EXISTS message_origins (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  provider_message_id TEXT NOT NULL,
  origin TEXT NOT NULL CHECK(origin IN ('human', 'ai', 'campaign')),
  actor_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS message_origins_connection_provider_unique ON message_origins(connection_id, provider_message_id);
CREATE INDEX IF NOT EXISTS message_origins_provider_idx ON message_origins(provider_message_id);
CREATE TABLE IF NOT EXISTS follow_ups (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  contact_id TEXT REFERENCES contacts(id),
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  chat_id TEXT NOT NULL,
  message TEXT NOT NULL,
  run_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'sent', 'cancelled', 'failed')),
  idempotency_key TEXT UNIQUE,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL REFERENCES users(id),
  sent_at TEXT,
  cancelled_reason TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS follow_ups_status_run_idx ON follow_ups(status, run_at);
CREATE INDEX IF NOT EXISTS follow_ups_tenant_run_idx ON follow_ups(tenant_id, run_at);
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id),
  connection_id TEXT REFERENCES channel_connections(id),
  provider_message_id TEXT,
  event TEXT NOT NULL,
  instance TEXT NOT NULL,
  received_at TEXT NOT NULL,
  processed_at TEXT,
  status TEXT NOT NULL CHECK(status IN ('received', 'processed', 'ignored', 'failed')),
  error TEXT
);
UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'campaigns.view')
WHERE level = 4 AND NOT EXISTS (SELECT 1 FROM json_each(roles.permissions) WHERE json_each.value = 'campaigns.view');
UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'campaigns.manage')
WHERE level = 4 AND NOT EXISTS (SELECT 1 FROM json_each(roles.permissions) WHERE json_each.value = 'campaigns.manage');
UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'ia.manage')
WHERE level = 4 AND NOT EXISTS (SELECT 1 FROM json_each(roles.permissions) WHERE json_each.value = 'ia.manage');
UPDATE roles SET permissions = json_insert(permissions, '$[#]', 'ia.use')
WHERE level = 4 AND NOT EXISTS (SELECT 1 FROM json_each(roles.permissions) WHERE json_each.value = 'ia.use');
CREATE TABLE IF NOT EXISTS ai_llm_calls (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  agent_id TEXT REFERENCES ai_agents(id),
  run_id TEXT NOT NULL,
  connection_id TEXT NOT NULL REFERENCES channel_connections(id),
  chat_id TEXT NOT NULL,
  contact_id TEXT REFERENCES contacts(id),
  model TEXT NOT NULL,
  step INTEGER NOT NULL,
  attempt INTEGER NOT NULL,
  max_completion_tokens INTEGER NOT NULL,
  finish_reason TEXT,
  outcome TEXT NOT NULL CHECK(outcome IN ('ok','empty','length','provider_error','timeout','no_tools','no_choice')),
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  total_tokens INTEGER,
  content_chars INTEGER NOT NULL DEFAULT 0,
  tool_call_count INTEGER NOT NULL DEFAULT 0,
  latency_ms INTEGER NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_llm_calls_run_idx ON ai_llm_calls(run_id);
CREATE INDEX IF NOT EXISTS ai_llm_calls_tenant_created_idx ON ai_llm_calls(tenant_id, created_at);
CREATE INDEX IF NOT EXISTS ai_llm_calls_created_idx ON ai_llm_calls(created_at);
CREATE TABLE IF NOT EXISTS finance_entries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  kind TEXT NOT NULL CHECK(kind IN ('statement', 'scheduled', 'recurrence', 'installment')),
  title TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Serviços',
  tone INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL CHECK(type IN ('in', 'out')),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT 'À vista',
  frequency TEXT,
  interval_days INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  cycle_count INTEGER NOT NULL DEFAULT 0,
  current INTEGER,
  total INTEGER,
  status TEXT,
  created_by_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS finance_entries_tenant_kind_idx ON finance_entries(tenant_id, kind);
CREATE INDEX IF NOT EXISTS finance_entries_tenant_date_idx ON finance_entries(tenant_id, date);
PRAGMA user_version = 14;
`;

const columnMigrations = [
  ['ai_agents', 'fallback_model', "ALTER TABLE ai_agents ADD COLUMN fallback_model TEXT"],
  ['tenants', 'cnpj', "ALTER TABLE tenants ADD COLUMN cnpj TEXT"],
  ['tenants', 'owner_name', "ALTER TABLE tenants ADD COLUMN owner_name TEXT NOT NULL DEFAULT ''"],
  ['tenants', 'plan', "ALTER TABLE tenants ADD COLUMN plan TEXT NOT NULL DEFAULT 'Enterprise'"],
  ['tenants', 'mrr_cents', "ALTER TABLE tenants ADD COLUMN mrr_cents INTEGER NOT NULL DEFAULT 0"],
  ['tenants', 'status', "ALTER TABLE tenants ADD COLUMN status TEXT NOT NULL DEFAULT 'EM DIA'"],
  ['tenants', 'trial_days', "ALTER TABLE tenants ADD COLUMN trial_days INTEGER NOT NULL DEFAULT 0"],
  ['tenants', 'trial_ends_at', "ALTER TABLE tenants ADD COLUMN trial_ends_at TEXT"],
  ['tenants', 'max_users', "ALTER TABLE tenants ADD COLUMN max_users INTEGER NOT NULL DEFAULT 25"],
  ['tenants', 'max_deals', "ALTER TABLE tenants ADD COLUMN max_deals INTEGER NOT NULL DEFAULT 500"],
  ['tenants', 'max_funnels', "ALTER TABLE tenants ADD COLUMN max_funnels INTEGER NOT NULL DEFAULT 5"],
  ['tenants', 'max_api_calls', "ALTER TABLE tenants ADD COLUMN max_api_calls INTEGER NOT NULL DEFAULT 50000"],
  ['tenants', 'modules', "ALTER TABLE tenants ADD COLUMN modules TEXT NOT NULL DEFAULT '{\"financeiro\":true,\"equipe\":true,\"exportCsv\":true}'"],
  ['tenants', 'document_type', "ALTER TABLE tenants ADD COLUMN document_type TEXT NOT NULL DEFAULT 'CNPJ'"],
  ['tenants', 'cpf', "ALTER TABLE tenants ADD COLUMN cpf TEXT"],
  ['companies', 'document_type', "ALTER TABLE companies ADD COLUMN document_type TEXT NOT NULL DEFAULT 'CNPJ'"],
  ['companies', 'cpf', "ALTER TABLE companies ADD COLUMN cpf TEXT"],
  ['contacts', 'company_pj_id', "ALTER TABLE contacts ADD COLUMN company_pj_id TEXT"],
  ['contacts', 'document_type', "ALTER TABLE contacts ADD COLUMN document_type TEXT"],
  ['contacts', 'cnpj', "ALTER TABLE contacts ADD COLUMN cnpj TEXT"],
  ['contacts', 'cpf', "ALTER TABLE contacts ADD COLUMN cpf TEXT"],
  ['contacts', 'origin', "ALTER TABLE contacts ADD COLUMN origin TEXT NOT NULL DEFAULT 'Direto'"],
  ['invites', 'document_type', "ALTER TABLE invites ADD COLUMN document_type TEXT"],
  ['invites', 'cnpj', "ALTER TABLE invites ADD COLUMN cnpj TEXT"],
  ['invites', 'cpf', "ALTER TABLE invites ADD COLUMN cpf TEXT"],
  ['teams', 'desc', "ALTER TABLE teams ADD COLUMN desc TEXT NOT NULL DEFAULT ''"],
  ['teams', 'color', "ALTER TABLE teams ADD COLUMN color TEXT NOT NULL DEFAULT '#FA541C'"],
  ['teams', 'manager_id', "ALTER TABLE teams ADD COLUMN manager_id TEXT"],
  ['users', 'manager_id', "ALTER TABLE users ADD COLUMN manager_id TEXT"],
  ['users', 'last_login_at', "ALTER TABLE users ADD COLUMN last_login_at TEXT"],
  ['users', 'last_seen_at', "ALTER TABLE users ADD COLUMN last_seen_at TEXT"],
  ['sessions', 'impersonate_tenant_id', "ALTER TABLE sessions ADD COLUMN impersonate_tenant_id TEXT"],
  ['deal_products', 'quantity', "ALTER TABLE deal_products ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1"],
  ['channel_connections', 'deleted_at', "ALTER TABLE channel_connections ADD COLUMN deleted_at TEXT"],
  ['channel_connections', 'provider', "ALTER TABLE channel_connections ADD COLUMN provider TEXT NOT NULL DEFAULT 'baileygate'"],
  ['users', 'kind', "ALTER TABLE users ADD COLUMN kind TEXT NOT NULL DEFAULT 'human' CHECK(kind IN ('human', 'ai'))"],
  ['channel_connections', 'ai_agent_id', "ALTER TABLE channel_connections ADD COLUMN ai_agent_id TEXT REFERENCES ai_agents(id)"],
  ['channel_connections', 'webhook_secret', "ALTER TABLE channel_connections ADD COLUMN webhook_secret TEXT"],
  ['campaigns', 'ai_agent_id', "ALTER TABLE campaigns ADD COLUMN ai_agent_id TEXT REFERENCES ai_agents(id)"],
  ['campaigns', 'reply_ai_agent_id', "ALTER TABLE campaigns ADD COLUMN reply_ai_agent_id TEXT REFERENCES ai_agents(id)"],
  ['campaigns', 'send_mode', "ALTER TABLE campaigns ADD COLUMN send_mode TEXT NOT NULL DEFAULT 'template'"],
  ['campaigns', 'review_mode', "ALTER TABLE campaigns ADD COLUMN review_mode TEXT NOT NULL DEFAULT 'required'"],
  ['campaigns', 'ai_briefing', "ALTER TABLE campaigns ADD COLUMN ai_briefing TEXT"],
  ['campaigns', 'starts_at', "ALTER TABLE campaigns ADD COLUMN starts_at TEXT"],
  ['campaigns', 'window_start_hour', "ALTER TABLE campaigns ADD COLUMN window_start_hour INTEGER"],
  ['campaigns', 'window_end_hour', "ALTER TABLE campaigns ADD COLUMN window_end_hour INTEGER"],
  ['campaign_recipients', 'replied_at', "ALTER TABLE campaign_recipients ADD COLUMN replied_at TEXT"],
  ['campaign_recipients', 'delivered_at', "ALTER TABLE campaign_recipients ADD COLUMN delivered_at TEXT"],
  ['campaign_recipients', 'viewed_at', "ALTER TABLE campaign_recipients ADD COLUMN viewed_at TEXT"],
  ['campaigns', 'skip_landlines', "ALTER TABLE campaigns ADD COLUMN skip_landlines INTEGER NOT NULL DEFAULT 0"],
  ['campaigns', 'skip_already_messaged', "ALTER TABLE campaigns ADD COLUMN skip_already_messaged INTEGER NOT NULL DEFAULT 0"],
  ['campaign_recipients', 'review_status', "ALTER TABLE campaign_recipients ADD COLUMN review_status TEXT NOT NULL DEFAULT 'none'"],
  ['campaign_recipients', 'ai_message', "ALTER TABLE campaign_recipients ADD COLUMN ai_message TEXT"],
  ['campaign_recipients', 'reviewed_at', "ALTER TABLE campaign_recipients ADD COLUMN reviewed_at TEXT"],
  ['ai_agents', 'max_deal_value_cents', "ALTER TABLE ai_agents ADD COLUMN max_deal_value_cents INTEGER NOT NULL DEFAULT 0"],
  ['webhook_deliveries', 'provider_message_id', "ALTER TABLE webhook_deliveries ADD COLUMN provider_message_id TEXT"],
  ['campaign_events', 'tenant_id', "ALTER TABLE campaign_events ADD COLUMN tenant_id TEXT NOT NULL DEFAULT '' REFERENCES tenants(id)"],
  ['finance_entries', 'interval_days', "ALTER TABLE finance_entries ADD COLUMN interval_days INTEGER"],
] as const;

// Garante que o CHECK constraint de campaigns inclua 'awaiting_review' em bancos existentes criados anteriormente
export function runCampaignStatusMigration(db: AppDatabase) {
  try {
    const tableSql = (db.$client.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'campaigns'`).get() as { sql?: string } | undefined)?.sql ?? '';
    if (tableSql && !tableSql.includes('awaiting_review')) {
      db.$client.exec(`
        PRAGMA foreign_keys=OFF;
        CREATE TABLE campaigns_temp AS SELECT * FROM campaigns;
        DROP TABLE campaigns;
        CREATE TABLE campaigns (
          id TEXT PRIMARY KEY,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          team_id TEXT NOT NULL REFERENCES teams(id),
          owner_id TEXT NOT NULL REFERENCES users(id),
          connection_id TEXT NOT NULL REFERENCES channel_connections(id),
          name TEXT NOT NULL,
          status TEXT NOT NULL CHECK(status IN ('generating', 'awaiting_review', 'running', 'paused', 'finished')) DEFAULT 'generating',
          source_type TEXT NOT NULL CHECK(source_type IN ('csv', 'contacts')),
          daily_limit INTEGER NOT NULL DEFAULT 10,
          timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
          message_variants TEXT NOT NULL,
          ai_agent_id TEXT REFERENCES ai_agents(id),
          reply_ai_agent_id TEXT REFERENCES ai_agents(id),
          send_mode TEXT NOT NULL DEFAULT 'template' CHECK(send_mode IN ('template', 'ai')),
          review_mode TEXT NOT NULL DEFAULT 'required' CHECK(review_mode IN ('required', 'auto')),
          ai_briefing TEXT,
          starts_at TEXT,
          window_start_hour INTEGER,
          window_end_hour INTEGER,
          blocked_until TEXT,
          skip_landlines INTEGER NOT NULL DEFAULT 0,
          skip_already_messaged INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO campaigns (id, tenant_id, team_id, owner_id, connection_id, name, status, source_type, daily_limit, timezone, message_variants, ai_agent_id, reply_ai_agent_id, send_mode, review_mode, ai_briefing, starts_at, window_start_hour, window_end_hour, blocked_until, skip_landlines, skip_already_messaged, created_at, updated_at)
        SELECT id, tenant_id, team_id, owner_id, connection_id, name, status, source_type, daily_limit, timezone, message_variants, ai_agent_id, reply_ai_agent_id, send_mode, review_mode, ai_briefing, starts_at, window_start_hour, window_end_hour, blocked_until, skip_landlines, skip_already_messaged, created_at, updated_at FROM campaigns_temp;
        DROP TABLE campaigns_temp;
        PRAGMA foreign_keys=ON;
      `);
    }
  } catch (e) {
    console.error('[Migrations] Erro ao atualizar CHECK constraint de campaigns:', e);
  }
}

function columnIsNotNull(db: AppDatabase, table: string, column: string): boolean {
  const info = db.$client.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; notnull: number }>;
  return info.some((row) => row.name === column && row.notnull === 1);
}

// SQLite cannot drop NOT NULL via ALTER; recreate the table preserving rows.
function relaxNotNull(db: AppDatabase, table: string, createSql: string, columns: string[]): void {
  db.$client.exec(`DROP TABLE IF EXISTS ${table}_new`);
  db.$client.exec(createSql);
  db.$client.exec(`INSERT INTO ${table}_new (${columns.join(', ')}) SELECT ${columns.join(', ')} FROM ${table}`);
  db.$client.exec(`DROP TABLE ${table}`);
  db.$client.exec(`ALTER TABLE ${table}_new RENAME TO ${table}`);
}

export function migrateDatabase(db: AppDatabase): void {
  // foreign_keys pragma is a no-op inside a transaction; toggle it outside.
  db.$client.pragma('foreign_keys = OFF');
  db.$client.exec('BEGIN IMMEDIATE');
  try {
    db.$client.exec(migration);
    for (const [table, column, ddl] of columnMigrations) {
      const columns = db.$client.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      const justAdded = !columns.some((row) => row.name === column);
      if (justAdded) db.$client.exec(ddl);
      // reply_ai_agent_id: backfill só quando a coluna acaba de ser criada —
      // campanhas existentes herdam o agente de mensagem (comportamento legado).
      // Nunca re-preenche depois: reply_ai_agent_id apagado intencionalmente fica nulo.
      if (justAdded && table === 'campaigns' && column === 'reply_ai_agent_id') {
        db.$client.exec(`UPDATE campaigns SET reply_ai_agent_id = ai_agent_id`);
      }
    }

    // Upgrade channel_connections if needed (old schema: no owner_id, api_key_encrypted NOT NULL, no phone/color)
    const ccColumns = db.$client.prepare(`PRAGMA table_info(channel_connections)`).all() as Array<{ name: string; notnull: number; dflt_value: string | null }>;
    const hasOwnerId = ccColumns.some((c) => c.name === 'owner_id');
    const apiKeyNotNull = ccColumns.some((c) => c.name === 'api_key_encrypted' && c.notnull === 1);
    const hasPhone = ccColumns.some((c) => c.name === 'phone');
    const hasColor = ccColumns.some((c) => c.name === 'color');
    const hasDeletedAt = ccColumns.some((c) => c.name === 'deleted_at');
    const hasProvider = ccColumns.some((c) => c.name === 'provider');
    const aiAgentIdPresent = ccColumns.some((c) => c.name === 'ai_agent_id');
    const webhookSecretPresent = ccColumns.some((c) => c.name === 'webhook_secret');

    if (!hasOwnerId || apiKeyNotNull || !hasPhone || !hasColor || !hasDeletedAt || !hasProvider) {
      const ownerLookup = `(
        SELECT u.id FROM users u
        INNER JOIN roles r ON r.id = u.role_id
        WHERE u.tenant_id = cc.tenant_id
        ORDER BY CASE WHEN r.data_scope = 'ALL' THEN 1 ELSE 0 END DESC, r.level DESC, u.id
        LIMIT 1
      )`;
      const ownerExpression = hasOwnerId ? `COALESCE(NULLIF(cc.owner_id, ''), ${ownerLookup})` : ownerLookup;
      const phoneExpression = hasPhone ? 'cc.phone' : 'NULL';
      const colorExpression = hasColor ? 'cc.color' : `'#2563EB'`;
      const deletedAtExpression = hasDeletedAt ? 'cc.deleted_at' : 'NULL';
      const providerExpression = hasProvider ? `COALESCE(NULLIF(cc.provider, ''), 'baileygate')` : `'baileygate'`;
      const aiAgentIdExpression = aiAgentIdPresent ? 'cc.ai_agent_id' : 'NULL';
      const webhookSecretExpression = webhookSecretPresent ? 'cc.webhook_secret' : 'NULL';

      db.$client.exec(`
        CREATE TABLE channel_connections_new (
          id TEXT PRIMARY KEY NOT NULL,
          tenant_id TEXT NOT NULL REFERENCES tenants(id),
          owner_id TEXT NOT NULL REFERENCES users(id),
          name TEXT NOT NULL,
          instance TEXT NOT NULL,
          provider TEXT NOT NULL DEFAULT 'baileygate',
          base_url TEXT NOT NULL,
          ai_agent_id TEXT REFERENCES ai_agents(id),
          webhook_secret TEXT,
          api_key_encrypted TEXT,
          phone TEXT,
          color TEXT NOT NULL DEFAULT '#2563EB',
          status TEXT NOT NULL DEFAULT 'connecting' CHECK (status IN ('connected', 'disconnected', 'error', 'connecting')),
          created_at TEXT NOT NULL,
          deleted_at TEXT
        )
      `);

      db.$client.exec(`
        INSERT INTO channel_connections_new (id, tenant_id, owner_id, name, instance, provider, base_url, ai_agent_id, webhook_secret, api_key_encrypted, phone, color, status, created_at, deleted_at)
        SELECT cc.id, cc.tenant_id, ${ownerExpression}, cc.name, cc.instance, ${providerExpression}, cc.base_url, ${aiAgentIdExpression}, ${webhookSecretExpression},
          cc.api_key_encrypted, ${phoneExpression}, ${colorExpression}, cc.status, cc.created_at, ${deletedAtExpression}
        FROM channel_connections cc
      `);

      db.$client.exec(`DROP TABLE channel_connections`);
      db.$client.exec(`ALTER TABLE channel_connections_new RENAME TO channel_connections`);
      db.$client.exec(`CREATE INDEX IF NOT EXISTS channel_connections_tenant_idx ON channel_connections(tenant_id)`);
    }
    db.$client.exec(`CREATE INDEX IF NOT EXISTS channel_connections_owner_idx ON channel_connections(owner_id)`);
    // Dedup webhook por mensagem do provedor (B1) + unicidade de instance ativa (I1).
    // Índices parciais aditivos; se um DB legado já tiver duplicatas a criação falha —
    // ignoramos (dedup em código por lastSeenProviderMsgId segue valendo) em vez de
    // derrubar a migração inteira. Pendência: limpar duplicatas legadas e recriar.
    try { db.$client.exec(`CREATE UNIQUE INDEX IF NOT EXISTS webhook_deliveries_conn_provider_unique ON webhook_deliveries(connection_id, provider_message_id) WHERE provider_message_id IS NOT NULL`); } catch { /* duplicatas legadas */ }
    try { db.$client.exec(`CREATE UNIQUE INDEX IF NOT EXISTS channel_connections_instance_active_unique ON channel_connections(instance) WHERE deleted_at IS NULL AND provider = 'baileygate'`); } catch { /* duplicatas legadas */ }
    // follow_ups: claim atômico pending→sending (I4) exige 'sending' no CHECK.
    const followUpsSql = (db.$client.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'follow_ups'`).get() as { sql?: string } | undefined)?.sql ?? '';
    if (!followUpsSql.includes("'sending'")) {
      const followUpCols = ['id', 'tenant_id', 'contact_id', 'connection_id', 'chat_id', 'message', 'run_at', 'status', 'idempotency_key', 'attempts', 'created_by', 'sent_at', 'cancelled_reason', 'created_at'];
      relaxNotNull(db, 'follow_ups', `CREATE TABLE follow_ups_new (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        contact_id TEXT REFERENCES contacts(id),
        connection_id TEXT NOT NULL REFERENCES channel_connections(id),
        chat_id TEXT NOT NULL,
        message TEXT NOT NULL,
        run_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'sending', 'sent', 'cancelled', 'failed')),
        idempotency_key TEXT UNIQUE,
        attempts INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL REFERENCES users(id),
        sent_at TEXT,
        cancelled_reason TEXT,
        created_at TEXT NOT NULL
      )`, followUpCols);
      db.$client.exec('CREATE INDEX IF NOT EXISTS follow_ups_status_run_idx ON follow_ups(status, run_at)');
      db.$client.exec('CREATE INDEX IF NOT EXISTS follow_ups_tenant_run_idx ON follow_ups(tenant_id, run_at)');
    }
    if (columnIsNotNull(db, 'contacts', 'company_pj_id')) {
      relaxNotNull(db, 'contacts', `CREATE TABLE contacts_new (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        company_pj_id TEXT REFERENCES companies(id),
        owner_id TEXT NOT NULL REFERENCES users(id),
        name TEXT NOT NULL,
        role_title TEXT NOT NULL,
        email TEXT NOT NULL,
        phone TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('Lead', 'Cliente')),
        document_type TEXT,
        cnpj TEXT,
        cpf TEXT
      )`, ['id', 'tenant_id', 'company_pj_id', 'owner_id', 'name', 'role_title', 'email', 'phone', 'type', 'document_type', 'cnpj', 'cpf']);
      db.$client.exec('CREATE INDEX IF NOT EXISTS contacts_tenant_owner_idx ON contacts(tenant_id, owner_id)');
    }
    if (columnIsNotNull(db, 'companies', 'cnpj')) {
      relaxNotNull(db, 'companies', `CREATE TABLE companies_new (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        razao TEXT NOT NULL,
        document_type TEXT NOT NULL DEFAULT 'CNPJ',
        cnpj TEXT,
        cpf TEXT,
        segment TEXT NOT NULL
      )`, ['id', 'tenant_id', 'razao', 'document_type', 'cnpj', 'cpf', 'segment']);
      db.$client.exec('CREATE UNIQUE INDEX IF NOT EXISTS companies_tenant_document_unique ON companies(tenant_id, document_type, cnpj, cpf)');
    }
    runCampaignStatusMigration(db);
    // campaign_events: aceitar 'generated' (geração de mensagens) em bancos antigos.
    const eventsSql = (db.$client.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'campaign_events'`).get() as { sql?: string } | undefined)?.sql ?? '';
    if (eventsSql && !eventsSql.includes("'generated'")) {
      db.$client.exec(`DROP TABLE IF EXISTS campaign_events_new`);
      db.$client.exec(`CREATE TABLE campaign_events_new (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id),
        connection_id TEXT NOT NULL REFERENCES channel_connections(id),
        campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        recipient_id TEXT REFERENCES campaign_recipients(id) ON DELETE CASCADE,
        provider_message_id TEXT,
        event TEXT NOT NULL CHECK(event IN ('generated', 'sent', 'delivered', 'viewed', 'replied', 'failed', 'skipped', 'reviewed', 'rejected')),
        source TEXT NOT NULL CHECK(source IN ('webhook', 'worker', 'manual')),
        occurred_at TEXT NOT NULL,
        payload TEXT
      )`);
      db.$client.exec(`INSERT INTO campaign_events_new (id, tenant_id, connection_id, campaign_id, recipient_id, provider_message_id, event, source, occurred_at, payload)
        SELECT id, tenant_id, connection_id, campaign_id, recipient_id, provider_message_id, event, source, occurred_at, payload FROM campaign_events`);
      db.$client.exec(`DROP TABLE campaign_events`);
      db.$client.exec(`ALTER TABLE campaign_events_new RENAME TO campaign_events`);
      db.$client.exec(`CREATE INDEX IF NOT EXISTS campaign_events_campaign_idx ON campaign_events(campaign_id)`);
      db.$client.exec(`CREATE INDEX IF NOT EXISTS campaign_events_occurred_idx ON campaign_events(occurred_at)`);
      db.$client.exec(`CREATE INDEX IF NOT EXISTS campaign_events_provider_idx ON campaign_events(provider_message_id)`);
      db.$client.exec(`CREATE UNIQUE INDEX IF NOT EXISTS campaign_events_conn_provider_event_unique ON campaign_events(connection_id, provider_message_id, event) WHERE provider_message_id IS NOT NULL`);
    }
    // campaign_recipients: aceitar novos status no CHECK quando o DDL antigo não os tem.
    const recipientsSql = (db.$client.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'campaign_recipients'`).get() as { sql?: string } | undefined)?.sql ?? '';
    if (!recipientsSql.includes("'viewed'")) {
      const recipientsCols = ['id', 'campaign_id', 'contact_id', 'phone', 'chat_id', 'context', 'status', 'attempts', 'chosen_variant', 'rendered_message', 'review_status', 'ai_message', 'reviewed_at', 'replied_at', 'provider_message_id', 'sent_at', 'delivered_at', 'viewed_at', 'last_error'];
      relaxNotNull(db, 'campaign_recipients', `CREATE TABLE campaign_recipients_new (
        id TEXT PRIMARY KEY,
        campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
        contact_id TEXT REFERENCES contacts(id),
        phone TEXT NOT NULL,
        chat_id TEXT NOT NULL,
        context TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('pending', 'sending', 'sent', 'delivered', 'viewed', 'failed', 'replied', 'awaiting_review', 'rejected', 'skipped')) DEFAULT 'pending',
        attempts INTEGER NOT NULL DEFAULT 0,
        chosen_variant TEXT,
        rendered_message TEXT,
        review_status TEXT NOT NULL DEFAULT 'none' CHECK(review_status IN ('none', 'awaiting', 'approved', 'rejected')),
        ai_message TEXT,
        reviewed_at TEXT,
        replied_at TEXT,
        provider_message_id TEXT,
        sent_at TEXT,
        delivered_at TEXT,
        viewed_at TEXT,
        last_error TEXT
      )`, recipientsCols);
      db.$client.exec('CREATE INDEX IF NOT EXISTS campaign_recipients_campaign_idx ON campaign_recipients(campaign_id)');
      db.$client.exec('CREATE INDEX IF NOT EXISTS campaign_recipients_status_idx ON campaign_recipients(status)');
      db.$client.exec('CREATE INDEX IF NOT EXISTS campaign_recipients_phone_idx ON campaign_recipients(phone)');
      db.$client.exec('CREATE UNIQUE INDEX IF NOT EXISTS campaign_recipients_campaign_phone_unique ON campaign_recipients(campaign_id, phone)');
    }
    // Adiciona colunas de carimbo a DBs que já têm o CHECK atualizado mas não as colunas.
    for (const [table, column] of [['campaign_recipients', 'delivered_at'], ['campaign_recipients', 'viewed_at']]) {
      const columns = db.$client.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
      const justAdded = !columns.some((row) => row.name === column);
      if (justAdded) db.$client.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT`);
    }
    db.$client.exec('COMMIT');
  } catch (error) {
    db.$client.exec('ROLLBACK');
    db.$client.pragma('foreign_keys = ON');
    throw error;
  }
  db.$client.pragma('foreign_keys = ON');
}

export function createDatabase(filename = process.env.DATABASE_PATH ?? './data/avantcrm.db'): AppDatabase {
  if (filename !== ':memory:') mkdirSync(dirname(resolve(filename)), { recursive: true });
  const sqlite = new Database(filename);
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');
  if (filename !== ':memory:') sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite, { schema });
  migrateDatabase(db);
  return db;
}
