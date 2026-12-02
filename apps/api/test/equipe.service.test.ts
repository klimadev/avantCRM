import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { EquipeService } from '../src/equipe/equipe.service.js';

describe('EquipeService', () => {
  let db: AppDatabase;
  let service: EquipeService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new EquipeService(db);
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

  it('exige papel e equipe e rejeita contas e convites ativos duplicados', () => {
    const manager = actor('m-rafael');

    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'sem.papel@avant.com.br',
      teamId: 'team-sul',
    })).toThrow(BadRequestException);
    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'sem.equipe@avant.com.br',
      roleId: 'r-collab',
    })).toThrow(BadRequestException);
    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'lucas@avant.com.br',
      roleId: 'r-collab',
      teamId: 'team-sul',
    })).toThrow(ConflictException);
    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'NOVO.COLABORADOR@avant.com.br',
      roleId: 'r-collab',
      teamId: 'team-sul',
    })).toThrow(ConflictException);
  });

  it('não permite que gestores criem donos ou deleguem papéis acima de sua autoridade', () => {
    const manager = actor('m-rafael');

    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'dono.indevido@avant.com.br',
      roleId: 'r-owner',
      teamId: 'team-sul',
    })).toThrow(ForbiddenException);
    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'admin.indevido@avant.com.br',
      roleId: 'r-admin',
      teamId: 'team-sul',
    })).toThrow(ForbiddenException);

    db.insert(roles).values({
      id: 'r-extra-permission',
      tenantId: 'tenant-avant',
      name: 'Colaborador financeiro',
      level: 1,
      dataScope: 'OWN',
      permissions: ['vendas.create', 'tenant.billing'],
    }).run();
    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'permissao.indevida@avant.com.br',
      roleId: 'r-extra-permission',
      teamId: 'team-sul',
    })).toThrow(ForbiddenException);
  });

  it('permite delegação administrativa autorizada e convite de dono pelo próprio dono', () => {
    const owner = actor('m-carla');

    const invite = service.createInvite(owner, {
      kind: 'INTERNAL',
      email: 'novo.admin@avant.com.br',
      roleId: 'r-admin',
      teamId: 'team-exp',
    });
    expect(invite.roleName).toBe('Administrador');
    expect(invite.teamName).toBe('Expansão & Carteira');

    const ownerInvite = service.createInvite(owner, {
      kind: 'INTERNAL',
      email: 'outro.dono@avant.com.br',
      roleId: 'r-owner',
      teamId: 'team-sul',
    });
    expect(ownerInvite.roleName).toBe('Dono (OWNER)');
    expect(ownerInvite.status).toBe('ATIVO');
  });

  it('limita os convites de um gestor à própria equipe', () => {
    const manager = actor('m-rafael');

    expect(() => service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'fora.da.equipe@avant.com.br',
      roleId: 'r-collab',
      teamId: 'team-exp',
    })).toThrow(BadRequestException);

    const valid = service.createInvite(manager, {
      kind: 'INTERNAL',
      email: 'novo.colaborador.sul@avant.com.br',
      roleId: 'r-collab',
      teamId: 'team-sul',
    });
    expect(valid.roleName).toBe('Colaborador');
    expect(valid.teamName).toBe('Comercial Sul');
  });

  it('não expõe nem permite revogar tokens de convites fora do escopo administrativo', () => {
    const owner = actor('m-carla');
    const manager = actor('m-rafael');
    const outOfScope = service.createInvite(owner, {
      kind: 'INTERNAL',
      email: 'novo.colaborador.exp@avant.com.br',
      roleId: 'r-collab',
      teamId: 'team-exp',
    });

    expect(service.listInvites(manager).map((invite) => invite.token)).toEqual(['demo-convite-equipe']);
    expect(service.listInvites(owner).map((invite) => invite.token)).toContain(outOfScope.token);
    expect(() => service.deleteInvite(manager, outOfScope.id)).toThrow(NotFoundException);
    expect(service.listInvites(owner).some((invite) => invite.id === outOfScope.id)).toBe(true);

    service.deleteInvite(manager, 'invite-internal-demo');
    expect(service.listInvites(manager)).toEqual([]);
    expect(service.listInvites(owner).some((invite) => invite.id === outOfScope.id)).toBe(true);
  });

  it('permite operações válidas do gestor sem exigir tenant.roles quando o papel não muda', () => {
    const manager = actor('m-rafael');

    const updated = service.updateMember(manager, 'm-lucas', {
      name: 'Lucas Ribeiro Santos',
      roleId: 'r-collab',
      managerId: 'm-mariana',
    });

    expect(updated.name).toBe('Lucas Ribeiro Santos');
    expect(updated.roleId).toBe('r-collab');
    expect(updated.managerId).toBe('m-mariana');
  });

  it('bloqueia leitura e alteração de membros e destinos fora da equipe do gestor', () => {
    const manager = actor('m-rafael');

    expect(() => service.updateMember(manager, 'm-bruno', { name: 'Alteração indevida' }))
      .toThrow(NotFoundException);
    expect(db.select().from(users).where(eq(users.id, 'm-bruno')).get()?.name).toBe('Bruno Alves');

    expect(() => service.updateMember(manager, 'm-lucas', { teamId: 'team-exp' }))
      .toThrow(BadRequestException);
    expect(() => service.updateMember(manager, 'm-lucas', { managerId: 'm-bruno' }))
      .toThrow(BadRequestException);
  });

  it('exige tenant.roles somente em mudanças reais de papel e nunca delega o papel de dono', () => {
    const manager = actor('m-rafael');
    const owner = actor('m-carla');

    expect(() => service.updateMember(manager, 'm-lucas', { roleId: 'r-admin' }))
      .toThrow(ForbiddenException);
    expect(() => service.updateMember(owner, 'm-lucas', { roleId: 'r-owner' }))
      .toThrow(ForbiddenException);

    const updated = service.updateMember(owner, 'm-lucas', { roleId: 'r-admin' });
    expect(updated.roleId).toBe('r-admin');
    expect(updated.level).toBe(3);
  });

  it('calcula presença pela atividade real das requisições, não pelo último login', () => {
    const now = new Date().toISOString();
    db.update(users).set({ lastLoginAt: now, lastSeenAt: null }).where(eq(users.id, 'm-bruno')).run();
    expect(service.overview(actor('m-carla')).members.find((member) => member.id === 'm-bruno')?.status)
      .toBe('Inativo');

    db.update(users).set({ lastSeenAt: now }).where(eq(users.id, 'm-bruno')).run();
    expect(service.overview(actor('m-carla')).members.find((member) => member.id === 'm-bruno')?.status)
      .toBe('Online');
  });
});
