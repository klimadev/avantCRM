import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AgendaItemDto,
  AiChatMode,
  AiChatStateDto,
  CreateContactFromChatInput,
  CreateFollowUpInput,
  FollowUpDto,
  TaskDto,
  UserDto,
} from '@avantcrm/contracts';
import { and, asc, desc, eq, gte, inArray, lt } from 'drizzle-orm';
import { requirePermission } from '../common/authorization.js';
import { newId } from '../common/ids.js';
import { ContactsService } from '../crm/contacts.service.js';
import { scopeCondition } from '../crm/data-scope.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import {
  aiAgents,
  aiChatState,
  channelConnections,
  contacts,
  deals,
  followUps,
  tasks,
} from '../database/schema.js';
import { TasksService } from '../tasks/tasks.service.js';
import { AiAgentsService } from './ai-agents.service.js';
import { AiRunnerService } from './ai-runner.service.js';
import { AiToolsService } from './ai-tools.service.js';

type ChatStateBase = typeof aiChatState.$inferSelect;
interface ChatStateRow extends ChatStateBase {
  agentName: string | null;
}
type FollowUpRow = typeof followUps.$inferSelect;

export function toAiChatStateDto(row: ChatStateRow, processing = false): AiChatStateDto {
  return {
    id: row.id,
    connectionId: row.connectionId,
    chatId: row.chatId,
    contactId: row.contactId,
    agentId: row.agentId,
    agentName: row.agentName ?? null,
    mode: row.mode,
    handoffReason: row.handoffReason,
    processing,
    lastIncomingAt: row.lastIncomingAt,
    updatedAt: row.updatedAt,
  };
}

