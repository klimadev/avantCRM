import type { DataScope, DealStatus, FinancialStatus, Permission } from '@avantcrm/contracts';
import { relations } from 'drizzle-orm';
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
  createdAt: text('created_at').notNull(),
});

export const teams = sqliteTable('teams', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  name: text('name').notNull(),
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
  passwordHash: text('password_hash').notNull(),
}, (table) => [
  uniqueIndex('users_email_unique').on(table.email),
  index('users_tenant_team_idx').on(table.tenantId, table.teamId),
]);

export const companies = sqliteTable('companies', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  razao: text('razao').notNull(),
  cnpj: text('cnpj').notNull(),
  segment: text('segment').notNull(),
});

export const contacts = sqliteTable('contacts', {
  id: text('id').primaryKey(),
  tenantId: text('tenant_id').notNull().references(() => tenants.id),
  companyPjId: text('company_pj_id').notNull().references(() => companies.id),
  ownerId: text('owner_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  roleTitle: text('role_title').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  type: text('type').$type<'Lead' | 'Cliente'>().notNull(),
}, (table) => [
  index('contacts_tenant_owner_idx').on(table.tenantId, table.ownerId),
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
  expiresAt: integer('expires_at').notNull(),
  createdAt: text('created_at').notNull(),
}, (table) => [
  index('sessions_user_idx').on(table.userId),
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
  funnels,
  stages,
  stageRequirements,
  checklistCatalog,
  deals,
  checklistItems,
  dealHistory,
  sessions,
};
