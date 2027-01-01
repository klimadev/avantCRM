import { randomBytes } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  AiAgentDto,
  CreateAiAgentInput,
  UpdateAiAgentInput,
  UserDto,
} from '@avantcrm/contracts';
import { and, asc, eq } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { scopeCondition } from '../crm/data-scope.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { aiAgents, roles, users } from '../database/schema.js';
import { toUserDto } from '../auth/user-dto.js';

export type AiAgentRow = typeof aiAgents.$inferSelect;

/** Teto da base de conhecimento guardada em `ai_agents.kb_text` (~120k chars). */
export const KB_MAX_CHARS = 120_000;

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'IA';
  if (parts.length === 1) return (parts[0]![0] ?? 'I').toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function toAiAgentDto(row: AiAgentRow, ownerName?: string | null): AiAgentDto {
  const dto: AiAgentDto = {
    id: row.id,
    userId: row.userId,
    name: row.name,
    model: row.model,
    fallbackModel: row.fallbackModel ?? null,
    instructions: row.instructions,
    kbFileName: row.kbFileName,
    hasKnowledge: row.kbText.trim().length > 0,
    enabled: row.enabled,
    maxDealValueCents: row.maxDealValueCents ?? 0,
    ownerId: row.ownerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  if (ownerName != null) dto.ownerName = ownerName;
  return dto;
}

/**
 * Agentes de IA: cada agente é um usuário-sombra (`users.kind='ai'`, e-mail
 * sintético único, senha inutilizável e login bloqueado) + linha em
 * `ai_agents` com `owner_id=criador`. O actor RBAC de todas as tools é o
 * owner (nunca o usuário-sombra). DELETE apenas desabilita (`enabled=0`):
 * apagar o usuário quebraria FKs de `message_origins.actor_id` etc.
 */
@Injectable()
export class AiAgentsService {
  private readonly logger = new Logger(AiAgentsService.name);

  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  list(actor: UserDto): AiAgentDto[] {
    requirePermission(actor, 'ia.manage');
    const rows = this.db
      .select()
      .from(aiAgents)
      .where(and(eq(aiAgents.tenantId, actor.tenantId), scopeCondition(actor, aiAgents.ownerId)))
      .orderBy(asc(aiAgents.name))
      .all();
    const ownerNames = this.ownerNames(rows.map((row) => row.ownerId));
    return rows.map((row) => toAiAgentDto(row, ownerNames.get(row.ownerId) ?? null));
  }

  create(actor: UserDto, input: CreateAiAgentInput): AiAgentDto {
    requirePermission(actor, 'ia.manage');
    // Modelo: explícito no agente ou a configuração do servidor (AI_MODEL).
    // Sem nenhum dos dois não há modelo real para persistir — erro claro.
    const model = input.model?.trim() || process.env.AI_MODEL?.trim();
    if (!model) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Nenhum modelo de IA configurado no servidor (AI_MODEL).',
      });
    }
    const now = new Date().toISOString();
    const agentId = newId('aia');
    const userId = newId('user');
    // Identificador sintético de login bloqueado, no domínio real do tenant
    // (derivado do e-mail do dono) e único pelo id do usuário-sombra.
    const domain = actor.email.split('@')[1]?.trim() || 'localhost';
    const email = `ai-${userId}@${domain}`;
    this.db.transaction((tx) => {
      tx.insert(users).values({
        id: userId,
        tenantId: actor.tenantId,
        teamId: actor.teamId,
        roleId: actor.role.id,
        email,
        name: input.name,
        initials: initialsOf(input.name),
        color: '#7C3AED',
        isSuperAdmin: false,
        kind: 'ai',
        passwordHash: `!ai-shadow-no-login-${randomBytes(24).toString('hex')}`,
        managerId: actor.id,
        lastLoginAt: null,
        lastSeenAt: null,
      }).run();
      tx.insert(aiAgents).values({
        id: agentId,
        tenantId: actor.tenantId,
        userId,
        ownerId: actor.id,
        name: input.name,
        model,
        fallbackModel: input.fallbackModel?.trim() || null,
        instructions: input.instructions ?? '',
        kbText: '',
        kbFileName: null,
        enabled: true,
        maxDealValueCents: input.maxDealValueCents ?? 0,
        createdAt: now,
        updatedAt: now,
      }).run();
    });
    const row = this.agentRow(agentId);
    return toAiAgentDto(row, actor.name);
  }

  update(actor: UserDto, id: string, input: UpdateAiAgentInput): AiAgentDto {
    requirePermission(actor, 'ia.manage');
    const current = this.scopedAgent(actor, id);
    const now = new Date().toISOString();
    const patch: Partial<AiAgentRow> = { updatedAt: now };
    if (input.name !== undefined) patch.name = input.name;
    if (input.model !== undefined) patch.model = input.model;
    if (input.fallbackModel !== undefined) patch.fallbackModel = input.fallbackModel?.trim() || null;
    if (input.instructions !== undefined) patch.instructions = input.instructions;
    if (input.enabled !== undefined) patch.enabled = input.enabled;
    if (input.maxDealValueCents !== undefined) patch.maxDealValueCents = input.maxDealValueCents;
    this.db.update(aiAgents).set(patch).where(eq(aiAgents.id, id)).run();
    if (input.name !== undefined) {
      this.db.update(users)
        .set({ name: input.name, initials: initialsOf(input.name) })
        .where(eq(users.id, current.userId))
        .run();
    }
    return toAiAgentDto(this.agentRow(id), this.ownerName(current.ownerId));
  }

  /** Desabilita sem apagar: o usuário-sombra permanece para preservar FKs. */
  remove(actor: UserDto, id: string): AiAgentDto {
    requirePermission(actor, 'ia.manage');
    const current = this.scopedAgent(actor, id);
    this.db.update(aiAgents)
      .set({ enabled: false, updatedAt: new Date().toISOString() })
      .where(eq(aiAgents.id, id))
      .run();
    return toAiAgentDto(this.agentRow(id), this.ownerName(current.ownerId));
  }

  setKnowledgeText(
    actor: UserDto,
    id: string,
    text: string,
    fileName: string,
  ): { agent: AiAgentDto; truncated: boolean; originalChars: number } {
    requirePermission(actor, 'ia.manage');
    const current = this.scopedAgent(actor, id);
    const originalChars = text.length;
    const truncated = originalChars > KB_MAX_CHARS;
    if (truncated) {
      this.logger.warn(
        `KB do agente ${id} truncada: ${originalChars} chars → ${KB_MAX_CHARS} (arquivo "${fileName}")`,
      );
    }
    const kbText = truncated ? text.slice(0, KB_MAX_CHARS) : text;
    this.db.update(aiAgents)
      .set({ kbText, kbFileName: fileName, updatedAt: new Date().toISOString() })
      .where(eq(aiAgents.id, id))
      .run();
    return { agent: toAiAgentDto(this.agentRow(id), this.ownerName(current.ownerId)), truncated, originalChars };
  }

  clearKnowledge(actor: UserDto, id: string): AiAgentDto {
    requirePermission(actor, 'ia.manage');
    const current = this.scopedAgent(actor, id);
    this.db.update(aiAgents)
      .set({ kbText: '', kbFileName: null, updatedAt: new Date().toISOString() })
      .where(eq(aiAgents.id, id))
      .run();
    return toAiAgentDto(this.agentRow(id), this.ownerName(current.ownerId));
  }

  /** Agente habilitado do tenant (webhook/pin) ou `null` quando ausente/desabilitado. */
  getEnabledAgent(agentId: string, tenantId: string): AiAgentRow | null {
    const row = this.db.select().from(aiAgents)
      .where(and(eq(aiAgents.id, agentId), eq(aiAgents.tenantId, tenantId), eq(aiAgents.enabled, true)))
      .get();
    return row ?? null;
  }

  /**
   * Resolve agente + owner para as tools da IA. Falha quando o agente não
   * existe, está desabilitado ou pertence a outro owner — último caso é o
   * que impede a IA da Carla de agir com o actor do Rafael.
   */
  resolveAgentForOwner(agentId: string, ownerId: string): { agent: AiAgentRow; owner: UserDto } {
    const agent = this.db.select().from(aiAgents).where(eq(aiAgents.id, agentId)).get();
    if (!agent || !agent.enabled || agent.ownerId !== ownerId) {
      throw new BadRequestException({ statusCode: 400, message: 'Agente de IA inválido para este usuário' });
    }
    return { agent, owner: this.userDtoById(ownerId) };
  }

  userDtoById(userId: string): UserDto {
    const row = this.db.select({ user: users, role: roles })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .where(eq(users.id, userId))
      .get();
    if (!row) throw new BadRequestException({ statusCode: 400, message: 'Usuário inválido' });
    return toUserDto(row.user, row.role);
  }

  private scopedAgent(actor: UserDto, id: string): AiAgentRow {
    const row = this.db.select().from(aiAgents)
      .where(and(eq(aiAgents.tenantId, actor.tenantId), eq(aiAgents.id, id), scopeCondition(actor, aiAgents.ownerId)))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Agente de IA não encontrado' });
    return row;
  }

  private agentRow(id: string): AiAgentRow {
    const row = this.db.select().from(aiAgents).where(eq(aiAgents.id, id)).get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Agente de IA não encontrado' });
    return row;
  }

  private ownerName(ownerId: string): string | null {
    return this.db.select({ name: users.name }).from(users).where(eq(users.id, ownerId)).get()?.name ?? null;
  }

  private ownerNames(ids: string[]): Map<string, string> {
    const map = new Map<string, string>();
    if (ids.length === 0) return map;
    for (const row of this.db.select({ id: users.id, name: users.name }).from(users).all()) {
      if (ids.includes(row.id)) map.set(row.id, row.name);
    }
    return map;
  }
}
