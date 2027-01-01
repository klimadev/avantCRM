import { ForbiddenException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { financeEntries, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { FinanceService } from '../src/finance/finance.service.js';

describe('FinanceService', () => {
  let db: AppDatabase;
  let service: FinanceService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new FinanceService(db);
  });

  afterEach(() => {
    db.$client.close();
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

  it('persiste um novo lançamento e devolve no workspace do tenant', () => {
    const carla = actor('m-carla');
    const created = service.create(carla, {
      type: 'in',
      modality: 'realized',
      title: 'Consultoria estratégica',
      entity: 'Grupo Alfa',
      category: 'Serviços',
      amountCents: 125_000,
      date: '2026-12-31',
      frequency: 'Mensal',
      installmentsTotal: 6,
      notes: 'PIX recebido',
    });

    const stored = db.select().from(financeEntries).where(eq(financeEntries.id, created.id)).get();
    expect(stored).toMatchObject({
      tenantId: carla.tenantId,
      kind: 'statement',
      title: 'Consultoria estratégica',
      amountCents: 125_000,
    });

    const workspace = service.getWorkspace(carla);
    expect(workspace.statement).toHaveLength(1);
    expect(workspace.statement[0]).toMatchObject({ id: created.id, origin: 'À vista', amountCents: 125_000 });
    expect(workspace.balanceCents).toBe(125_000);
    expect(workspace.charts['6m']).toHaveLength(6);
    expect(workspace.charts['12m']).toHaveLength(12);
  });

  it('cria agendado, recorrência e parcelamento nas listas corretas', () => {
    const carla = actor('m-carla');
    service.create(carla, {
      type: 'out', modality: 'scheduled', title: 'Fechamento mensal', entity: 'Contador',
      category: 'Serviços', amountCents: 50_000, date: '2027-01-05', frequency: 'Mensal', installmentsTotal: 6, notes: '',
    });
    service.create(carla, {
      type: 'in', modality: 'recurring', title: 'Assinatura Enterprise', entity: 'Cliente',
      category: 'Receita Recorrente', amountCents: 300_000, date: '2026-12-31', frequency: 'Anual', installmentsTotal: 6, notes: '',
    });
    service.create(carla, {
      type: 'out', modality: 'installment', title: 'Equipamentos', entity: 'Fornecedor',
      category: 'Hardware', amountCents: 240_000, date: '2027-01-10', frequency: 'Mensal', installmentsTotal: 12, notes: '',
    });

    const workspace = service.getWorkspace(carla);
    expect(workspace.scheduled).toHaveLength(1);
    expect(workspace.recurrences[0]).toMatchObject({ frequency: 'Anual', active: true, cycleCount: 0 });
    expect(workspace.installments[0]).toMatchObject({ total: 12, current: 1, status: 'open', amountCents: 20_000 });
  });

  it('isola os lançamentos por tenant e exige financeiro.view', () => {
    const carla = actor('m-carla');
    service.create(carla, {
      type: 'in', modality: 'realized', title: 'Receita Avant', entity: 'Cliente', category: 'Serviços',
      amountCents: 10_000, date: '2026-12-31', frequency: 'Mensal', installmentsTotal: 6, notes: '',
    });
    expect(service.getWorkspace(actor('beta-beatriz')).statement).toHaveLength(0);
    expect(() => service.getWorkspace(actor('m-lucas'))).toThrow(ForbiddenException);
  });

  it('pagar recorrência gera lançamento no extrato e avança o ciclo', () => {
    const carla = actor('m-carla');
    const rec = service.create(carla, {
      type: 'in', modality: 'recurring', title: 'Mensalidade', entity: 'Cliente', category: 'Receita Recorrente',
      amountCents: 90_000, date: '2026-12-31', frequency: 'Mensal', installmentsTotal: 6, notes: '',
    });
    expect(service.applyAction(carla, { action: 'pay-recurrence', id: rec.id })).toMatchObject({ ok: true, message: 'Ciclo #1 lançado no Extrato!' });
    const workspace = service.getWorkspace(carla);
    expect(workspace.statement[0]).toMatchObject({ title: 'Ciclo #1 · Mensalidade', origin: 'Assinatura (Mensal)' });
    expect(workspace.recurrences[0]).toMatchObject({ cycleCount: 1, date: '2027-01-31' });
  });
});
