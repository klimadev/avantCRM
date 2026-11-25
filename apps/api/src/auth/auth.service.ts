import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { LoginInput, UserDto } from '@avantcrm/contracts';
import { and, eq, gt } from 'drizzle-orm';
import { AuditService } from '../common/audit.service.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { roles, sessions, users } from '../database/schema.js';
import { hashPassword, verifyPassword } from './password.js';
import { toUserDto } from './user-dto.js';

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
