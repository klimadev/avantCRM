import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  defaultTrialDays,
  isPlan,
  planDefaults,
  type CreateInviteInput,
  type InviteDto,
  type PlatformAuditPageDto,
  type PlatformFinanceDto,
  type PlatformImpersonationDto,
  type PlatformInvoiceDto,
  type PlatformTenantDto,
  type UpdatePlatformTenantInput,
  type UserDto,
} from '@avantcrm/contracts';
import { asc, and, count, desc, eq } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  deals,
  funnels,
  invites,
  platformInvoices,
  roles,
  teams,
  tenants,
  tenantUsage,
  users,
} from '../database/schema.js';
import { AuditService } from '../common/audit.service.js';
import { requireSuperAdmin } from '../common/authorization.js';
import { newId, newToken } from '../common/ids.js';
import { toUserDto } from '../auth/user-dto.js';
import { AuthService } from '../auth/auth.service.js';

@Injectable()
export class PlatformService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  listTenants(actor: UserDto): PlatformTenantDto[] {
    requireSuperAdmin(actor);
    const rows = this.db.select().from(tenants).orderBy(asc(tenants.name)).all();
    if (!rows.length) return [];

    const userCounts = this.countMap(
      this.db.select({ tenantId: users.tenantId, value: count() }).from(users).groupBy(users.tenantId).all(),
    );
    const dealCounts = this.countMap(
      this.db.select({ tenantId: deals.tenantId, value: count() }).from(deals).groupBy(deals.tenantId).all(),
    );
    const funnelCounts = this.countMap(
      this.db.select({ tenantId: funnels.tenantId, value: count() }).from(funnels).groupBy(funnels.tenantId).all(),
    );
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const usage = this.db.select().from(tenantUsage).where(eq(tenantUsage.day, day)).all();
    const usageByTenant = new Map(usage.map((row) => [row.tenantId, row.apiCalls]));

