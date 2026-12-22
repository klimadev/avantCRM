import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { permissions } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { AuthService } from '../src/auth/auth.service.js';
import { AuditService } from '../src/common/audit.service.js';
import { backfillRolePresets } from '../src/database/backfill-role-presets.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { roles, teams, tenants, users } from '../src/database/schema.js';

describe('cargos padrão', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  afterEach(() => {
    db.$client.close();
  });

  it('preenche cargos ausentes em todos os tenants sem duplicar nem sobrescrever legados', () => {
    const now = new Date().toISOString();
    db.insert(tenants).values([
      { id: 'tenant-legacy', name: 'Legado', createdAt: now },
      { id: 'tenant-empty', name: 'Sem cargos', createdAt: now },
    ]).run();
    db.insert(teams).values({
      id: 'team-legacy',
      tenantId: 'tenant-legacy',
      name: 'Equipe legada',
    }).run();
    db.insert(roles).values([
      {
        id: 'legacy-owner',
        tenantId: 'tenant-legacy',
        name: 'Dono (OWNER)',
        level: 4,
        dataScope: 'ALL',
        permissions: [...permissions],
      },
      {
        id: 'legacy-manager',
        tenantId: 'tenant-legacy',
        name: 'Gerente Comercial',
        level: 3,
        dataScope: 'ALL',
        permissions: ['equipe.view'],
      },
    ]).run();
    db.insert(users).values({
      id: 'user-legacy',
      tenantId: 'tenant-legacy',
      teamId: 'team-legacy',
      roleId: 'legacy-manager',
      email: 'legado@example.com',
      name: 'Usuário Legado',
      initials: 'UL',
      color: '#16181B',
      passwordHash: 'unused',
    }).run();

    backfillRolePresets(db);

    const legacyRoles = db.select().from(roles)
      .where(eq(roles.tenantId, 'tenant-legacy'))
      .all();
    expect(legacyRoles).toHaveLength(4);
    expect(legacyRoles.filter((role) => role.name === 'Dono')).toHaveLength(1);
    expect(legacyRoles.filter((role) => role.name === 'Gerente Comercial')).toHaveLength(1);
    expect(legacyRoles.filter((role) => role.name === 'Vendedor / SDR')).toHaveLength(1);
    expect(legacyRoles.find((role) => role.id === 'legacy-manager')).toMatchObject({
      tenantId: 'tenant-legacy',
      name: 'Gerente Comercial',
      level: 3,
      dataScope: 'ALL',
      permissions: ['equipe.view'],
    });
    expect(legacyRoles.find((role) => role.id === 'legacy-owner')).toMatchObject({
      name: 'Dono (OWNER)',
      level: 4,
    });
    expect(db.select().from(roles).where(eq(roles.tenantId, 'tenant-empty')).all()).toHaveLength(3);

    const rolesAfterFirstRun = db.select().from(roles).all();
    const usersAfterFirstRun = db.select().from(users).all();

    backfillRolePresets(db);

    expect(db.select().from(roles).all()).toEqual(rolesAfterFirstRun);
    expect(db.select().from(users).all()).toEqual(usersAfterFirstRun);
    expect(db.select().from(users).where(eq(users.id, 'user-legacy')).get()?.roleId).toBe('legacy-manager');
  });

  it('cria os três presets no setup e vincula o usuário ao Dono imutável', async () => {
    const auth = new AuthService(db, new AuditService(db));
    const result = await auth.setup({
      name: 'Carla Mendes',
      email: 'carla@example.com',
      password: 'senhaForte123',
      tenantName: 'Tenant novo',
    });

    const tenantRoles = db.select().from(roles)
      .where(eq(roles.tenantId, result.user.tenantId))
      .all();
    expect(tenantRoles).toHaveLength(3);
    expect(tenantRoles).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'Dono',
        level: 4,
        dataScope: 'ALL',
        permissions: [...permissions],
      }),
      expect.objectContaining({
        name: 'Gerente Comercial',
        level: 2,
        dataScope: 'TEAM',
        permissions: [
          'vendas.create',
          'vendas.archive',
          'vendas.funnels',
          'campaigns.view',
          'campaigns.manage',
          'ia.manage',
          'ia.use',
          'tarefas.self',
          'tarefas.manage',
          'financeiro.view',
          'equipe.view',
          'equipe.manage',
        ],
      }),
      expect.objectContaining({
        name: 'Vendedor / SDR',
        level: 1,
        dataScope: 'OWN',
        permissions: ['vendas.create', 'tarefas.self', 'campaigns.view', 'ia.use'],
      }),
    ]));
    expect(result.user.role.id).toBe(tenantRoles.find((role) => role.name === 'Dono')?.id);
    expect(result.user.role).toMatchObject({ name: 'Dono', level: 4, dataScope: 'ALL' });
  });
});
