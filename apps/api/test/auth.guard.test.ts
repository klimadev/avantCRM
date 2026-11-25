import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuthGuard } from '../src/auth/auth.guard.js';
import { AuthService } from '../src/auth/auth.service.js';
import type { AuthenticatedRequest } from '../src/auth/current-user.js';
import { AuditService } from '../src/common/audit.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { tenants } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';

describe('AuthGuard', () => {
  let db: AppDatabase;
  let guard: AuthGuard;
  let token: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await seedDatabase(db);
    const auth = new AuthService(db, new AuditService(db));
    guard = new AuthGuard(new Reflector(), auth, new QuotaService(db), db);
    token = (await auth.login({ email: 'carla@avant.com.br', password: 'avant2026' })).token;
    auth.impersonate(token, 'tenant-beta');
  });

  afterEach(() => {
    db.$client.close();
  });

  function httpContext(method: string, path: string): { context: ExecutionContext; request: AuthenticatedRequest } {
    const request = { cookies: { avant_session: token }, method, path } as unknown as AuthenticatedRequest;
    const context = {
      getHandler: () => () => undefined,
      getClass: () => Object,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  }

  it('permite que DELETE /api/platform/impersonate chegue à autorização do controlador', () => {
    const { context, request } = httpContext('DELETE', '/api/platform/impersonate');

    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toMatchObject({
      homeTenantId: 'tenant-avant',
      tenantId: 'tenant-beta',
      impersonatedTenantId: 'tenant-beta',
    });
  });

  it('rejeita outra mutação durante a impersonação', () => {
    const { context } = httpContext('POST', '/api/platform/impersonate');

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it.each(['/api/export/csv', '/api/export/csv/'])('rejeita CSV desabilitado em %s', (path) => {
    db.update(tenants)
      .set({ modules: { financeiro: false, equipe: true, exportCsv: false } })
      .where(eq(tenants.id, 'tenant-beta'))
      .run();
    const { context } = httpContext('GET', path);

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
