import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateInviteInput,
  CreateRoleInput,
  CreateTeamInput,
  DataScope,
  EquipeOverviewDto,
  InviteDto,
  MemberDto,
  MemberStatus,
  RoleDto,
  TeamDto,
  TeamLoadDto,
  UpdateMemberInput,
  UpdateRoleInput,
  UserDto,
} from '@avantcrm/contracts';
import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { aiAgents, deals, invites, roles, tasks, teams, users } from '../database/schema.js';
import { toAiAgentDto } from '../ai/ai-agents.service.js';
import { newId, newToken } from '../common/ids.js';
import { requirePermission } from '../common/authorization.js';
import { scopeCondition } from '../crm/data-scope.js';

const weekdays = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const slots = ['08h - 12h', '12h - 16h', '16h - 20h'];

type UserRow = typeof users.$inferSelect;
type RoleRow = typeof roles.$inferSelect;
type TeamRow = typeof teams.$inferSelect;

@Injectable()
export class EquipeService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  overview(actor: UserDto): EquipeOverviewDto {
    this.requireView(actor);
    const memberRows = this.db.select({ user: users, role: roles, team: teams })
      .from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .innerJoin(teams, and(eq(users.teamId, teams.id), eq(users.tenantId, teams.tenantId)))
      .where(and(eq(users.tenantId, actor.tenantId), scopeCondition(actor, users.id)))
      .orderBy(asc(users.name))
      .all();
    const members = this.hydrateMembers(actor, memberRows);
    const visibleTeams = this.db.select().from(teams)
      .where(eq(teams.tenantId, actor.tenantId)).orderBy(asc(teams.name)).all();
    const teamRows: TeamDto[] = visibleTeams.map((team) => ({
      id: team.id,
      name: team.name,
      desc: team.desc,
      color: team.color,
      managerId: team.managerId,
      managerName: memberRows.find((row) => row.user.id === team.managerId)?.user.name ?? null,
      members: members.filter((member) => member.teamId === team.id),
    }));
    const agentRows = this.db
      .select()
      .from(aiAgents)
      .where(and(eq(aiAgents.tenantId, actor.tenantId), scopeCondition(actor, aiAgents.ownerId)))
      .orderBy(asc(aiAgents.name))
      .all();
    const ownerNameById = new Map(memberRows.map((row) => [row.user.id, row.user.name]));
    const agents = agentRows.map((row) => toAiAgentDto(row, ownerNameById.get(row.ownerId) ?? null));
    return { teams: teamRows, members, load: this.load(actor, memberRows), roles: this.listRoles(actor), agents };
  }

  createTeam(actor: UserDto, input: CreateTeamInput): TeamDto {
    requirePermission(actor, 'equipe.manage');
    if (input.managerId && !this.userInTenant(input.managerId, actor.tenantId)) {
      throw new BadRequestException({ statusCode: 400, message: 'Gestor inválido' });
    }
    const id = newId('team');
    this.db.insert(teams).values({ id, tenantId: actor.tenantId, name: input.name, desc: input.desc, color: input.color, managerId: input.managerId }).run();
    const managerName = input.managerId
      ? this.db.select({ name: users.name }).from(users)
        .where(and(eq(users.id, input.managerId), eq(users.tenantId, actor.tenantId))).get()?.name ?? null
      : null;
    return { id, name: input.name, desc: input.desc, color: input.color, managerId: input.managerId, managerName, members: [] };
  }

  updateMember(actor: UserDto, id: string, input: UpdateMemberInput): MemberDto {
    requirePermission(actor, 'equipe.manage');
    const current = this.db.select({ user: users, role: roles }).from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .where(and(eq(users.id, id), eq(users.tenantId, actor.tenantId), scopeCondition(actor, users.id))).get();
    if (!current) throw new NotFoundException({ statusCode: 404, message: 'Membro não encontrado' });
    if (current.role.level === 4) throw new ConflictException({ statusCode: 409, message: 'O dono do tenant não pode ser alterado', code: 'CONFLICT' });
    if (input.roleId !== undefined && input.roleId !== current.user.roleId) {
      requirePermission(actor, 'tenant.roles');
      const role = this.db.select().from(roles).where(and(eq(roles.id, input.roleId), eq(roles.tenantId, actor.tenantId))).get();
      if (!role) throw new BadRequestException({ statusCode: 400, message: 'Papel inválido' });
      this.assertRoleDelegation(actor, role);
    }
    if (input.teamId && !this.db.select().from(teams).where(and(
      eq(teams.id, input.teamId),
      eq(teams.tenantId, actor.tenantId),
      actor.role.dataScope === 'ALL' ? undefined : eq(teams.id, actor.teamId),
    )).get()) throw new BadRequestException({ statusCode: 400, message: 'Equipe inválida' });
    if (input.managerId && !this.db.select().from(users).where(and(
      eq(users.id, input.managerId),
      eq(users.tenantId, actor.tenantId),
      scopeCondition(actor, users.id),
    )).get()) throw new BadRequestException({ statusCode: 400, message: 'Gestor inválido' });
    this.db.update(users).set({
      ...(input.roleId !== undefined ? { roleId: input.roleId } : {}),
      ...(input.teamId !== undefined ? { teamId: input.teamId } : {}),
      ...(input.managerId !== undefined ? { managerId: input.managerId } : {}),
      ...(input.name !== undefined ? { name: input.name } : {}),
    }).where(and(eq(users.id, id), eq(users.tenantId, actor.tenantId), scopeCondition(actor, users.id))).run();
    return this.member(actor, id);
  }

  roles(actor: UserDto): RoleDto[] {
    requirePermission(actor, 'equipe.view');
    return this.listRoles(actor);
  }

  private listRoles(actor: UserDto): RoleDto[] {
    return this.db.select().from(roles).where(eq(roles.tenantId, actor.tenantId)).orderBy(asc(roles.level)).all().map(toRoleDto);
  }

  createRole(actor: UserDto, input: CreateRoleInput): RoleDto {
    requirePermission(actor, 'tenant.roles');
    const id = newId('role');
    this.db.insert(roles).values({ id, tenantId: actor.tenantId, name: input.name, level: levelForScope(input.dataScope), dataScope: input.dataScope, permissions: input.permissions }).run();
    return toRoleDto(this.db.select().from(roles).where(eq(roles.id, id)).get()!);
  }

  updateRole(actor: UserDto, id: string, input: UpdateRoleInput): RoleDto {
    requirePermission(actor, 'tenant.roles');
    const role = this.db.select().from(roles).where(and(eq(roles.id, id), eq(roles.tenantId, actor.tenantId))).get();
    if (!role) throw new NotFoundException({ statusCode: 404, message: 'Papel não encontrado' });
    if (role.level === 4) throw new ConflictException({ statusCode: 409, message: 'O papel de dono é imutável', code: 'CONFLICT' });
    const dataScope = input.dataScope ?? role.dataScope;
    this.db.update(roles).set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      dataScope,
      level: levelForScope(dataScope),
      ...(input.permissions !== undefined ? { permissions: input.permissions } : {}),
    }).where(and(eq(roles.id, id), eq(roles.tenantId, actor.tenantId))).run();
    return toRoleDto(this.db.select().from(roles).where(eq(roles.id, id)).get()!);
  }

  createInvite(actor: UserDto, input: CreateInviteInput): InviteDto {
    requirePermission(actor, 'equipe.manage');
    if (input.kind !== 'INTERNAL') throw new BadRequestException({ statusCode: 400, message: 'Convite interno inválido' });
    if (!input.roleId || !input.teamId) throw new BadRequestException({ statusCode: 400, message: 'Papel e equipe são obrigatórios' });
    const role = this.db.select().from(roles).where(eq(roles.id, input.roleId)).get();
    if (!role) throw new BadRequestException({ statusCode: 400, message: 'Papel inválido' });
    if (role.level === 4) {
      const authorized = !actor.impersonatedTenantId
        && actor.tenantId === actor.homeTenantId
        && role.tenantId === actor.tenantId
        && actor.role.level === 4
        && actor.role.dataScope === 'ALL'
        && actor.role.permissions.includes('tenant.roles');
      if (!authorized) throw new ForbiddenException({ statusCode: 403, message: 'Papel não pode ser delegado', code: 'FORBIDDEN_SCOPE' });
    } else {
      if (role.tenantId !== actor.tenantId) throw new BadRequestException({ statusCode: 400, message: 'Papel inválido' });
      this.assertRoleDelegation(actor, role);
    }
    if (!this.db.select().from(teams).where(and(
      eq(teams.id, input.teamId),
      eq(teams.tenantId, actor.tenantId),
      actor.role.dataScope === 'ALL' ? undefined : eq(teams.id, actor.teamId),
    )).get()) throw new BadRequestException({ statusCode: 400, message: 'Equipe inválida' });

    const email = input.email!.trim().toLowerCase();
    if (this.db.select({ id: users.id }).from(users).where(eq(users.email, email)).get()) {
      throw new ConflictException({ statusCode: 409, message: 'Já existe uma conta com este e-mail', code: 'CONFLICT' });
    }
    const createdAt = new Date();
    const duplicate = this.db.select({ id: invites.id }).from(invites).where(and(
      eq(invites.tenantId, actor.tenantId),
      eq(invites.kind, 'INTERNAL'),
      eq(invites.email, email),
      isNull(invites.acceptedAt),
      gt(invites.expiresAt, createdAt.toISOString()),
    )).get();
    if (duplicate) throw new ConflictException({ statusCode: 409, message: 'Já existe um convite ativo para este e-mail', code: 'CONFLICT' });

    const id = newId('inv');
    const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    this.db.insert(invites).values({
      id,
      tenantId: actor.tenantId,
      kind: 'INTERNAL',
      token: newToken(),
      email,
      roleId: input.roleId,
      teamId: input.teamId,
      expiresAt: expiresAt.toISOString(),
      createdById: actor.id,
      createdAt: createdAt.toISOString(),
    }).run();
    return this.invite(this.db.select().from(invites).where(eq(invites.id, id)).get()!);
  }

  listInvites(actor: UserDto): InviteDto[] {
    requirePermission(actor, 'equipe.manage');
    return this.db.select().from(invites).where(and(
      eq(invites.tenantId, actor.tenantId),
      eq(invites.kind, 'INTERNAL'),
      actor.role.dataScope === 'ALL' ? undefined : actor.role.dataScope === 'TEAM' ? eq(invites.teamId, actor.teamId) : eq(invites.createdById, actor.id),
    )).orderBy(asc(invites.createdAt)).all().map((row) => this.invite(row));
  }

  deleteInvite(actor: UserDto, id: string): void {
    requirePermission(actor, 'equipe.manage');
    const result = this.db.delete(invites).where(and(
      eq(invites.id, id),
      eq(invites.tenantId, actor.tenantId),
      eq(invites.kind, 'INTERNAL'),
      actor.role.dataScope === 'ALL' ? undefined : actor.role.dataScope === 'TEAM' ? eq(invites.teamId, actor.teamId) : eq(invites.createdById, actor.id),
    )).run();
    if (!result.changes) throw new NotFoundException({ statusCode: 404, message: 'Convite não encontrado' });
  }

  private requireView(actor: UserDto): void {
    if (!actor.role.permissions.includes('equipe.view') && !actor.role.permissions.includes('tenant.roles')) {
      requirePermission(actor, 'equipe.view');
    }
  }

  private member(actor: UserDto, id: string): MemberDto {
    const row = this.db.select({ user: users, role: roles, team: teams }).from(users)
      .innerJoin(roles, and(eq(users.roleId, roles.id), eq(users.tenantId, roles.tenantId)))
      .innerJoin(teams, and(eq(users.teamId, teams.id), eq(users.tenantId, teams.tenantId)))
      .where(and(eq(users.id, id), eq(users.tenantId, actor.tenantId), scopeCondition(actor, users.id))).get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Membro não encontrado' });
    return this.hydrateMembers(actor, [row])[0]!;
  }

  private hydrateMembers(actor: UserDto, rows: Array<{ user: UserRow; role: RoleRow; team: TeamRow }>): MemberDto[] {
    const ids = rows.map((row) => row.user.id);
    if (!ids.length) return [];
    const openDeals = this.db.select({ ownerId: deals.ownerId, valueCents: deals.valueCents }).from(deals).where(and(eq(deals.tenantId, actor.tenantId), eq(deals.status, 'OPEN'), inArray(deals.ownerId, ids))).all();
    const memberTasks = this.db.select().from(tasks).where(and(eq(tasks.tenantId, actor.tenantId), inArray(tasks.assigneeId, ids))).all();
    const now = Date.now();
    return rows.map(({ user, role, team }) => {
      const ownedDeals = openDeals.filter((deal) => deal.ownerId === user.id);
      const assigned = memberTasks.filter((task) => task.assigneeId === user.id);
      const running = assigned.some((task) => task.runningSince !== null);
      const last = user.lastSeenAt ? Date.parse(user.lastSeenAt) : 0;
      const status: MemberStatus = last && now - last < 10 * 60 * 1000 ? 'Online' : running ? 'Em tarefa' : last && now - last < 24 * 60 * 60 * 1000 ? 'Ativo' : 'Inativo';
      const manager = rows.find((row) => row.user.id === user.managerId)?.user.name ?? null;
      return { id: user.id, kind: user.kind, isSuperAdmin: user.isSuperAdmin, name: user.name, email: user.email, initials: user.initials, color: user.color, roleId: role.id, roleName: role.name, level: role.level, dataScope: role.dataScope, teamId: team.id, teamName: team.name, managerId: user.managerId, managerName: manager, status, lastLoginAt: user.lastLoginAt, openDeals: ownedDeals.length, openTasks: assigned.filter((task) => !task.done).length, pipelineCents: ownedDeals.reduce((sum, deal) => sum + deal.valueCents, 0), trackedSeconds: assigned.reduce((sum, task) => sum + task.elapsedSeconds + (task.runningSince ? Math.max(0, Math.floor((now - Date.parse(task.runningSince)) / 1000)) : 0), 0) };
    });
  }

  private load(actor: UserDto, rows: Array<{ user: UserRow }>): TeamLoadDto {
    const ids = rows.map((row) => row.user.id);
    const values = weekdays.map(() => slots.map(() => 0));
    if (!ids.length) return { weekdays, slots, values };
    const scheduled = this.db.select().from(tasks).where(and(eq(tasks.tenantId, actor.tenantId), inArray(tasks.assigneeId, ids), eq(tasks.done, false))).all();
    for (const task of scheduled) {
      const date = new Date(`${task.scheduledDate}T00:00:00Z`);
      const day = date.getUTCDay() === 0 ? 6 : date.getUTCDay() - 1;
      const slot = task.startHour < 12 * 60 ? 0 : task.startHour < 16 * 60 ? 1 : task.startHour < 20 * 60 ? 2 : -1;
      if (slot >= 0) values[day]![slot]! += 1;
    }
    return { weekdays, slots, values };
  }

  private invite(row: typeof invites.$inferSelect): InviteDto {
    const role = row.roleId ? this.db.select().from(roles).where(eq(roles.id, row.roleId)).get() : undefined;
    const team = row.teamId ? this.db.select().from(teams).where(eq(teams.id, row.teamId)).get() : undefined;
    const expired = Date.parse(row.expiresAt) < Date.now();
    const dto: InviteDto = { id: row.id, kind: row.kind, token: row.token, email: row.email ?? null, roleName: role?.name ?? null, teamName: team?.name ?? null, plan: row.plan, maxUsers: row.maxUsers, maxDeals: row.maxDeals, maxFunnels: row.maxFunnels, trialDays: row.trialDays, expiresAt: row.expiresAt, acceptedAt: row.acceptedAt, createdAt: row.createdAt, status: row.acceptedAt ? 'ACEITO' : expired ? 'EXPIRADO' : 'ATIVO' };
    return dto;
  }

  private assertRoleDelegation(actor: UserDto, role: RoleRow): void {
    const authorized = actor.role.permissions.includes('tenant.roles');
    if (role.level === 4 || (!authorized && (
      role.level >= actor.role.level
      || role.permissions.some((permission) => !actor.role.permissions.includes(permission))
    ))) {
      throw new ForbiddenException({ statusCode: 403, message: 'Papel não pode ser delegado', code: 'FORBIDDEN_SCOPE' });
    }
  }

  private userInTenant(id: string, tenantId: string): boolean { return !!this.db.select().from(users).where(and(eq(users.id, id), eq(users.tenantId, tenantId))).get(); }
}

function levelForScope(scope: DataScope): 1 | 2 | 3 { return scope === 'ALL' ? 3 : scope === 'TEAM' ? 2 : 1; }
function toRoleDto(role: RoleRow): RoleDto { return { id: role.id, name: role.name, level: role.level, dataScope: role.dataScope, permissions: role.permissions }; }
