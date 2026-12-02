import { BadRequestException, ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { dealHistory, deals, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { DealsService } from '../src/crm/deals.service.js';
import { FunnelsService } from '../src/crm/funnels.service.js';
import { QuotaService } from '../src/common/quota.service.js';

describe('DealsService', () => {
  let db: AppDatabase;
  let service: DealsService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime('2026-11-24T18:00:00.000Z');
    service = new DealsService(db, new QuotaService(db));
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

  function listedIds(userId: string): string[] {
    return service.list(actor(userId)).map((deal) => deal.id).sort();
  }

  it('lista todos os negócios do tenant para o escopo ALL', () => {
    expect(listedIds('m-carla')).toEqual([
      'd-101',
      'd-102',
      'd-103',
      'd-104',
      'd-105',
      'd-106',
      'd-201',
      'd-202',
    ]);
  });

  it('limita o escopo TEAM aos próprios negócios e aos da mesma equipe', () => {
    expect(listedIds('m-rafael')).toEqual([
      'd-101',
      'd-102',
      'd-103',
      'd-104',
      'd-106',
      'd-201',
      'd-202',
    ]);
  });

  it('limita o escopo OWN aos negócios do próprio usuário', () => {
    expect(listedIds('m-lucas')).toEqual(['d-101', 'd-104']);
  });

  it('não expõe negócios da Avant ao tenant beta', () => {
    expect(listedIds('beta-beatriz')).toEqual(['d-beta-1']);
  });

  it('exige vendas.create para movimentar, alterar checklist e concluir como ganho ou perdido', () => {
    const readOnly = actor('m-lucas');
    readOnly.role.permissions = readOnly.role.permissions.filter((permission) => permission !== 'vendas.create');

    expect(() => service.move(readOnly, 'd-101', { targetStageId: 'st-3' })).toThrow(ForbiddenException);
    expect(() => service.updateChecklist(readOnly, 'd-101', 'proposta_enviada', true)).toThrow(ForbiddenException);
    expect(() => service.outcome(readOnly, 'd-101', { status: 'WON' })).toThrow(ForbiddenException);
    expect(() => service.outcome(readOnly, 'd-101', { status: 'LOST' })).toThrow(ForbiddenException);

    const unchanged = service.list(readOnly).find((deal) => deal.id === 'd-101');
    expect(unchanged).toMatchObject({ stageId: 'st-1', status: 'OPEN' });
    expect(unchanged?.checklist.find((item) => item.key === 'proposta_enviada')?.done).toBe(false);
    expect(unchanged?.history).toHaveLength(3);
  });

  it('mantém vendas.archive como requisito exclusivo para arquivar', () => {
    const archiver = actor('m-rafael');
    archiver.role.permissions = ['vendas.archive'];

    expect(() => service.outcome(actor('m-lucas'), 'd-101', { status: 'ARCHIVED' })).toThrow(ForbiddenException);
    expect(() => service.outcome(archiver, 'd-201', { status: 'WON' })).toThrow(ForbiddenException);
    expect(service.outcome(archiver, 'd-201', { status: 'ARCHIVED' }).status).toBe('ARCHIVED');
  });

  it('persiste o canal validado informado na criação', () => {
    const created = service.create(actor('m-lucas'), {
      title: 'Negócio por parceiro',
      valueCents: 100_000,
      contactId: 'c-1',
      funnelId: 'f-regiao',
      channel: 'Parceiro',
    });

    expect(db.select({ channel: deals.channel }).from(deals).where(eq(deals.id, created.id)).get())
      .toEqual({ channel: 'Parceiro' });
  });

  it('cria o negócio na etapa inicial válida informada', () => {
    const created = service.create(actor('m-lucas'), {
      title: 'Diagnóstico comercial',
      valueCents: 250_000,
      contactId: 'c-1',
      funnelId: 'f-regiao',
      stageId: 'st-2',
    });

    expect(created.stageId).toBe('st-2');
    expect(created.history.at(-1)).toMatchObject({ type: 'CREATE', detail: 'Etapa Diagnóstico' });
  });

  it('rejeita etapa inicial de outro funil ou de outro tenant sem criar o negócio', () => {
    const lucas = actor('m-lucas');
    const countBefore = db.select({ id: deals.id }).from(deals).all().length;

    for (const stageId of ['ex-1', 'beta-st-1']) {
      let thrown: unknown;
      try {
        service.create(lucas, {
          title: 'Tentativa com etapa inválida',
          valueCents: 100_000,
          contactId: 'c-1',
          funnelId: 'f-regiao',
          stageId,
        });
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(BadRequestException);
      expect((thrown as BadRequestException).getResponse()).toMatchObject({
        statusCode: 400,
        message: 'Etapa inicial inválida para o funil informado',
      });
    }
    expect(db.select({ id: deals.id }).from(deals).all()).toHaveLength(countBefore);
  });

  it('mantém a primeira etapa ordenada como padrão quando stageId não é informado', () => {
    const created = service.create(actor('m-lucas'), {
      title: 'Negócio com etapa padrão',
      valueCents: 100_000,
      contactId: 'c-1',
      funnelId: 'f-regiao',
    });

    expect(created.stageId).toBe('st-1');
    expect(created.history.at(-1)).toMatchObject({ type: 'CREATE', detail: 'Etapa Prospecção' });
  });

  it('deriva dias parados da última atividade e usa a criação quando não há histórico', () => {
    const lucas = actor('m-lucas');
    db.insert(dealHistory).values({
      id: 'h-aging-latest',
      tenantId: lucas.tenantId,
      dealId: 'd-101',
      at: '2026-11-22T18:00:00.000Z',
      actorId: lucas.id,
      actor: lucas.name,
      actorRole: lucas.role.name,
      type: 'NOTE',
      summary: 'Adicionou nota comercial',
      detail: 'Atividade mais recente para o teste de inatividade',
    }).run();
    expect(service.list(lucas).find((deal) => deal.id === 'd-101')?.stalledDays).toBe(2);

    db.insert(deals).values({
      id: 'd-aging-no-history',
      tenantId: lucas.tenantId,
      funnelId: 'f-regiao',
      stageId: 'st-1',
      contactId: 'c-1',
      ownerId: lucas.id,
      title: 'Negócio sem histórico',
      valueCents: 100_000,
      stalledDays: 99,
      finStatus: 'NOVO',
      status: 'OPEN',
      channel: 'Direto',
      createdAt: '2026-11-18T09:02:10.000Z',
      closedAt: null,
    }).run();
    expect(service.list(lucas).find((deal) => deal.id === 'd-aging-no-history')).toMatchObject({
      stalledDays: 6,
      history: [],
    });
  });

  it('adiciona novos itens de checklist somente a negócios abertos', () => {
    const owner = actor('m-carla');
    const closedBefore = service.list(owner).filter((deal) => deal.status !== 'OPEN');
    const funnels = new FunnelsService(db, new QuotaService(db));

    funnels.createCatalogKey(owner, { key: 'pos_venda', label: 'Pós-venda realizado' });

    const after = service.list(owner);
    expect(after.filter((deal) => deal.status === 'OPEN').every(
      (deal) => deal.checklist.some((item) => item.key === 'pos_venda'),
    )).toBe(true);
    expect(after.filter((deal) => deal.status !== 'OPEN')).toEqual(closedBefore);
  });

  it('bloqueia d-101 sem proposta enviada e permite a transição após concluir o requisito', () => {
    const lucas = actor('m-lucas');
    let guardError: unknown;

    try {
      service.move(lucas, 'd-101', { targetStageId: 'st-3' });
    } catch (error) {
      guardError = error;
    }

    expect(guardError).toBeInstanceOf(UnprocessableEntityException);
    const response = (guardError as UnprocessableEntityException).getResponse();
    expect(response).toMatchObject({
      statusCode: 422,
      code: 'STAGE_GUARD',
      targetStageId: 'st-3',
      missing: [{
        key: 'proposta_enviada',
        label: 'Proposta comercial enviada',
        done: false,
      }],
    });

    const blocked = service.list(lucas).find((deal) => deal.id === 'd-101');
    if (!blocked) throw new Error('d-101 deveria permanecer visível após o bloqueio');
    expect(blocked.stageId).toBe('st-1');
    expect(blocked.stalledDays).toBe(0);
    const guardBlocks = blocked.history.filter((event) => event.type === 'GUARD_BLOCK');
    expect(guardBlocks).toHaveLength(1);
    expect(guardBlocks[0]).toMatchObject({
      actor: 'Lucas Ribeiro',
      actorRole: 'Colaborador',
      summary: 'Movimentação bloqueada para "Proposta Enviada"',
      detail: 'Faltavam 1 requisito(s): Proposta comercial enviada',
    });

    service.updateChecklist(lucas, 'd-101', 'proposta_enviada', true);
    vi.setSystemTime('2026-11-27T18:00:00.000Z');
    expect(service.list(lucas).find((deal) => deal.id === 'd-101')?.stalledDays).toBe(3);
    const moved = service.move(lucas, 'd-101', { targetStageId: 'st-3' });

    expect(moved.stageId).toBe('st-3');
    expect(moved.stalledDays).toBe(0);
    expect(moved.history.filter((event) => event.type === 'GUARD_BLOCK')).toHaveLength(1);
    expect(moved.history.some(
      (event) => event.type === 'STAGE' && event.detail === 'Prospecção → Proposta Enviada',
    )).toBe(true);
  });
});
