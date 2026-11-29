import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { permissions, type SetupInput } from '@avantcrm/contracts';
import { AuthService } from '../src/auth/auth.service.js';
import { AuditService } from '../src/common/audit.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';

function setupInput(overrides: Partial<SetupInput> = {}): SetupInput {
  return {
    name: 'Carla Mendes',
    email: 'carla@avant.com.br',
    password: 'senhaForte123',
    ...overrides,
  };
}

describe('Setup de primeiro acesso (zero usuários)', () => {
  let db: AppDatabase;
  let auth: AuthService;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    auth = new AuthService(db, new AuditService(db));
  });

  afterEach(() => {
    db.$client.close();
  });

  it('informa que o setup é necessário quando não há usuários', async () => {
    expect(await auth.needsSetup()).toEqual({ needsSetup: true });
  });

  it('cria tenant, equipe, role nível 4, superadmin e sessão autenticável', async () => {
    const result = await auth.setup(setupInput({ tenantName: 'Avant Operação' }));

    expect(typeof result.user.id).toBe('string');
    expect(typeof result.user.tenantId).toBe('string');
    expect(typeof result.user.homeTenantId).toBe('string');
    expect(typeof result.user.teamId).toBe('string');
    expect(result.user).toMatchObject({
      email: 'carla@avant.com.br',
      name: 'Carla Mendes',
      initials: 'CM',
      color: '#16181B',
      isSuperAdmin: true,
    });
    expect(typeof result.user.role.id).toBe('string');
    expect(result.user.role).toMatchObject({
      name: 'Dono',
      level: 4,
      dataScope: 'ALL',
    });
    expect(result.user.role.permissions).toEqual([...permissions]);
    expect(typeof result.token).toBe('string');
    expect(typeof result.maxAge).toBe('number');

    const authenticated = auth.authenticate(result.token);
    expect(authenticated).toMatchObject({
      id: result.user.id,
      tenantId: result.user.tenantId,
      email: 'carla@avant.com.br',
      isSuperAdmin: true,
    });

    expect(await auth.needsSetup()).toEqual({ needsSetup: false });
  });

  it('rejeita segunda tentativa com 409 SETUP_UNAVAILABLE', async () => {
    await auth.setup(setupInput());

    await expect(
      auth.setup(setupInput({ email: 'outro@avant.com.br' })),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'SETUP_UNAVAILABLE' },
    });
  });

  it('concorrência resulta em exatamente um sucesso e nenhum segundo superadmin', async () => {
    const inputs = Array.from({ length: 6 }, (_, index) =>
      setupInput({ email: `usuario${index + 1}@avant.com.br`, name: `Usuário ${index + 1}` }),
    );

    const results = await Promise.allSettled(inputs.map((input) => auth.setup(input)));

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    expect(fulfilled).toHaveLength(1);

    for (const result of results) {
      if (result.status === 'rejected') {
        expect(result.reason).toMatchObject({
          status: 409,
          response: { code: 'SETUP_UNAVAILABLE' },
        });
      }
    }
    const authenticated = auth.authenticate(fulfilled[0]!.value.token);
    expect(authenticated.isSuperAdmin).toBe(true);

    await expect(
      auth.setup(setupInput({ email: 'nunca@avant.com.br' })),
    ).rejects.toMatchObject({
      status: 409,
      response: { code: 'SETUP_UNAVAILABLE' },
    });
    expect(await auth.needsSetup()).toEqual({ needsSetup: false });
  });
});
