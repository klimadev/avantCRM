import { ForbiddenException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { invites, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { EquipeService } from '../src/equipe/equipe.service.js';

describe('Autoridade para convidar Dono', () => {
  let db: AppDatabase;
  let service: EquipeService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new EquipeService(db);
  });

  afterEach(() => db.$client.close());

  function actor(userId: string): UserDto {
    const row = db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error(`Usuário de teste não encontrado: ${userId}`);
    return toUserDto(row.user, row.role);
  }

  function inviteInput(email: string, roleId = 'r-owner', teamId = 'team-sul') {
    return { kind: 'INTERNAL' as const, email, roleId, teamId };
  }

  function expectNoInvite(email: string): void {
    expect(db.select({ id: invites.id }).from(invites).where(eq(invites.email, email)).all()).toEqual([]);
  }

  it('permite que um Dono ALL do próprio tenant convide outro Dono', () => {
    const invite = service.createInvite(actor('m-carla'), inviteInput('novo.dono@avant.com.br'));

    expect(invite).toMatchObject({
      email: 'novo.dono@avant.com.br',
      roleName: 'Dono (OWNER)',
      teamName: 'Comercial Sul',
      status: 'ATIVO',
    });
    expect(db.select({ id: invites.id }).from(invites).where(eq(invites.email, invite.email ?? '')).get()).toBeDefined();
  });

  it.each([
    ['Gerente', 'm-rafael'],
    ['Vendedor', 'm-lucas'],
  ])('%s recebe 403 ao convidar Dono e nada persiste', (_label, userId) => {
    const email = `${userId}.dono@avant.com.br`;

    expect(() => service.createInvite(actor(userId), inviteInput(email))).toThrow(ForbiddenException);
    expectNoInvite(email);
  });

  it('bloqueia Dono de outro tenant, impersonação e nível 4 sem tenant.roles', () => {
    const crossTenantEmail = 'cross.tenant@avant.com.br';
    expect(() => service.createInvite(actor('beta-beatriz'), inviteInput(crossTenantEmail))).toThrow(ForbiddenException);
    expectNoInvite(crossTenantEmail);

    const impersonated: UserDto = {
      ...actor('m-carla'),
      tenantId: 'tenant-beta',
      impersonatedTenantId: 'tenant-beta',
    };
    const impersonatedEmail = 'impersonado@beta.com.br';
    expect(() => service.createInvite(
      impersonated,
      inviteInput(impersonatedEmail, 'beta-r-owner', 'team-beta'),
    )).toThrow(ForbiddenException);
    expectNoInvite(impersonatedEmail);

    const owner = actor('m-carla');
    const withoutRoleAdministration: UserDto = {
      ...owner,
      role: {
        ...owner.role,
        permissions: owner.role.permissions.filter((permission) => permission !== 'tenant.roles'),
      },
    };
    const unauthorizedEmail = 'dono.sem.cargos@avant.com.br';
    expect(() => service.createInvite(
      withoutRoleAdministration,
      inviteInput(unauthorizedEmail),
    )).toThrow(ForbiddenException);
    expectNoInvite(unauthorizedEmail);
  });
});
