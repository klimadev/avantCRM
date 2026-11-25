import type { UserDto } from '@avantcrm/contracts';
import { and, eq, inArray } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { dealHistory, deals, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { FinanceService } from '../src/finance/finance.service.js';

describe('FinanceService', () => {
  let db: AppDatabase;
  let service: FinanceService;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime('2026-11-24T12:00:00.000Z');
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new FinanceService(db);
  });

  afterEach(() => {
    db.$client.close();
    vi.useRealTimers();
  });

  function actor(userId: string): UserDto {
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error(`Usuário de teste não encontrado: ${userId}`);
    return toUserDto(row.user, row.role);
  }

  it('calcula o ticket médio e a participação acima dele sobre negócios abertos', () => {
    const summary = service.summary(actor('m-carla'));

    expect(summary.avgTicketCents).toBe(4_770_000);
    expect(summary.aboveAvgPct).toBe(40);
  });

  it('zera o ticket médio e a participação acima dele quando não há negócios abertos', () => {
    db.update(deals)
      .set({ status: 'LOST' })
      .where(and(eq(deals.tenantId, 'tenant-avant'), eq(deals.status, 'OPEN')))
      .run();

    const summary = service.summary(actor('m-carla'));

    expect(summary.openDeals).toBe(0);
    expect(summary.avgTicketCents).toBe(0);
    expect(summary.aboveAvgPct).toBe(0);
  });

  it('calcula inatividade pela última atividade ou criação, sem usar o contador armazenado', () => {
    db.update(deals)
      .set({ status: 'LOST' })
      .where(and(eq(deals.tenantId, 'tenant-avant'), inArray(deals.id, ['d-102', 'd-104', 'd-201'])))
      .run();
    db.update(deals)
      .set({ createdAt: '2026-01-01T12:00:00.000Z', stalledDays: 99 })
      .where(eq(deals.id, 'd-101'))
      .run();
    db.insert(dealHistory).values({
      id: 'h-aging-recent',
      tenantId: 'tenant-avant',
      dealId: 'd-101',
      at: '2026-11-24T11:00:00.000Z',
      actorId: 'm-lucas',
      actor: 'Lucas Ribeiro',
      actorRole: 'Colaborador',
      type: 'NOTE',
      summary: 'Adicionou nota comercial',
      detail: 'Atividade recente para o teste de inatividade',
    }).run();
    db.insert(deals).values({
      id: 'd-aging-no-history',
      tenantId: 'tenant-avant',
      funnelId: 'f-regiao',
      stageId: 'st-2',
      contactId: 'c-2',
      ownerId: 'm-mariana',
      title: 'Negócio sem histórico',
      valueCents: 2_950_000,
      stalledDays: 0,
      finStatus: 'EM ANÁLISE',
      status: 'OPEN',
      channel: 'Orgânico',
      createdAt: '2026-11-21T12:00:00.000Z',
      closedAt: null,
    }).run();
    db.update(deals)
      .set({ createdAt: '2026-11-24T11:00:00.000Z', stalledDays: 0 })
      .where(eq(deals.id, 'd-103'))
      .run();
    db.insert(dealHistory).values({
      id: 'h-aging-old',
      tenantId: 'tenant-avant',
      dealId: 'd-103',
      at: '2026-11-20T12:00:00.000Z',
      actorId: 'm-rafael',
      actor: 'Rafael Costa',
      actorRole: 'Gerente de Equipe',
      type: 'NOTE',
      summary: 'Adicionou nota comercial',
      detail: 'Atividade antiga para o teste de inatividade',
    }).run();

    const summary = service.summary(actor('m-carla'));

    expect(summary.stalledOver3).toBe(2);
  });
});
