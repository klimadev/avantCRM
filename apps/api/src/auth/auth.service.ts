import { createHash, randomBytes } from 'node:crypto';
import { ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { permissions } from '@avantcrm/contracts';
import type { LoginInput, SetupInput, UserDto } from '@avantcrm/contracts';
import { and, eq, gt } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { roles, sessions, tenants, teams, users } from '../database/schema.js';
import { hashPassword, verifyPassword } from './password.js';
import { toUserDto } from './user-dto.js';
import { newId } from '../common/ids.js';

const invalidCredentials = () => new UnauthorizedException({
  statusCode: 401,
  message: 'E-mail ou senha inválidos',
  code: 'INVALID_CREDENTIALS',
});

@Injectable()
export class AuthService {
  private readonly dummyHash = hashPassword('dummy-password-for-constant-time-login');

  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly audit: AuditService,
  ) {}

  async login(input: LoginInput): Promise<{ token: string; user: UserDto; maxAge: number }> {
    const row = this.db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.email, input.email))
      .get();

    const valid = row
      ? await verifyPassword(row.user.passwordHash, input.password).catch(() => false)
      : await verifyPassword(await this.dummyHash, input.password).catch(() => false);
    if (!row || !valid) throw invalidCredentials();

    const token = randomBytes(32).toString('base64url');
    const maxAge = this.sessionTtlMs();
    const now = new Date();
    this.db.insert(sessions).values({
      tokenHash: this.hashToken(token),
      tenantId: row.user.tenantId,
      userId: row.user.id,
      expiresAt: now.getTime() + maxAge,
      createdAt: now.toISOString(),
    }).run();
    this.db.update(users).set({ lastLoginAt: now.toISOString() }).where(eq(users.id, row.user.id)).run();
    const user = toUserDto(row.user, row.role);
    this.audit.record({
      tenantId: user.tenantId,
      actorId: user.id,
      actorName: user.name,
      action: 'AUTH_LOGIN',
      detail: 'Acesso realizado com sucesso pelo painel web.',
    });
    return { token, user, maxAge };
  }

  async needsSetup(): Promise<{ needsSetup: boolean }> {
    const existing = this.db.select({ id: users.id }).from(users).limit(1).get();
    return { needsSetup: !existing };
  }

  async setup(input: SetupInput): Promise<{ token: string; user: UserDto; maxAge: number }> {
    const passwordHash = await hashPassword(input.password);

    return this.db.transaction((tx) => {
      const existing = tx.select({ id: users.id }).from(users).limit(1).get();
      if (existing) {
        throw new ConflictException({
          statusCode: 409,
          message: 'O setup de primeiro acesso já foi realizado.',
          code: 'SETUP_UNAVAILABLE',
        });
      }

      const tenantId = newId('tenant');
      const teamId = newId('team');
      const roleId = newId('role');
      const userId = newId('user');
      const now = new Date();
      const iso = now.toISOString();
      const initials = (input.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('') || 'AV');

      tx.insert(tenants).values({
        id: tenantId,
        name: input.tenantName?.trim() || 'avantCRM',
        cnpj: '',
        ownerName: input.name,
        plan: 'Enterprise',
        mrrCents: 0,
        status: 'EM DIA',
        trialDays: 0,
        maxUsers: 25,
        maxDeals: 500,
        maxFunnels: 5,
        maxApiCalls: 50_000,
        modules: { financeiro: true, equipe: true, exportCsv: true },
        createdAt: iso,
      }).run();

      tx.insert(teams).values({
        id: teamId,
        tenantId,
        name: 'Geral',
        desc: 'Equipe principal',
        color: '#FA541C',
        managerId: userId,
      }).run();

      tx.insert(roles).values({
        id: roleId,
        tenantId,
        name: 'Dono',
        level: 4,
        dataScope: 'ALL',
        permissions: [...permissions],
      }).run();

      tx.insert(users).values({
        id: userId,
        tenantId,
        teamId,
        roleId,
        email: input.email,
        name: input.name,
        initials,
        color: '#16181B',
        isSuperAdmin: true,
        passwordHash,
        managerId: null,
        lastLoginAt: null,
      }).run();

      const token = randomBytes(32).toString('base64url');
      const maxAge = this.sessionTtlMs();
      tx.insert(sessions).values({
        tokenHash: this.hashToken(token),
        tenantId,
        userId,
        expiresAt: now.getTime() + maxAge,
        createdAt: iso,
      }).run();

      const row = tx.select({ user: users, role: roles })
        .from(users)
        .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
        .where(eq(users.id, userId))
        .get();
      if (!row) throw new Error('Falha ao ler o usuário criado no setup.');
      const user = toUserDto(row.user, row.role);

      this.audit.record({
        tenantId,
        actorId: userId,
        actorName: input.name,
        action: 'SETUP_COMPLETED',
        detail: 'Primeiro superadmin criado via setup de primeiro acesso.',
      });

      return { token, user, maxAge };
    });
  }

  authenticate(token: string | undefined): UserDto {
    if (!token) throw invalidCredentials();
    const tokenHash = this.hashToken(token);
    const row = this.db.select({ session: sessions, user: users, role: roles })
      .from(sessions)
      .innerJoin(users, and(eq(sessions.userId, users.id), eq(sessions.tenantId, users.tenantId)))
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, users.tenantId)))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, Date.now())))
      .get();
    if (!row) throw invalidCredentials();
    return toUserDto(row.user, row.role, row.session.impersonateTenantId);
  }

  impersonate(token: string | undefined, tenantId: string): void {
    if (!token) throw invalidCredentials();
    this.db.update(sessions)
      .set({ impersonateTenantId: tenantId })
      .where(and(eq(sessions.tokenHash, this.hashToken(token)), gt(sessions.expiresAt, Date.now())))
      .run();
  }

  stopImpersonating(token: string | undefined): void {
    if (!token) throw invalidCredentials();
    this.db.update(sessions)
      .set({ impersonateTenantId: null })
      .where(and(eq(sessions.tokenHash, this.hashToken(token)), gt(sessions.expiresAt, Date.now())))
      .run();
  }

  logout(token: string | undefined): void {
    if (token) this.db.delete(sessions).where(eq(sessions.tokenHash, this.hashToken(token))).run();
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private sessionTtlMs(): number {
    const configured = Number(process.env.SESSION_TTL_HOURS ?? 24 * 7);
    const hours = Number.isFinite(configured) && configured > 0 ? configured : 24 * 7;
    return hours * 60 * 60 * 1000;
  }
}