export function toFollowUpDto(row: FollowUpRow): FollowUpDto {
  return {
    id: row.id,
    contactId: row.contactId,
    connectionId: row.connectionId,
    chatId: row.chatId,
    message: row.message,
    runAt: row.runAt,
    status: row.status,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class AiChatsService {
  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly agents: AiAgentsService,
    private readonly runner: AiRunnerService,
    private readonly tools: AiToolsService,
    private readonly contactsService: ContactsService,
    private readonly tasksService: TasksService,
  ) {}

  getState(actor: UserDto, connectionId: string, chatId: string): AiChatStateDto {
    requirePermission(actor, 'ia.use');
    this.connectionOrThrow(actor, connectionId);
    const row = this.stateRow(connectionId, chatId);
    const processing = this.runner.isProcessing(connectionId, chatId);
    if (!row) {
      return {
        id: '',
        connectionId,
        chatId,
        contactId: null,
        agentId: null,
        agentName: null,
        mode: 'off',
        handoffReason: null,
        processing,
        lastIncomingAt: null,
        updatedAt: new Date().toISOString(),
      };
    }
    return toAiChatStateDto(row, processing);
  }

  setMode(actor: UserDto, connectionId: string, chatId: string, mode: AiChatMode, agentId?: string | null): AiChatStateDto {
    requirePermission(actor, 'ia.manage');
    this.connectionOrThrow(actor, connectionId);
    if (mode === 'ai') {
      if (!agentId) throw new BadRequestException({ statusCode: 400, message: 'Informe o agente para ligar a IA nesta conversa.' });
      this.agents.resolveAgentForOwner(agentId, actor.id);
    }
    const now = new Date().toISOString();
    const existing = this.stateRow(connectionId, chatId);
    const contactId = existing?.contactId ?? this.resolveContactId(actor.tenantId, chatId);
    if (!existing) {
      const id = newId('acs');
      this.db.insert(aiChatState).values({
        id,
        tenantId: actor.tenantId,
        connectionId,
        chatId,
        contactId,
        agentId: mode === 'ai' ? (agentId ?? null) : null,
        mode,
        handoffReason: mode === 'handoff' ? 'Atendimento manual assumido' : null,
        lastSeenProviderMsgId: null,
        lastIncomingAt: null,
        createdAt: now,
        updatedAt: now,
      }).run();
      return toAiChatStateDto(this.stateRow(connectionId, chatId)!, this.runner.isProcessing(connectionId, chatId));
    }
    const patch: Partial<ChatStateRow> = { mode, updatedAt: now };
    if (mode === 'ai' && agentId) patch.agentId = agentId;
    if (mode === 'handoff') patch.handoffReason = 'Atendimento manual assumido';
    if (mode === 'ai' || mode === 'off') patch.handoffReason = null;
    if (contactId && !existing.contactId) patch.contactId = contactId;
    this.db.update(aiChatState).set(patch).where(eq(aiChatState.id, existing.id)).run();
    if (mode !== 'ai') this.runner.cancel(connectionId, chatId);
    return toAiChatStateDto(this.stateRow(connectionId, chatId)!, this.runner.isProcessing(connectionId, chatId));
  }

  createContactFromChat(
    actor: UserDto,
    connectionId: string,
    chatId: string,
    input: CreateContactFromChatInput,
  ): Promise<AiChatStateDto> {
    requirePermission(actor, 'ia.use');
    this.connectionOrThrow(actor, connectionId);
    const phoneDigits = chatId.split('@')[0]?.replace(/\D/g, '') ?? '';
    const phone = input.phone.trim() || phoneDigits;
    return this.createAndLinkContact(actor, connectionId, chatId, {
      name: input.name,
      phone,
      type: input.type,
    });
  }

  private async createAndLinkContact(
    actor: UserDto,
    connectionId: string,
    chatId: string,
    input: { name: string; phone: string; type: 'Lead' | 'Cliente' },
  ): Promise<AiChatStateDto> {
    const existing = this.tools.findContactByPhone(actor.tenantId, input.phone, actor);
    let contactId: string;
    if (existing) {
      contactId = existing.id;
    } else {
      const contact = await this.contactsService.create(actor, {
        name: input.name,
        roleTitle: 'Cliente WhatsApp',
        email: '',
        phone: input.phone,
        type: input.type,
        origin: 'Orgânico',
      });
      contactId = contact.id;
      this.contactsService.recordTouch(actor, contactId, 'WhatsApp', 'Contato criado a partir da conversa');
    }
    const now = new Date().toISOString();
    const state = this.stateRow(connectionId, chatId);
    if (!state) {
      this.db.insert(aiChatState).values({
        id: newId('acs'),
        tenantId: actor.tenantId,
        connectionId,
        chatId,
        contactId,
        agentId: null,
        mode: 'off',
        handoffReason: null,
        lastSeenProviderMsgId: null,
        lastIncomingAt: null,
        createdAt: now,
        updatedAt: now,
      }).run();
    } else {
      this.db.update(aiChatState).set({ contactId, updatedAt: now }).where(eq(aiChatState.id, state.id)).run();
    }
    return toAiChatStateDto(this.stateRow(connectionId, chatId)!, this.runner.isProcessing(connectionId, chatId));
  }

  createFollowUp(actor: UserDto, input: CreateFollowUpInput): FollowUpDto {
    requirePermission(actor, 'ia.use');
    this.connectionOrThrow(actor, input.connectionId);
    const runAt = new Date(input.runAt);
    if (Number.isNaN(runAt.getTime()) || runAt.getTime() <= Date.now()) {
      throw new BadRequestException({ statusCode: 400, message: 'Agende para uma data futura.' });
    }
    const chatId = input.chatId;
    const contactId = input.contactId ?? this.resolveContactId(actor.tenantId, chatId);
    const now = new Date().toISOString();
    const id = newId('fup');
    this.db.insert(followUps).values({
      id,
      tenantId: actor.tenantId,
      contactId,
      connectionId: input.connectionId,
      chatId,
      message: input.message,
      runAt: runAt.toISOString(),
      status: 'pending',
      idempotencyKey: `followup:${id}`,
      attempts: 0,
      createdBy: actor.id,
      sentAt: null,
      cancelledReason: null,
      createdAt: now,
    }).run();
    const row = this.db.select().from(followUps).where(eq(followUps.id, id)).get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Follow-up não encontrado' });
    return toFollowUpDto(row);
  }

  listFollowUps(actor: UserDto): FollowUpDto[] {
    requirePermission(actor, 'ia.use');
    const rows = this.db.select().from(followUps)
      .where(eq(followUps.tenantId, actor.tenantId))
      .orderBy(desc(followUps.runAt))
      .limit(200)
      .all();
    return rows.map(toFollowUpDto).filter((dto) => this.actorsOfFollowUpVisible(actor, dto));
  }

  cancelFollowUp(actor: UserDto, id: string): FollowUpDto {
    requirePermission(actor, 'ia.use');
    const row = this.scopedFollowUp(actor, id);
    if (row.status === 'pending') {
      this.db.update(followUps)
        .set({ status: 'cancelled', cancelledReason: 'cancelado pelo usuário' })
        .where(eq(followUps.id, id))
        .run();
    }
    const updated = this.db.select().from(followUps).where(eq(followUps.id, id)).get();
    if (!updated) throw new NotFoundException({ statusCode: 404, message: 'Follow-up não encontrado' });
    return toFollowUpDto(updated);
  }

  agenda(actor: UserDto, date: string, month: string | undefined): AgendaItemDto[] {
    // tasks.list já escopa por tenant/owner do actor.
    requirePermission(actor, 'ia.use');
    const items: AgendaItemDto[] = [];
    const taskDtos: TaskDto[] = this.tasksService.list(actor, date, month);
    const taskContactById = this.taskContactsByIds(actor.tenantId, taskDtos.map((task) => task.id));
    for (const task of taskDtos) {
      items.push({
        kind: 'task',
        id: task.id,
        title: task.title,
        scheduledDate: task.scheduledDate,
        done: task.done,
        contactId: taskContactById.get(task.id) ?? null,
        chatId: null,
        status: task.done ? 'done' : 'open',
      });
    }
    const followUpRows = this.followUpsInWindow(actor, date, month);
    for (const row of followUpRows) {
      items.push({
        kind: 'follow_up',
        id: row.id,
        message: row.message,
        runAt: row.runAt,
        contactId: row.contactId,
        chatId: row.chatId,
        status: row.status,
      });
    }
    return items;
  }

  private followUpsInWindow(actor: UserDto, date: string, month: string | undefined): FollowUpRow[] {
    // I3: mesmo escopo de listFollowUps — só follow-ups de conexões visíveis ao actor.
    const scoped = (gteCond: ReturnType<typeof gte>, ltCond: ReturnType<typeof lt>) => this.db.select({ followUp: followUps }).from(followUps)
      .innerJoin(channelConnections, and(eq(followUps.connectionId, channelConnections.id), eq(channelConnections.tenantId, actor.tenantId), scopeCondition(actor, channelConnections.ownerId)))
      .where(and(eq(followUps.tenantId, actor.tenantId), gteCond, ltCond))
      .orderBy(asc(followUps.runAt))
      .all()
      .map((row) => row.followUp);
    if (month) {
      const [year, mon] = month.split('-').map(Number);
      const startMs = Date.UTC(year ?? 1970, (mon ?? 1) - 1, 1);
      const endMs = Date.UTC(year ?? 1970, mon ?? 1, 1);
      const start = new Date(startMs).toISOString();
      const end = new Date(endMs).toISOString();
      return scoped(gte(followUps.runAt, start), lt(followUps.runAt, end));
    }
    return scoped(gte(followUps.runAt, `${date}T00:00:00.000Z`), lt(followUps.runAt, `${date}T23:59:59.999Z`));
  }

  private taskContactsByIds(tenantId: string, taskIds: string[]): Map<string, string | null> {
    const map = new Map<string, string | null>();
    if (taskIds.length === 0) return map;
    const rows = this.db.select({ taskId: tasks.id, contactId: deals.contactId })
      .from(tasks)
      .innerJoin(deals, and(eq(deals.id, tasks.dealId), eq(deals.tenantId, tasks.tenantId)))
      .where(and(eq(tasks.tenantId, tenantId), inArray(tasks.id, taskIds)))
      .all();
    for (const row of rows) map.set(row.taskId, row.contactId);
    return map;
  }

  private actorsOfFollowUpVisible(actor: UserDto, dto: FollowUpDto): boolean {
    const connVisible = this.db.select({ id: channelConnections.id }).from(channelConnections)
      .where(and(eq(channelConnections.id, dto.connectionId), eq(channelConnections.tenantId, actor.tenantId), scopeCondition(actor, channelConnections.ownerId)))
      .get();
    return Boolean(connVisible);
  }

  private scopedFollowUp(actor: UserDto, id: string): FollowUpRow {
    const row = this.db.select().from(followUps)
      .where(and(eq(followUps.tenantId, actor.tenantId), eq(followUps.id, id)))
      .get();
    if (!row || !this.actorsOfFollowUpVisible(actor, toFollowUpDto(row))) {
      throw new NotFoundException({ statusCode: 404, message: 'Follow-up não encontrado' });
    }
    return row;
  }

  private connectionOrThrow(actor: UserDto, connectionId: string) {
    const row = this.db.select().from(channelConnections)
      .where(and(
        eq(channelConnections.id, connectionId),
        eq(channelConnections.tenantId, actor.tenantId),
        scopeCondition(actor, channelConnections.ownerId),
      ))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Conexão não encontrada' });
    return row;
  }

  private stateRow(connectionId: string, chatId: string): ChatStateRow | undefined {
    const row = this.db.select({ state: aiChatState, agentName: aiAgents.name })
      .from(aiChatState)
      .leftJoin(aiAgents, eq(aiChatState.agentId, aiAgents.id))
      .where(and(eq(aiChatState.connectionId, connectionId), eq(aiChatState.chatId, chatId)))
      .get();
    if (!row) return undefined;
    return { ...row.state, agentName: row.agentName ?? null };
  }

  /** Vários chats de uma conexão: uma query + join de agente (sem N+1).
     Só chats já existentes em ai_chat_state; não cria estado. */
  getStates(actor: UserDto, connectionId: string, chatIds: string[]): AiChatStateDto[] {
    requirePermission(actor, 'ia.use');
    this.connectionOrThrow(actor, connectionId);
    const rows = this.db.select({ state: aiChatState, agentName: aiAgents.name })
      .from(aiChatState)
      .leftJoin(aiAgents, eq(aiChatState.agentId, aiAgents.id))
      .where(
        and(
          eq(aiChatState.connectionId, connectionId),
          eq(aiChatState.tenantId, actor.tenantId),
          inArray(aiChatState.chatId, chatIds),
        ),
      )
      .all();
    const byChat = new Map<string, ChatStateRow>();
    for (const row of rows) {
      byChat.set(row.state.chatId, { ...row.state, agentName: row.agentName ?? null });
    }
    return chatIds.flatMap((chatId) => {
      const row = byChat.get(chatId);
      return row ? [toAiChatStateDto(row, this.runner.isProcessing(connectionId, chatId))] : [];
    });
  }

  private resolveContactId(tenantId: string, chatId: string): string | null {
    const phone = chatId.split('@')[0] ?? '';
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8) return null;
    const tail = digits.slice(-9);
    const rows = this.db.select({ id: contacts.id, phone: contacts.phone }).from(contacts)
      .where(eq(contacts.tenantId, tenantId))
      .all();
    const match = rows.find((row) => row.phone.replace(/\D/g, '').endsWith(tail));
    return match?.id ?? null;
  }
}
