import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AcceptInviteInput,
  type InvitePreviewDto,
  type RegistrationResultDto,
} from '@avantcrm/contracts';
import { permissions } from '@avantcrm/contracts';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { hashPassword } from '../auth/password.js';
import { QuotaService } from '../common/quota.service.js';
import { newId } from '../common/ids.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  auditLogs,
  invites,
  notifications,
  roles,
  teams,
  tenants,
  users,
} from '../database/schema.js';

const managerPermissions = [
  'vendas.create',
  'vendas.archive',
  'vendas.funnels',
  'vendas.exportCsv',
  'tarefas.self',
  'tarefas.manage',
  'financeiro.view',
  'equipe.view',
  'equipe.manage',
] as const;

const collaboratorPermissions = [
  'vendas.create',
  'tarefas.self',
  'vendas.exportCsv',
] as const;

@Injectable()
export class RegistrationService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly quota: QuotaService,
  ) {}

  preview(token: string): InvitePreviewDto {
    const invite = this.db.select().from(invites).where(eq(invites.token, token)).get();
    if (!invite) throw this.invalidToken();
    this.ensureUsable(invite);

    const tenant = this.db.select({ name: tenants.name }).from(tenants)
      .where(eq(tenants.id, invite.tenantId)).get();
    const role = invite.roleId
      ? this.db.select({ name: roles.name }).from(roles).where(eq(roles.id, invite.roleId)).get()
      : undefined;
    const team = invite.teamId
      ? this.db.select({ name: teams.name }).from(teams).where(eq(teams.id, invite.teamId)).get()
      : undefined;

    return {
      kind: invite.kind,
      email: invite.email,
      companyName: invite.companyName,
      tenantName: invite.kind === 'INTERNAL' ? tenant?.name ?? null : null,
      roleName: role?.name ?? null,
      teamName: team?.name ?? null,
      plan: invite.plan,
      maxUsers: invite.maxUsers,
      maxDeals: invite.maxDeals,
      maxFunnels: invite.maxFunnels,
      trialDays: invite.trialDays,
      expiresAt: invite.expiresAt,
    };
  }

  async accept(token: string, input: AcceptInviteInput): Promise<RegistrationResultDto> {
    const invite = this.db.select().from(invites).where(eq(invites.token, token)).get();
    if (!invite) throw this.invalidToken();
    this.ensureUsable(invite);

    const passwordHash = await hashPassword(input.password);
    if (invite.kind === 'COMPANY') {
      return this.registerCompany(invite, input, passwordHash);
    }
    return this.registerInternal(invite, input, passwordHash);
  }

  private registerCompany(
    invite: typeof invites.$inferSelect,
    input: AcceptInviteInput,
    passwordHash: string,
  ): RegistrationResultDto {
    if (!invite.companyName || !invite.cnpj) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Convite sem dados completos da empresa',
        code: 'CONFLICT',
      });
    }
    if (this.db.select({ id: users.id }).from(users).where(eq(users.email, invite.email)).get()) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Já existe uma conta com este e-mail',
        code: 'CONFLICT',
      });
    }

    const tenantId = newId('tenant');
    const teamId = newId('team');
    const ownerRoleId = newId('role');
    const adminRoleId = newId('role');
    const managerRoleId = newId('role');
    const collaboratorRoleId = newId('role');
    const userId = newId('user');
    const now = new Date().toISOString();
    const trialDays = invite.trialDays ?? 14;

    this.db.transaction((tx) => {
      const accepted = tx.update(invites).set({ acceptedAt: now })
        .where(and(
          eq(invites.id, invite.id),
          isNull(invites.acceptedAt),
          eq(invites.expiresAt, invite.expiresAt),
          gt(invites.expiresAt, now),
          eq(invites.kind, 'COMPANY'),
        ))
        .run();
      if (!accepted.changes) throw this.expiredInvite();

      tx.insert(tenants).values({
        id: tenantId,
        name: invite.companyName!,
        cnpj: invite.cnpj!,
        ownerName: input.name,
        plan: invite.plan ?? 'Starter',
        mrrCents: 0,
        status: 'TRIAL',
        trialDays,
        trialEndsAt: new Date(Date.parse(now) + trialDays * 86_400_000).toISOString(),
        maxUsers: invite.maxUsers ?? 5,
        maxDeals: invite.maxDeals ?? 50,
        maxFunnels: invite.maxFunnels ?? 2,
        maxApiCalls: 50_000,
        modules: { financeiro: true, equipe: true, exportCsv: true },
        createdAt: now,
      }).run();
      tx.insert(teams).values({
        id: teamId,
        tenantId,
        name: 'Geral',
        desc: 'Equipe principal',
        color: '#FA541C',
        managerId: userId,
      }).run();
      tx.insert(roles).values([
        {
          id: ownerRoleId,
          tenantId,
          name: 'Dono',
          level: 4,
          dataScope: 'ALL',
          permissions: [...permissions],
        },
        {
          id: adminRoleId,
          tenantId,
          name: 'Administrador',
          level: 3,
          dataScope: 'ALL',
          permissions: permissions.filter((permission) => permission !== 'tenant.billing'),
        },
        {
          id: managerRoleId,
          tenantId,
          name: 'Gerente',
          level: 2,
          dataScope: 'TEAM',
          permissions: [...managerPermissions],
        },
        {
          id: collaboratorRoleId,
          tenantId,
          name: 'Colaborador',
          level: 1,
          dataScope: 'OWN',
          permissions: [...collaboratorPermissions],
        },
      ]).run();
      tx.insert(users).values({
        id: userId,
        tenantId,
        teamId,
        roleId: ownerRoleId,
        email: invite.email,
        name: input.name,
        initials: this.initials(input.name),
        color: '#16181B',
        isSuperAdmin: false,
        passwordHash,
        managerId: null,
        lastLoginAt: null,
      }).run();
      tx.update(invites).set({ tenantId }).where(eq(invites.id, invite.id)).run();
      tx.insert(auditLogs).values({
        id: newId('aud'),
        tenantId,
        actorId: userId,
        actorName: input.name,
        action: 'REGISTRATION_COMPLETED',
        detail: `Tenant ${invite.companyName} criado a partir do convite ${invite.id}.`,
        at: now,
      }).run();
      tx.insert(notifications).values({
        id: newId('ntf'),
        tenantId,
        userId,
        type: 'REGISTRATION',
        title: 'Conta ativada',
        body: `Bem-vindo ao ${invite.companyName}. Sua conta está pronta para uso.`,
        at: now,
        readAt: null,
      }).run();
    });

    return { ok: true, email: invite.email, tenantId };
  }

  private registerInternal(
    invite: typeof invites.$inferSelect,
    input: AcceptInviteInput,
    passwordHash: string,
  ): RegistrationResultDto {
    if (!invite.roleId || !invite.teamId) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Convite interno sem perfil ou equipe',
        code: 'CONFLICT',
      });
    }
    const role = this.db.select().from(roles).where(and(
      eq(roles.id, invite.roleId),
      eq(roles.tenantId, invite.tenantId),
    )).get();
    const team = this.db.select().from(teams).where(and(
      eq(teams.id, invite.teamId),
      eq(teams.tenantId, invite.tenantId),
    )).get();
    if (!role || !team) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Perfil ou equipe do convite não existe mais',
        code: 'CONFLICT',
      });
    }
    if (this.db.select({ id: users.id }).from(users).where(eq(users.email, invite.email)).get()) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Já existe uma conta com este e-mail',
        code: 'CONFLICT',
      });
    }
    this.quota.assert('users', invite.tenantId);

    const userId = newId('user');
    const now = new Date().toISOString();
    this.db.transaction((tx) => {
      const accepted = tx.update(invites).set({ acceptedAt: now })
        .where(and(
          eq(invites.id, invite.id),
          isNull(invites.acceptedAt),
          eq(invites.expiresAt, invite.expiresAt),
          gt(invites.expiresAt, now),
          eq(invites.kind, 'INTERNAL'),
        ))
        .run();
      if (!accepted.changes) throw this.expiredInvite();

      tx.insert(users).values({
        id: userId,
        tenantId: invite.tenantId,
        teamId: team.id,
        roleId: role.id,
        email: invite.email,
        name: input.name,
        initials: this.initials(input.name),
        color: '#2563EB',
        isSuperAdmin: false,
        passwordHash,
        managerId: null,
        lastLoginAt: null,
      }).run();
      tx.insert(auditLogs).values({
        id: newId('aud'),
        tenantId: invite.tenantId,
        actorId: userId,
        actorName: input.name,
        action: 'REGISTRATION_COMPLETED',
        detail: `Convite interno ${invite.id} aceito.`,
        at: now,
      }).run();
    });

    return { ok: true, email: invite.email, tenantId: invite.tenantId };
  }

  private ensureUsable(invite: typeof invites.$inferSelect): void {
    if (invite.acceptedAt || Date.parse(invite.expiresAt) <= Date.now()) {
      throw this.expiredInvite();
    }
  }

  private expiredInvite(): HttpException {
    return new HttpException({
      statusCode: 410,
      message: 'Convite expirado ou já aceito',
      code: 'TOKEN_EXPIRED',
    }, HttpStatus.GONE);
  }

  private invalidToken(): NotFoundException {
    return new NotFoundException({
      statusCode: 404,
      message: 'Convite não encontrado',
      code: 'TOKEN_INVALID',
    });
  }

  private initials(name: string): string {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }
}
