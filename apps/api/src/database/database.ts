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
  password_hash TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);
CREATE INDEX IF NOT EXISTS users_tenant_team_idx ON users(tenant_id, team_id);
CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  razao TEXT NOT NULL,
  cnpj TEXT NOT NULL,
  segment TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id),
  company_pj_id TEXT NOT NULL REFERENCES companies(id),
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  role_title TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('Lead', 'Cliente'))
);
CREATE INDEX IF NOT EXISTS contacts_tenant_owner_idx ON contacts(tenant_id, owner_id);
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
PRAGMA user_version = 1;
`;

export function migrateDatabase(db: AppDatabase): void {
  db.$client.exec('BEGIN IMMEDIATE');
  try {
    db.$client.exec(migration);
    db.$client.exec('COMMIT');
  } catch (error) {
    db.$client.exec('ROLLBACK');
    throw error;
  }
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