    return rows.map((tenant) => ({
      id: tenant.id,
      name: tenant.name,
      documentType: tenant.documentType,
      cnpj: tenant.cnpj,
      cpf: tenant.cpf,
      ownerName: tenant.ownerName,
      plan: tenant.plan,
      mrrCents: tenant.mrrCents,
      status: tenant.status,
      trialDays: tenant.trialEndsAt
        ? Math.max(0, Math.ceil((Date.parse(tenant.trialEndsAt) - now) / 86_400_000))
        : tenant.trialDays,
      usersUsed: userCounts.get(tenant.id) ?? 0,
      maxUsers: tenant.maxUsers,
      dealsUsed: dealCounts.get(tenant.id) ?? 0,
      maxDeals: tenant.maxDeals,
      funnelsUsed: funnelCounts.get(tenant.id) ?? 0,
      maxFunnels: tenant.maxFunnels,
      apiCallsToday: usageByTenant.get(tenant.id) ?? 0,
      maxApiCalls: tenant.maxApiCalls,
      modules: tenant.modules,
      createdAt: tenant.createdAt,
    }));
  }

  updateTenant(actor: UserDto, id: string, input: UpdatePlatformTenantInput): PlatformTenantDto {
    requireSuperAdmin(actor);
    const tenant = this.db.select().from(tenants).where(eq(tenants.id, id)).get();
    if (!tenant) throw new NotFoundException({ statusCode: 404, message: 'Tenant não encontrado' });

    if (input.plan !== undefined && !isPlan(input.plan)) {
      throw new BadRequestException({ statusCode: 400, message: 'Plano inválido. Informe um plano válido.' });
    }

    const changes = {
      ...(input.plan !== undefined ? { plan: input.plan } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.mrrCents !== undefined ? { mrrCents: input.mrrCents } : {}),
      ...(input.trialDays !== undefined ? {
        trialDays: input.trialDays,
        trialEndsAt: new Date(Date.now() + input.trialDays * 86_400_000).toISOString(),
      } : {}),
      ...(input.maxUsers !== undefined ? { maxUsers: input.maxUsers } : {}),
      ...(input.maxDeals !== undefined ? { maxDeals: input.maxDeals } : {}),
      ...(input.maxFunnels !== undefined ? { maxFunnels: input.maxFunnels } : {}),
      ...(input.maxApiCalls !== undefined ? { maxApiCalls: input.maxApiCalls } : {}),
    };
    if (Object.keys(changes).length) {
      this.db.update(tenants).set(changes).where(eq(tenants.id, id)).run();
    }
    // Faturamento com lastro real: ao colocar/renovar um tenant como EM DIA
    // com MRR > 0, emite a cobrança do mês corrente uma única vez.
    const status = input.status ?? tenant.status;
    const mrrCents = input.mrrCents ?? tenant.mrrCents;
    if (status === 'EM DIA' && mrrCents > 0) {
      const now = new Date();
      const issuedAt = now.toISOString();
      const month = issuedAt.slice(0, 7);
      const existing = this.db.select({ id: platformInvoices.id, issuedAt: platformInvoices.issuedAt })
        .from(platformInvoices)
        .where(eq(platformInvoices.tenantId, id))
        .all()
        .find((invoice) => invoice.issuedAt.slice(0, 7) === month);
      if (!existing) {
        this.db.insert(platformInvoices).values({
          id: newId('pinv'),
          tenantId: id,
          amountCents: mrrCents,
          status: 'PENDENTE',
          issuedAt,
          dueAt: new Date(now.getTime() + 7 * 86_400_000).toISOString(),
          paidAt: null,
        }).run();
      }
    }
    this.audit.record({
      tenantId: id,
      actorId: actor.id,
      actorName: actor.name,
      action: 'PLATFORM_TENANT_UPDATED',
      detail: `Tenant ${tenant.name} atualizado.`,
    });
    return this.listTenants(actor).find((item) => item.id === id)!;
  }

  finance(actor: UserDto): PlatformFinanceDto {
    requireSuperAdmin(actor);
    const tenantRows = this.db.select().from(tenants).all();
    const invoiceRows = this.db.select().from(platformInvoices).all();
    const paid = invoiceRows.filter((invoice) => invoice.status === 'PAGA');
    const overdue = invoiceRows.filter((invoice) => invoice.status === 'ATRASADA');
    const payingTenants = tenantRows.filter((tenant) => tenant.status === 'EM DIA');
    const mrrCents = payingTenants.reduce((sum, tenant) => sum + tenant.mrrCents, 0);
    const today = new Date().toISOString().slice(0, 10);
    const receivedTodayCents = paid
      .filter((invoice) => invoice.paidAt?.slice(0, 10) === today)
      .reduce((sum, invoice) => sum + invoice.amountCents, 0);
    const paidTotal = paid.reduce((sum, invoice) => sum + invoice.amountCents, 0);

    const monthKeys = this.lastMonthKeys(6);
    const mrrHistory = monthKeys.map((month) => {
      const monthly = paid.filter((invoice) => invoice.paidAt?.slice(0, 7) === month);
      return {
        month,
        valueCents: monthly.reduce((sum, invoice) => sum + invoice.amountCents, 0),
        tenants: new Set(monthly.map((invoice) => invoice.tenantId)).size,
      };
    });

    const planValues = new Map<string, number>();
    for (const tenant of payingTenants) {
      planValues.set(tenant.plan, (planValues.get(tenant.plan) ?? 0) + tenant.mrrCents);
    }
    const composition = [...planValues.entries()]
      .map(([label, value]) => ({
        label,
        value,
        percentage: mrrCents ? (value / mrrCents) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    return {
      mrrCents,
      arrCents: mrrCents * 12,
      receivedTodayCents,
      paidInvoices: paid.length,
      activeTenants: tenantRows.filter((tenant) => tenant.status === 'EM DIA').length,
      trialTenants: tenantRows.filter((tenant) => tenant.status === 'TRIAL').length,
      overdueInvoices: overdue.length,
      overdueCents: overdue.reduce((sum, invoice) => sum + invoice.amountCents, 0),
      totalTenants: tenantRows.length,
      avgTicketCents: paid.length ? Math.round(paidTotal / paid.length) : 0,
      mrrHistory,
      composition,
    };
  }

  listInvoices(actor: UserDto): PlatformInvoiceDto[] {
    requireSuperAdmin(actor);
    return this.db.select({ invoice: platformInvoices, tenant: tenants })
      .from(platformInvoices)
      .innerJoin(tenants, eq(platformInvoices.tenantId, tenants.id))
      .orderBy(desc(platformInvoices.issuedAt))
      .all()
      .map(({ invoice, tenant }) => ({
        id: invoice.id,
        tenantId: invoice.tenantId,
        tenantName: tenant.name,
        amountCents: invoice.amountCents,
        status: invoice.status,
        issuedAt: invoice.issuedAt,
        dueAt: invoice.dueAt,
        paidAt: invoice.paidAt,
      }));
  }

  listAudit(actor: UserDto, page = 1, pageSize = 25): PlatformAuditPageDto {
    requireSuperAdmin(actor);
    const safePage = Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
    const safePageSize = Number.isFinite(pageSize) ? Math.min(100, Math.max(1, Math.floor(pageSize))) : 25;
    return this.audit.listPage(safePage, safePageSize);
  }

  createCompanyInvite(actor: UserDto, input: CreateInviteInput): InviteDto {
    requireSuperAdmin(actor);
    if (input.kind !== 'COMPANY') {
      throw new BadRequestException({ statusCode: 400, message: 'Convite de plataforma deve ser do tipo COMPANY' });
    }
    if (!input.companyName || !input.document) {
      throw new BadRequestException({ statusCode: 400, message: 'Nome da empresa e documento são obrigatórios' });
    }
    if (input.plan !== undefined && !isPlan(input.plan)) {
      throw new BadRequestException({ statusCode: 400, message: 'Plano inválido. Informe um plano válido.' });
    }

    const plan = input.plan ?? 'Starter';
    const limits = planDefaults[plan];
    const trialDays = input.trialDays ?? defaultTrialDays;
    const createdAt = new Date();
    const id = newId('inv');
    const email = input.email?.toLowerCase() ?? null;

    let documentType: 'CNPJ' | 'CPF';
    let cnpj: string | null = null;
    let cpf: string | null = null;

    if (input.document) {
      documentType = input.document.type;
      if (documentType === 'CNPJ') cnpj = input.document.value;
      else cpf = input.document.value;
    } else {
      throw new BadRequestException({ statusCode: 400, message: 'Documento é obrigatório' });
    }

    this.db.insert(invites).values({
      id,
      tenantId: actor.homeTenantId,
      kind: 'COMPANY',
      token: newToken(),
      email,
      roleId: null,
      teamId: null,
      plan,
      maxUsers: input.maxUsers ?? limits.maxUsers,
      maxDeals: input.maxDeals ?? limits.maxDeals,
      maxFunnels: input.maxFunnels ?? limits.maxFunnels,
      trialDays,
      companyName: input.companyName,
      documentType,
      cnpj,
      cpf,
      expiresAt: new Date(createdAt.getTime() + 7 * 86_400_000).toISOString(),
      acceptedAt: null,
      createdById: actor.id,
      createdAt: createdAt.toISOString(),
    }).run();
    return this.invite(this.db.select().from(invites).where(eq(invites.id, id)).get()!);
  }

  listInvites(actor: UserDto): InviteDto[] {
    requireSuperAdmin(actor);
    return this.db.select().from(invites).where(eq(invites.kind, 'COMPANY'))
      .orderBy(desc(invites.createdAt)).all().map((row) => this.invite(row));
  }

  impersonate(actor: UserDto, token: string | undefined, tenantId: string): PlatformImpersonationDto {
    requireSuperAdmin(actor);
    if (!this.db.select({ id: tenants.id }).from(tenants).where(eq(tenants.id, tenantId)).get()) {
      throw new NotFoundException({ statusCode: 404, message: 'Tenant não encontrado' });
    }
    this.auth.impersonate(token, tenantId);
    this.audit.record({
      tenantId,
      actorId: actor.id,
      actorName: actor.name,
      action: 'PLATFORM_IMPERSONATION_STARTED',
      detail: `Impersonação iniciada no tenant ${tenantId}.`,
    });
    return { ok: true, tenantId };
  }

  stopImpersonation(actor: UserDto, token: string | undefined): PlatformImpersonationDto {
    requireSuperAdmin(actor);
    this.auth.stopImpersonating(token);
    this.audit.record({
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorName: actor.name,
      action: 'PLATFORM_IMPERSONATION_STOPPED',
      detail: 'Impersonação encerrada.',
    });
    return { ok: true, tenantId: null };
  }
  toggleSuperAdmin(actor: UserDto, userId: string, enabled: boolean): UserDto {
    requireSuperAdmin(actor);

    const target = this.db.select().from(users).where(eq(users.id, userId)).get();
    if (!target) throw new NotFoundException({ statusCode: 404, message: 'Usuário não encontrado' });

    if (enabled !== target.isSuperAdmin) {
      if (!enabled) {
        const remaining = this.db.select({ value: count() })
          .from(users)
          .where(eq(users.isSuperAdmin, true))
          .get()?.value ?? 0;
        if (remaining <= 1) {
          throw new ConflictException({
            statusCode: 409,
            message: 'Não é possível remover o último superadmin da plataforma',
            code: 'LAST_SUPERADMIN',
          });
        }
      }
      this.db.update(users).set({ isSuperAdmin: enabled }).where(eq(users.id, userId)).run();
      this.audit.record({
        tenantId: target.tenantId,
        actorId: actor.id,
        actorName: actor.name,
        action: 'PLATFORM_SUPERADMIN_TOGGLED',
        detail: `Superadmin ${enabled ? 'concedido a' : 'revogado de'} ${target.name} (${target.email}) por ${actor.name}.`,
      });
    }

    const row = this.db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new Error('Falha ao ler o usuário atualizado.');
    return toUserDto(row.user, row.role);
  }


  private invite(row: typeof invites.$inferSelect): InviteDto {
    const role = row.roleId
      ? this.db.select({ name: roles.name }).from(roles).where(eq(roles.id, row.roleId)).get()
      : undefined;
    const team = row.teamId
      ? this.db.select({ name: teams.name }).from(teams).where(eq(teams.id, row.teamId)).get()
      : undefined;
    const expired = Date.parse(row.expiresAt) <= Date.now();
    const dto: InviteDto = {
      id: row.id,
      kind: row.kind,
      token: row.token,
      email: row.email ?? null,
      roleName: role?.name ?? null,
      teamName: team?.name ?? null,
      plan: row.plan,
      maxUsers: row.maxUsers,
      maxDeals: row.maxDeals,
      maxFunnels: row.maxFunnels,
      trialDays: row.trialDays,
      expiresAt: row.expiresAt,
      acceptedAt: row.acceptedAt,
      createdAt: row.createdAt,
      status: row.acceptedAt ? 'ACEITO' : expired ? 'EXPIRADO' : 'ATIVO',
    };
    return dto;
  }

  private countMap(rows: Array<{ tenantId: string; value: number }>): Map<string, number> {
    return new Map(rows.map((row) => [row.tenantId, row.value]));
  }

  private lastMonthKeys(count: number): string[] {
    const now = new Date();
    return Array.from({ length: count }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - count + 1 + index, 1));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    });
  }
}
