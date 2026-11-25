import { type CanActivate, type ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { tenants, users } from '../database/schema.js';
import { QuotaService } from '../common/quota.service.js';
import { IS_PUBLIC_ROUTE } from './public.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedRequest } from './current-user.js';

const presenceWriteIntervalMs = 60_000;
const readOnlyMethods = ['GET', 'HEAD', 'OPTIONS'];
const processedRequests = new WeakSet<AuthenticatedRequest>();

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    private readonly quota: QuotaService,
    @Inject(DATABASE) private readonly db: AppDatabase,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_ROUTE, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const token = typeof cookies?.avant_session === 'string' ? cookies.avant_session : undefined;
    request.user = this.auth.authenticate(token);
    if (processedRequests.has(request)) return true;
    processedRequests.add(request);
    this.updatePresence(request.user.id);
    const stoppingImpersonation = Boolean(request.user.impersonatedTenantId)
      && request.method === 'DELETE'
      && request.path === '/api/platform/impersonate';
    if (request.user.impersonatedTenantId && !readOnlyMethods.includes(request.method) && !stoppingImpersonation) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Impersonação é somente leitura',
        code: 'IMPERSONATION_READ_ONLY',
      });
    }
    if (!stoppingImpersonation) {
      this.quota.assert('apiCalls', request.user.tenantId);
      this.quota.registerApiCall(request.user.tenantId);
    }
    this.assertTenantModule(request.path, request.user.tenantId);
    return true;
  }

  private updatePresence(userId: string): void {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - presenceWriteIntervalMs).toISOString();
    this.db.update(users)
      .set({ lastSeenAt: now.toISOString() })
      .where(and(eq(users.id, userId), or(isNull(users.lastSeenAt), lt(users.lastSeenAt, staleBefore))))
      .run();
  }

  private assertTenantModule(requestPath: string, tenantId: string): void {
    const path = requestPath.replace(/^\/api(?=\/|$)/, '').replace(/\/+$/, '');
    const module = path === '/export/csv'
      ? 'exportCsv'
      : path === '/finance' || path.startsWith('/finance/')
        ? 'financeiro'
        : path === '/equipe' || path.startsWith('/equipe/')
          ? 'equipe'
          : undefined;
    if (!module) return;

    const tenant = this.db.select({ modules: tenants.modules }).from(tenants).where(eq(tenants.id, tenantId)).get();
    if (!tenant?.modules[module]) {
      throw new ForbiddenException({
        statusCode: 403,
        message: 'Módulo desabilitado para este tenant',
        code: 'MODULE_DISABLED',
      });
    }
  }
}
