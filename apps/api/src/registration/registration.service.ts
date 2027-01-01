import {
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  defaultTrialDays,
  isPlan,
  planDefaults,
  type AcceptInviteInput,
  type InvitePreviewDto,
  type InviteValidationDto,
  type RegistrationResultDto,
  rolePresetMetadata,
  rolePresets,
} from '@avantcrm/contracts';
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

    const preview: InvitePreviewDto = {
      kind: invite.kind,
      email: invite.email ?? null,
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
    return preview;
  }

  validate(token: string): InviteValidationDto {
    const preview = this.preview(token);
    const organizationName = preview.kind === 'COMPANY' ? preview.companyName : preview.tenantName;
    const roleName = preview.kind === 'COMPANY' ? 'Dono' : preview.roleName;
    if (!organizationName || !roleName) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Convite sem dados completos',
        code: 'CONFLICT',
      });
    }
    let maskedEmail: string | null = null;
    if (preview.email) {
      const [local = '', domain = ''] = preview.email.split('@');
      maskedEmail = `${local.slice(0, 1)}***@${domain}`;
    }
    const validation: InviteValidationDto = {
      email: maskedEmail,
      organizationName,
      roleName,
    };
    return validation;
  }

  async accept(
    token: string,
    input: Omit<AcceptInviteInput, 'name'> & { name?: string; email?: string },
  ): Promise<RegistrationResultDto> {
    const invite = this.db.select().from(invites).where(eq(invites.token, token)).get();
    if (!invite) throw this.invalidToken();
    this.ensureUsable(invite);

    // Se o convite não tem email pré-definido, exige email no input
    const email = invite.email ?? input.email;
    if (!email) {
      throw new ConflictException({
        statusCode: 409,
        message: 'E-mail é obrigatório para completar o cadastro',
        code: 'EMAIL_REQUIRED',
      });
    }

    const name = input.name ?? (email.split('@', 1)[0]?.slice(0, 120) || 'Usuário');
    const acceptInput: AcceptInviteInput & { email: string } = { ...input, name, email };
    const passwordHash = await hashPassword(input.password);
    if (invite.kind === 'COMPANY') {
      return this.registerCompany(invite, acceptInput, passwordHash);
    }
    return this.registerInternal(invite, acceptInput, passwordHash);
  }

  private registerCompany(
    invite: typeof invites.$inferSelect,
    input: AcceptInviteInput & { email: string },
    passwordHash: string,
  ): RegistrationResultDto {
    if (!invite.companyName || (!invite.cnpj && !invite.cpf)) {
      throw new ConflictException({
        statusCode: 409,
        message: 'Convite sem dados completos da empresa',
        code: 'CONFLICT',
      });
    }

    let documentType: 'CNPJ' | 'CPF' = 'CNPJ';
    let cnpj: string | null = null;
    let cpf: string | null = null;

    if (invite.documentType) {
      documentType = invite.documentType;
      if (documentType === 'CNPJ') cnpj = invite.cnpj ?? null;
      else cpf = invite.cpf ?? null;
    } else if (invite.cnpj) {
      // Backward compatibility: if no documentType but has cnpj
      documentType = 'CNPJ';
      cnpj = invite.cnpj;
    } else if (invite.cpf) {
      documentType = 'CPF';
      cpf = invite.cpf;
    }

    const tenantId = newId('tenant');
    const teamId = newId('team');
    const roleIds = {
      OWNER: newId('role'),
      SALES_MANAGER: newId('role'),
      SELLER_SDR: newId('role'),
    };
    const userId = newId('user');
    const now = new Date().toISOString();
    const trialDays = invite.trialDays ?? defaultTrialDays;
    const plan = isPlan(invite.plan) ? invite.plan : 'Starter';
    const limits = planDefaults[plan];
    const email = input.email;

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
      if (tx.select({ id: users.id }).from(users).where(eq(users.email, email)).get()) {
        throw new ConflictException({
          statusCode: 409,
          message: 'Já existe uma conta com este e-mail',
          code: 'CONFLICT',
        });
      }

      tx.insert(tenants).values({
        id: tenantId,
        name: invite.companyName!,
        documentType,
        cnpj,
        cpf,
        ownerName: input.name,
        plan,
        mrrCents: 0,
        status: 'TRIAL',
        trialDays,
        trialEndsAt: new Date(Date.parse(now) + trialDays * 86_400_000).toISOString(),
        maxUsers: invite.maxUsers ?? limits.maxUsers,
        maxDeals: invite.maxDeals ?? limits.maxDeals,
        maxFunnels: invite.maxFunnels ?? limits.maxFunnels,
        maxApiCalls: limits.maxApiCalls,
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
      tx.insert(roles).values(rolePresets.map((preset) => {
        const role = rolePresetMetadata[preset];
        return {
          id: roleIds[preset],
          tenantId,
          name: role.name,
          level: role.level,
          dataScope: role.dataScope,
          permissions: [...role.permissions],
        };
      })).run();
      tx.insert(users).values({
        id: userId,
        tenantId,
        teamId,
        roleId: roleIds.OWNER,
        email,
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

    return { ok: true, email, tenantId };
  }

  private registerInternal(
    invite: typeof invites.$inferSelect,
    input: AcceptInviteInput & { email: string },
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
    const userId = newId('user');
    const now = new Date().toISOString();
    const email = input.email;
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
      this.quota.assert('users', invite.tenantId);
      if (tx.select({ id: users.id }).from(users).where(eq(users.email, email)).get()) {
        throw new ConflictException({
          statusCode: 409,
          message: 'Já existe uma conta com este e-mail',
          code: 'CONFLICT',
        });
      }

      tx.insert(users).values({
        id: userId,
        tenantId: invite.tenantId,
        teamId: team.id,
        roleId: role.id,
        email,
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

    return { ok: true, email, tenantId: invite.tenantId };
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
