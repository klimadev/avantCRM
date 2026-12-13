import type { UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service.js';
import { toUserDto } from '../src/auth/user-dto.js';
import { BaseService } from '../src/base/base.service.js';
import { AuditService } from '../src/common/audit.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { contacts, invites, roles, tenants, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { PlatformService } from '../src/platform/platform.service.js';
import { RegistrationService } from '../src/registration/registration.service.js';

const NOW = '2026-11-24T12:00:00.000Z';
const DAY_MS = 86_400_000;

describe('Platform administration regressions', () => {
  let db: AppDatabase;
  let platform: PlatformService;
  let registration: RegistrationService;
  let base: BaseService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    const audit = new AuditService(db);
    platform = new PlatformService(db, audit, new AuthService(db, audit));
    registration = new RegistrationService(db, new QuotaService(db));
    base = new BaseService(db);
  });

  afterEach(() => {
    vi.useRealTimers();
    db.$client.close();
  });

  function actor(userId = 'm-carla'): UserDto {
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error(`Usuário de teste não encontrado: ${userId}`);
    return toUserDto(row.user, row.role);
  }

  it('mantém convites de cobrança imediata válidos por sete dias', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const invite = platform.createCompanyInvite(actor(), {
      kind: 'COMPANY',
      email: 'cobranca.imediata@example.com',
      companyName: 'Cobrança Imediata Ltda',
      document: { type: 'CNPJ', value: '12.345.678/0001-90' },
      trialDays: 0,
    });

    expect(Date.parse(invite.expiresAt) - Date.now()).toBe(7 * DAY_MS);

    vi.setSystemTime(new Date(Date.now() + 6 * DAY_MS));
    const result = await registration.accept(invite.token, {
      name: 'Responsável Cobrança',
      password: 'senha-segura-123',
    });
    const tenant = db.select().from(tenants).where(eq(tenants.id, result.tenantId!)).get();

    expect(result.ok).toBe(true);
    expect(tenant).toMatchObject({
      trialDays: 0,
      trialEndsAt: new Date(Date.parse(NOW) + 6 * DAY_MS).toISOString(),
    });
  });

  it.each([
    ['empresa', 'demo-convite-empresa'],
    ['interno', 'demo-convite-equipe'],
  ])('não permite que um convite %s expire durante o aceite', async (_kind, token) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const invite = db.select().from(invites).where(eq(invites.token, token)).get()!;
    db.update(invites)
      .set({ expiresAt: new Date(Date.now() + DAY_MS).toISOString(), acceptedAt: null })
      .where(eq(invites.id, invite.id))
      .run();

    const accepting = registration.accept(token, {
      name: 'Novo Usuário',
      password: 'senha-segura-123',
    });
    vi.setSystemTime(new Date(Date.now() + 2 * DAY_MS));

    await expect(accepting).rejects.toMatchObject({ response: { code: 'TOKEN_EXPIRED' } });
    expect(db.select().from(invites).where(eq(invites.id, invite.id)).get()!.acceptedAt).toBeNull();
    expect(db.select().from(users).where(eq(users.email, invite.email ?? '')).get()).toBeUndefined();
  });

  it('atualiza o fim do trial e deriva os dias restantes com o passar do tempo', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);

    const updated = platform.updateTenant(actor(), 'tenant-beta', { trialDays: 5 });
    expect(updated.trialDays).toBe(5);
    expect(db.select().from(tenants).where(eq(tenants.id, 'tenant-beta')).get()!.trialEndsAt)
      .toBe(new Date(Date.parse(NOW) + 5 * DAY_MS).toISOString());

    vi.setSystemTime(new Date(Date.parse(NOW) + 2 * DAY_MS + 1_000));
    expect(platform.listTenants(actor()).find((tenant) => tenant.id === 'tenant-beta')!.trialDays).toBe(3);

    vi.setSystemTime(new Date(Date.parse(NOW) + 5 * DAY_MS + 1_000));
    expect(platform.listTenants(actor()).find((tenant) => tenant.id === 'tenant-beta')!.trialDays).toBe(0);
  });

  it('retorna todas as páginas de auditoria com os metadados da paginação', () => {
    const first = platform.listAudit(actor(), 1, 3);
    const second = platform.listAudit(actor(), 2, 3);
    const third = platform.listAudit(actor(), 3, 3);
    const ids = [...first.items, ...second.items, ...third.items].map((log) => log.id);

    expect(first).toMatchObject({ total: 8, page: 1, pageSize: 3 });
    expect(second).toMatchObject({ total: 8, page: 2, pageSize: 3 });
    expect(third).toMatchObject({ total: 8, page: 3, pageSize: 3 });
    expect(first.items).toHaveLength(3);
    expect(second.items).toHaveLength(3);
    expect(third.items).toHaveLength(2);
    expect(new Set(ids).size).toBe(8);
  });

  it('rejeita plano fora do enum ao atualizar tenant e criar convite, mesmo fora do schema', () => {
    const invalid = '90' as never;
    const base = {
      kind: 'COMPANY' as const,
      email: 'plano.invalido@example.com',
      companyName: 'Empresa Inválida Ltda',
      document: { type: 'CNPJ' as const, value: '12.345.678/0001-90' },
    };

    expect(() => platform.updateTenant(actor(), 'tenant-beta', { plan: invalid }))
      .toThrow(/Plano inválido/);
    expect(db.select().from(tenants).where(eq(tenants.id, 'tenant-beta')).get()!.plan).toBe('Starter');

    expect(() => platform.createCompanyInvite(actor(), { ...base, plan: invalid }))
      .toThrow(/Plano inválido/);
    expect(() => platform.createCompanyInvite(actor(), { ...base, plan: 'starter' as never }))
      .toThrow(/Plano inválido/);

    const invite = platform.createCompanyInvite(actor(), { ...base, plan: 'Enterprise' });
    expect(invite.plan).toBe('Enterprise');
    expect(platform.updateTenant(actor(), 'tenant-beta', { plan: 'Enterprise' }).plan).toBe('Enterprise');
  });

  it('neutraliza fórmulas de planilha mesmo após espaços ou controles', () => {
    for (const value of ['=1+1', '+1+1', '-1+1', '@cmd', ' \t=1+1', '\u0000=1+1', '\u001f@cmd']) {
      db.update(contacts).set({ name: value }).where(eq(contacts.id, 'c-1')).run();
      const { content } = base.exportCsv(actor(), 'contacts');
      expect(content, JSON.stringify(value)).toContain(`\r\n'${value},`);
    }
  });
});
