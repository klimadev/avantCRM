import { UnprocessableEntityException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { DealsService } from '../src/crm/deals.service.js';
import { QuotaService } from '../src/common/quota.service.js';

describe('DealsService', () => {
  let db: AppDatabase;
  let service: DealsService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new DealsService(db, new QuotaService(db));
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
    expect(blocked.stalledDays).toBe(4);
    const guardBlocks = blocked.history.filter((event) => event.type === 'GUARD_BLOCK');
    expect(guardBlocks).toHaveLength(1);
    expect(guardBlocks[0]).toMatchObject({
      actor: 'Lucas Ribeiro',
      actorRole: 'Colaborador',
      summary: 'Movimentação bloqueada para "Proposta Enviada"',
      detail: 'Faltavam 1 requisito(s): Proposta comercial enviada',
    });

    service.updateChecklist(lucas, 'd-101', 'proposta_enviada', true);
    const moved = service.move(lucas, 'd-101', { targetStageId: 'st-3' });

    expect(moved.stageId).toBe('st-3');
    expect(moved.stalledDays).toBe(0);
    expect(moved.history.filter((event) => event.type === 'GUARD_BLOCK')).toHaveLength(1);
    expect(moved.history.some(
      (event) => event.type === 'STAGE' && event.detail === 'Prospecção → Proposta Enviada',
    )).toBe(true);
  });
});
