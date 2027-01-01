import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { NotificationService } from '../common/notification.service.js';
import { newId } from '../common/ids.js';
import { ContactsService } from '../crm/contacts.service.js';
import { scopeCondition } from '../crm/data-scope.js';
import { DealsService } from '../crm/deals.service.js';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { aiChatState, channelConnections, contacts, deals, followUps, funnels } from '../database/schema.js';
import { InboxService } from '../inbox/inbox.service.js';
import type { AiAgentRow } from './ai-agents.service.js';
import { AI_TEST_CONNECTION_INSTANCE, testChatIdForAgent } from './ai-test-connection.js';

/** Falas/ações capturadas no chat de teste (bolhas + cards da timeline). */
export interface AiSimulationRecorder {
  replies: string[];
  actions: Array<{ tool: ToolName; summary: string }>;
  handoffReason: string | null;
}

export interface ToolContext {
  agent: AiAgentRow;
  /** Actor RBAC = dono do agente (nunca o usuário-sombra). */
  actor: UserDto;
  connectionId: string;
  chatId: string;
  contactId: string | null;
  stateId: string;
  runId: string;
  /** Última mensagem do cliente vista no histórico (evidência p/ mark_approved). */
  triggerText?: string | undefined;
  isCancelled: () => boolean;
  /** Chat de teste: tools de CRM executam de verdade sobre o contato de teste (conexão sintética `ai-test`); só `send_text_message` não sai ao WhatsApp. Sem telemetria em ai_llm_calls. */
  simulated?: boolean;
  simulation?: AiSimulationRecorder;
}

export const toolDefinitions = [
  {
    type: 'function',
    function: {
      name: 'send_text_message',
      description:
        'Envia uma mensagem de texto para o cliente nesta conversa do WhatsApp. ' +
        'Opcionalmente responda citando uma mensagem anterior do histórico usando replyToText ' +
        '(trecho inicial ou contido no texto da mensagem citada).',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          text: { type: 'string', description: 'Texto da mensagem ao cliente.' },
          replyToText: { type: 'string', description: 'Trecho do texto da mensagem citada (opcional).' },
        },
        required: ['text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_contact',
      description: 'Cadastra um novo contato a partir desta conversa (use quando o cliente ainda não é contato).',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          name: { type: 'string', description: 'Nome do cliente (obrigatório).' },
          type: { type: 'string', enum: ['Lead', 'Cliente'], description: 'Tipo do contato (padrão Lead).' },
        },
        required: ['name'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_deal',
      description: 'Cria uma oportunidade (deal) para o contato vinculado, na primeira etapa do funil padrão.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          title: { type: 'string', description: 'Título da oportunidade (opcional).' },
          valueCents: { type: 'integer', description: 'Valor em centavos (opcional).', minimum: 0 },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'add_note',
      description: 'Registra uma nota no contato vinculado ou num deal (escolha scope e, para deal, o dealId).',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          scope: { type: 'string', enum: ['contact', 'deal'], description: 'Onde anotar.' },
          text: { type: 'string', description: 'Texto da nota.' },
          dealId: { type: 'string', description: 'ID do deal (obrigatório quando scope=deal).' },
        },
        required: ['scope', 'text'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mark_approved',
      description: 'Marca o contato vinculado como Cliente aprovado (use quando o cliente fechar/comprar).',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'schedule_follow_up',
      description:
        'Agenda uma mensagem de retorno para este cliente numa data/hora futura (ISO 8601). ' +
        'Se o cliente responder antes, o retorno é cancelado automaticamente.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          message: { type: 'string', description: 'Mensagem a enviar no retorno.' },
          runAtISO: { type: 'string', description: 'Data/hora futura em ISO 8601.' },
        },
        required: ['message', 'runAtISO'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'request_handoff',
      description:
        'Passa a conversa para um humano (use quando estiver fora do seu escopo ou da base de conhecimento). ' +
        'Encerra a IA nesta conversa até um humano reassumir.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          reason: { type: 'string', description: 'Motivo resumido do handoff.' },
        },
        required: ['reason'],
      },
    },
  },
] as const;

export type ToolName =
  | 'send_text_message'
  | 'create_contact'
  | 'create_deal'
  | 'add_note'
  | 'mark_approved'
  | 'schedule_follow_up'
  | 'request_handoff';

const sendTextArgs = z.object({
  text: z.string().trim().min(1).max(4096),
  replyToText: z.string().trim().max(500).optional(),
});
const createContactArgs = z.object({
  name: z.string().trim().min(2).max(160),
  type: z.enum(['Lead', 'Cliente']).optional(),
});
const createDealArgs = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  // Teto absoluto; o teto por agente (ctx.agent.maxDealValueCents) é aplicado em createDeal.
  valueCents: z.number().int().nonnegative().max(1_000_000_000_000).optional(),
});
const addNoteArgs = z.object({
  scope: z.enum(['contact', 'deal']),
  text: z.string().trim().min(1).max(4000),
  dealId: z.string().trim().min(1).optional(),
}).refine((data) => data.scope !== 'deal' || Boolean(data.dealId), { message: 'dealId é obrigatório para nota em deal' });
const scheduleArgs = z.object({
  message: z.string().trim().min(1).max(4096),
  runAtISO: z.string().datetime({ offset: true }),
});
const handoffArgs = z.object({ reason: z.string().trim().min(1).max(500) });

function digitsOf(value: string): string {
  return value.replace(/\D/g, '');
}

function phoneFromChatId(chatId: string): string {
  const local = chatId.split('@')[0] ?? '';
  return digitsOf(local);
}

function truncateText(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** Nome gravado do contato de teste: sufixo visível para ninguém confundi-lo com lead real. */
function testContactDisplayName(name: string): string {
  const trimmed = name.trim();
  return /teste/i.test(trimmed) ? trimmed : `${trimmed} (teste)`.slice(0, 160);
}

function isApprovalEvidence(raw: string): boolean {
  const evidence = raw.trim().toLowerCase();
  return /^(sim|pode|confirmo|confirmado|fechado|fechamos|aceito|quero fechar|vou fechar|pode fechar)/.test(evidence)
    || /\b(fecha|fechamos|fechado|comprar|compra|quero comprar|vou comprar|aceito os termos|pode prosseguir|pode seguir)\b/.test(evidence);
}

function parseArgs<T>(schema: z.ZodType<T>, raw: string | undefined): T {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? '{}');
  } catch {
    throw new BadRequestException({ statusCode: 400, message: 'Argumentos da ferramenta ilegíveis' });
  }
  const result = schema.safeParse(parsed);
  if (!result.success) throw new BadRequestException({ statusCode: 400, message: 'Argumentos da ferramenta inválidos' });
  return result.data;
}

/**
 * Tools = adapters finos sobre os services existentes, sempre com
 * `actor=owner do agente` (RBAC/scope dos services decidem). Nenhum endpoint
 * HTTP interno sem auth é chamado.
 */
@Injectable()
export class AiToolsService {
  private readonly logger = new Logger(AiToolsService.name);

  constructor(
    @Inject(DATABASE) private readonly db: AppDatabase,
    private readonly inbox: InboxService,
    private readonly contactsService: ContactsService,
    private readonly dealsService: DealsService,
    private readonly notifications: NotificationService,
  ) {}

  async execute(ctx: ToolContext, name: ToolName, rawArgs: string | undefined, seq: number): Promise<unknown> {
    let args: unknown;
    try {
      args = parseArgs(this.argsSchema(name), rawArgs);
    } catch (error) {
      this.logToolCall(ctx, name, rawArgs, 'error');
      throw error;
    }
    try {
      const result = await this.dispatch(ctx, name, args, seq);
      this.logToolCall(ctx, name, args, 'ok');
      return result;
    } catch (error) {
      this.logToolCall(ctx, name, args, 'error');
      throw error;
    }
  }

  private argsSchema(name: ToolName): z.ZodType<unknown> {
    switch (name) {
      case 'send_text_message': return sendTextArgs as z.ZodType<unknown>;
      case 'create_contact': return createContactArgs as z.ZodType<unknown>;
      case 'create_deal': return createDealArgs as z.ZodType<unknown>;
      case 'add_note': return addNoteArgs as z.ZodType<unknown>;
      case 'mark_approved': return z.object({}) as z.ZodType<unknown>;
      case 'schedule_follow_up': return scheduleArgs as z.ZodType<unknown>;
      case 'request_handoff': return handoffArgs as z.ZodType<unknown>;
    }
  }

  private async dispatch(ctx: ToolContext, name: ToolName, rawArgs: unknown, seq: number): Promise<unknown> {
    if (ctx.simulated) return this.dispatchSimulated(ctx, name, rawArgs, seq);
    return this.dispatchReal(ctx, name, rawArgs, seq);
  }

  private async dispatchReal(ctx: ToolContext, name: ToolName, rawArgs: unknown, seq: number): Promise<unknown> {
    switch (name) {
      case 'send_text_message':
        return this.sendTextMessage(ctx, rawArgs as z.infer<typeof sendTextArgs>, seq);
      case 'create_contact':
        return this.createContact(ctx, rawArgs as z.infer<typeof createContactArgs>);
      case 'create_deal':
        return this.createDeal(ctx, rawArgs as z.infer<typeof createDealArgs>);
      case 'add_note':
        return this.addNote(ctx, rawArgs as z.infer<typeof addNoteArgs>);
      case 'mark_approved':
        return this.markApproved(ctx);
      case 'schedule_follow_up':
        return this.scheduleFollowUp(ctx, rawArgs as z.infer<typeof scheduleArgs>);
      case 'request_handoff':
        return this.requestHandoff(ctx, rawArgs as z.infer<typeof handoffArgs>);
      default:
        throw new BadRequestException({ statusCode: 400, message: 'Ferramenta desconhecida' });
    }
  }

  /**
   * Chat de teste: `send_text_message` fica na conversa de teste (nunca no
   * WhatsApp real); as demais tools executam o dispatch REAL sobre a conexão
   * sintética `ai-test` e seu contato de teste — contato, oportunidade,
   * nota, aprovação, follow-up e handoff aparecem no CRM como em produção.
   */
  private async dispatchSimulated(ctx: ToolContext, name: ToolName, rawArgs: unknown, seq: number): Promise<unknown> {
    const recorder = ctx.simulation;
    if (!recorder) throw new BadRequestException({ statusCode: 400, message: 'Simulação sem coletor' });
    if (name === 'send_text_message') {
      const args = rawArgs as z.infer<typeof sendTextArgs>;
      recorder.replies.push(args.text);
      return { sent: true, messageId: `sim-${seq}` };
    }
    const result = await this.dispatchReal(ctx, name, rawArgs, seq);
    const outcome = (result ?? {}) as Record<string, unknown>;
    switch (name) {
      case 'create_contact': {
        const args = rawArgs as z.infer<typeof createContactArgs>;
        const displayName = testContactDisplayName(args.name);
        recorder.actions.push(outcome.created
          ? { tool: name, summary: `Contato "${truncateText(displayName, 80)}" criado (${args.type ?? 'Lead'} de teste)` }
          : { tool: name, summary: `Contato de teste "${truncateText(displayName, 80)}" já estava vinculado` });
        break;
      }
      case 'create_deal': {
        const args = rawArgs as z.infer<typeof createDealArgs>;
        recorder.actions.push(outcome.created
          ? { tool: name, summary: `Oportunidade "${truncateText(args.title || 'Conversa WhatsApp', 80)}" criada para o contato de teste` }
          : { tool: name, summary: 'Oportunidade já existia para o contato de teste' });
        break;
      }
      case 'add_note': {
        const args = rawArgs as z.infer<typeof addNoteArgs>;
        recorder.actions.push({
          tool: name,
          summary: `Nota registrada ${args.scope === 'deal' ? 'na oportunidade' : 'no contato de teste'}: "${truncateText(args.text, 80)}"`,
        });
        break;
      }
      case 'mark_approved':
        recorder.actions.push({ tool: name, summary: 'Contato de teste marcado como Cliente aprovado' });
        break;
      case 'schedule_follow_up': {
        const args = rawArgs as z.infer<typeof scheduleArgs>;
        const runAt = typeof outcome.runAt === 'string' ? outcome.runAt : args.runAtISO;
        const when = new Date(runAt).toISOString().slice(0, 16).replace('T', ' ');
        recorder.actions.push({ tool: name, summary: `Retorno agendado para ${when}: "${truncateText(args.message, 80)}"` });
        break;
      }
      case 'request_handoff': {
        const args = rawArgs as z.infer<typeof handoffArgs>;
        recorder.handoffReason = args.reason.slice(0, 500);
        recorder.actions.push({ tool: name, summary: `Pediu atendimento humano: ${recorder.handoffReason}` });
        break;
      }
      default:
        break;
    }
    return result;
  }

  /** Conexão sintética do chat de teste (uma por tenant+dono), criada sob demanda. */
  testConnectionFor(tenantId: string, ownerId: string): string {
    const existing = this.db.select({ id: channelConnections.id }).from(channelConnections)
      .where(and(
        eq(channelConnections.tenantId, tenantId),
        eq(channelConnections.ownerId, ownerId),
        eq(channelConnections.instance, AI_TEST_CONNECTION_INSTANCE),
        isNull(channelConnections.deletedAt),
      ))
      .get();
    if (existing) return existing.id;
    const id = newId('conn');
    this.db.insert(channelConnections).values({
      id,
      tenantId,
      ownerId,
      name: 'Teste de IA',
      instance: AI_TEST_CONNECTION_INSTANCE,
      provider: 'baileygate',
      baseUrl: '',
      aiAgentId: null,
      apiKeyEncrypted: null,
      phone: null,
      color: '#7C3AED',
      status: 'disconnected',
      createdAt: new Date().toISOString(),
    }).run();
    return id;
  }

  /**
   * Estado da conversa de teste do agente (find-or-create): resolve o contato
   * de teste pedido pela sessão ou o já criado para o telefone reservado do
   * agente — é o que dá continuidade entre turnos e faz a conversa aparecer
   * na lista do inbox.
   */
  resolveTestChat(input: {
    tenantId: string;
    owner: UserDto;
    agentId: string;
    requestedTestContactId?: string | null;
  }): { connectionId: string; chatId: string; stateId: string; contactId: string | null } {
    const connectionId = this.testConnectionFor(input.tenantId, input.owner.id);
    const chatId = testChatIdForAgent(input.agentId);
    const phone = phoneFromChatId(chatId);
    let contactId: string | null = null;
    if (input.requestedTestContactId) {
      const requested = this.db.select({ id: contacts.id }).from(contacts)
        .where(and(
          eq(contacts.id, input.requestedTestContactId),
          eq(contacts.tenantId, input.tenantId),
          eq(contacts.origin, 'Teste'),
          scopeCondition(input.owner, contacts.ownerId),
        ))
        .get();
      contactId = requested?.id ?? null;
    }
    if (!contactId) contactId = this.findTestContactByPhone(input.tenantId, phone, input.owner)?.id ?? null;
    const now = new Date().toISOString();
    const state = this.db.select().from(aiChatState)
      .where(and(eq(aiChatState.connectionId, connectionId), eq(aiChatState.chatId, chatId)))
      .get();
    if (!state) {
      const stateId = newId('acs');
      this.db.insert(aiChatState).values({
        id: stateId,
        tenantId: input.tenantId,
        connectionId,
        chatId,
        contactId,
        agentId: input.agentId,
        mode: 'ai',
        handoffReason: null,
        lastSeenProviderMsgId: null,
        lastIncomingAt: null,
        createdAt: now,
        updatedAt: now,
      }).run();
      return { connectionId, chatId, stateId, contactId };
    }
    const resolvedContactId = contactId ?? state.contactId;
    this.db.update(aiChatState)
      .set({ contactId: resolvedContactId, agentId: input.agentId, updatedAt: now })
      .where(eq(aiChatState.id, state.id))
      .run();
    return { connectionId, chatId, stateId: state.id, contactId: resolvedContactId };
  }

  /** Resumo do contato de teste vinculado (para o resultado/UI do teste). */
  testContactSummary(tenantId: string, contactId: string | null, actor?: UserDto): { id: string; name: string; type: 'Lead' | 'Cliente'; phone: string } | null {
    if (!contactId) return null;
    const conditions = [eq(contacts.id, contactId), eq(contacts.tenantId, tenantId), eq(contacts.origin, 'Teste')];
    if (actor) conditions.push(scopeCondition(actor, contacts.ownerId));
    const row = this.db.select({ id: contacts.id, name: contacts.name, type: contacts.type, phone: contacts.phone })
      .from(contacts).where(and(...conditions)).get();
    return row ?? null;
  }

  /** Como `findContactByPhone`, mas só contatos de teste (o teste nunca pode vincular um contato real). */
  findTestContactByPhone(tenantId: string, phone: string, actor?: UserDto): { id: string } | null {
    const digits = digitsOf(phone);
    if (digits.length < 8) return null;
    const tail = digits.slice(-9);
    const conditions = [eq(contacts.tenantId, tenantId), eq(contacts.origin, 'Teste')];
    if (actor) conditions.push(scopeCondition(actor, contacts.ownerId));
    const rows = this.db.select({ id: contacts.id, phone: contacts.phone }).from(contacts)
      .where(and(...conditions))
      .all();
    const match = rows.find((row) => digitsOf(row.phone).endsWith(tail));
    return match ? { id: match.id } : null;
  }

  /** Resolve `replyToText` para a mensagem (mais recente) cujo texto começa/contém o trecho. */
  async resolveReplyTo(ctx: ToolContext, replyToText: string): Promise<string | undefined> {
    const needle = replyToText.trim().toLowerCase();
    if (!needle) return undefined;
    const history = await this.inbox.listMessages(ctx.actor, ctx.connectionId, ctx.chatId, { limit: 40 });
    const match = [...history.messages]
      .sort((a, b) => b.timestamp - a.timestamp)
      .find((message) => (message.text ?? '').trim().toLowerCase().startsWith(needle) || (message.text ?? '').toLowerCase().includes(needle));
    return match?.id;
  }

  /** Auditoria estruturada (B2d): runId/agentId/tool + args truncados, sem PII excessiva. */
  private logToolCall(ctx: ToolContext, name: ToolName, args: unknown, outcome: 'ok' | 'error'): void {
    let summary = '';
    try {
      if (typeof args === 'string') {
        summary = args.slice(0, 120);
      } else if (args && typeof args === 'object') {
        const entries = Object.entries(args as Record<string, unknown>).map(([key, value]) => {
          const text = typeof value === 'string' ? value.slice(0, 80) : value;
          return `${key}=${JSON.stringify(text)}`;
        });
        summary = entries.join(' ').slice(0, 300);
      }
    } catch { summary = '(args ilegíveis)'; }
    this.logger.log(`AI tool run=${ctx.runId} agent=${ctx.agent.id} tool=${name} outcome=${outcome} ${summary}`.trim());
  }

  private async sendTextMessage(ctx: ToolContext, args: z.infer<typeof sendTextArgs>, seq: number): Promise<unknown> {
    if (ctx.isCancelled()) throw new BadRequestException({ statusCode: 409, message: 'Execução cancelada' });
    const replyToId = args.replyToText ? await this.resolveReplyTo(ctx, args.replyToText) : undefined;
    // I5: rechecar cancelamento após o await de resolução, imediatamente antes do envio.
    if (ctx.isCancelled()) throw new BadRequestException({ statusCode: 409, message: 'Execução cancelada' });
    const message = await this.inbox.sendText(ctx.actor, ctx.connectionId, ctx.chatId, {
      text: args.text,
      ...(replyToId ? { replyToId } : {}),
      idempotencyKey: `ai-run:${ctx.runId}:${seq}`,
      origin: 'ai',
      actorId: ctx.actor.id,
    });
    return { sent: true, messageId: message.id, ...(replyToId ? { replyToId } : {}) };
  }

  private async createContact(ctx: ToolContext, args: z.infer<typeof createContactArgs>): Promise<unknown> {
    if (ctx.contactId) return { alreadyLinked: true, contactId: ctx.contactId };
    const phone = phoneFromChatId(ctx.chatId);
    // No teste, só um contato de teste pode ser vinculado/criado — nunca um real.
    const existing = ctx.simulated
      ? this.findTestContactByPhone(ctx.actor.tenantId, phone, ctx.actor)
      : this.findContactByPhone(ctx.actor.tenantId, phone, ctx.actor);
    if (existing) {
      this.linkContact(ctx, existing.id);
      ctx.contactId = existing.id;
      return { alreadyLinked: true, contactId: existing.id };
    }
    if (!phone) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Não foi possível extrair o telefone desta conversa para cadastrar o contato',
      });
    }
    const contact = await this.contactsService.create(ctx.actor, {
      name: ctx.simulated ? testContactDisplayName(args.name) : args.name,
      roleTitle: ctx.simulated ? 'Cliente de teste' : 'Cliente WhatsApp',
      email: '',
      phone,
      type: args.type ?? 'Lead',
      origin: ctx.simulated ? 'Teste' : 'Orgânico',
    });
    this.linkContact(ctx, contact.id);
    ctx.contactId = contact.id;
    this.contactsService.recordTouch(ctx.actor, contact.id, 'WhatsApp', ctx.simulated ? 'Contato de teste criado pela IA no chat de teste' : 'Contato criado pela IA a partir de conversa');
    return { created: true, contactId: contact.id };
  }

  private async createDeal(ctx: ToolContext, args: z.infer<typeof createDealArgs>): Promise<unknown> {
    if (!ctx.contactId) {
      throw new BadRequestException({ statusCode: 400, message: 'Vincule ou crie um contato antes de criar o deal' });
    }
    // B2a: teto por agente. 0 = deal só sem valor; acima do teto → erro claro p/ o modelo.
    const valueCents = args.valueCents ?? 0;
    const ceiling = ctx.agent.maxDealValueCents ?? 0;
    if (valueCents > ceiling) {
      throw new BadRequestException({
        statusCode: 400,
        message: `valor ${valueCents} acima do teto do agente (${ceiling} centavos): crie o deal sem valor ou peça handoff`,
      });
    }
    // B2b: idempotente por conversa — deal OPEN do contato vinculado à conversa já existe.
    const existingDeal = this.db.select({ id: deals.id }).from(deals)
      .where(and(eq(deals.tenantId, ctx.actor.tenantId), eq(deals.contactId, ctx.contactId), eq(deals.status, 'OPEN')))
      .orderBy(desc(deals.createdAt))
      .limit(1)
      .get();
    if (existingDeal) return { created: false, existing: true, dealId: existingDeal.id };
    // Funil do negócio: usa o funil vinculado a um deal existente do contato, ou
    // o primeiro funil visível ao ator no tenant (ordenado por criação). Não há
    // coluna "padrão" na tabela funnels; a escolha é determinística pelo funil
    // mais antigo acessível no escopo do ator.
    const funnel = this.db.select({ id: funnels.id }).from(funnels)
      .where(and(eq(funnels.tenantId, ctx.actor.tenantId), scopeCondition(ctx.actor, funnels.id)))
      .orderBy(asc(funnels.id))
      .limit(1)
      .get();
    if (!funnel) throw new BadRequestException({ statusCode: 400, message: 'Nenhum funil configurado' });
    const contact = this.db.select({ name: contacts.name }).from(contacts)
      .where(and(eq(contacts.id, ctx.contactId), eq(contacts.tenantId, ctx.actor.tenantId)))
      .get();
    if (!contact) throw new BadRequestException({ statusCode: 400, message: 'Contato vinculado não encontrado' });
    const deal = this.dealsService.create(ctx.actor, {
      title: args.title ?? `Conversa WhatsApp — ${contact.name}`,
      valueCents,
      contactId: ctx.contactId,
      funnelId: funnel.id,
      channel: 'Direto',
    });
    return { created: true, dealId: deal.id };
  }

  private async addNote(ctx: ToolContext, args: z.infer<typeof addNoteArgs>): Promise<unknown> {
    if (args.scope === 'contact') {
      if (!ctx.contactId) throw new BadRequestException({ statusCode: 400, message: 'Nenhum contato vinculado' });
      this.contactsService.recordTouch(ctx.actor, ctx.contactId, 'Nota IA', args.text);
      return { noted: true, scope: 'contact', contactId: ctx.contactId };
    }
    if (!args.dealId) throw new BadRequestException({ statusCode: 400, message: 'dealId é obrigatório' });
    this.dealsService.addNote(ctx.actor, args.dealId, args.text);
    return { noted: true, scope: 'deal', dealId: args.dealId };
  }

  private async markApproved(ctx: ToolContext): Promise<unknown> {
    if (!ctx.contactId) throw new BadRequestException({ statusCode: 400, message: 'Nenhum contato vinculado' });
    // B2c: só com evidência explícita do cliente na última mensagem desta conversa.
    const evidence = (ctx.triggerText ?? '').trim().toLowerCase();
    if (!evidence || !isApprovalEvidence(evidence)) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'mark_approved exige evidência explícita do cliente fechando/comprando na mensagem atual; sem isso, use send_text_message para confirmar ou request_handoff',
      });
    }
    this.logger.log(`AI mark_approved run=${ctx.runId} agent=${ctx.agent.id} contact=${ctx.contactId} evidence="${evidence.slice(0, 80)}"`);
    await this.contactsService.update(ctx.actor, ctx.contactId, { type: 'Cliente' });
    return { approved: true, contactId: ctx.contactId };
  }

  private async scheduleFollowUp(ctx: ToolContext, args: z.infer<typeof scheduleArgs>): Promise<unknown> {
    const runAt = new Date(args.runAtISO);
    if (Number.isNaN(runAt.getTime()) || runAt.getTime() <= Date.now()) {
      throw new BadRequestException({ statusCode: 400, message: 'runAtISO deve ser uma data futura' });
    }
    const now = new Date().toISOString();
    const id = newId('fup');
    this.db.insert(followUps).values({
      id,
      tenantId: ctx.actor.tenantId,
      contactId: ctx.contactId,
      connectionId: ctx.connectionId,
      chatId: ctx.chatId,
      message: args.message,
      runAt: runAt.toISOString(),
      status: 'pending',
      idempotencyKey: `followup-tool:${id}`,
      attempts: 0,
      createdBy: ctx.actor.id,
      sentAt: null,
      cancelledReason: null,
      createdAt: now,
    }).run();
    return { scheduled: true, followUpId: id, runAt: runAt.toISOString() };
  }

  private async requestHandoff(ctx: ToolContext, args: z.infer<typeof handoffArgs>): Promise<unknown> {
    this.db.update(aiChatState)
      .set({ mode: 'handoff', handoffReason: args.reason.slice(0, 500), updatedAt: new Date().toISOString() })
      .where(eq(aiChatState.id, ctx.stateId))
      .run();
    // No chat de teste o estado handoff é real na conversa de teste, mas ninguém é notificado.
    if (!ctx.simulated) this.notifications.notify({
      tenantId: ctx.actor.tenantId,
      userId: ctx.actor.id,
      type: 'ai_handoff',
      title: `IA ${ctx.agent.name} pediu atendimento humano`,
      body: args.reason.slice(0, 500),
    });
    this.logger.log(`Handoff IA ag=${ctx.agent.id} chat=${ctx.chatId}: ${args.reason.slice(0, 120)}`);
    return { handoff: true };
  }

  /** Match por tail-9 (mesma lógica do inbox.contactMatcher), escopado ao actor quando informado (I8). */
  findContactByPhone(tenantId: string, phone: string, actor?: UserDto): { id: string } | null {
    const digits = digitsOf(phone);
    if (digits.length < 8) return null;
    const tail = digits.slice(-9);
    const conditions = [eq(contacts.tenantId, tenantId)];
    if (actor) conditions.push(scopeCondition(actor, contacts.ownerId));
    const rows = this.db.select({ id: contacts.id, phone: contacts.phone }).from(contacts)
      .where(and(...conditions))
      .all();
    const match = rows.find((row) => digitsOf(row.phone).endsWith(tail));
    return match ? { id: match.id } : null;
  }

  private linkContact(ctx: ToolContext, contactId: string): void {
    this.db.update(aiChatState)
      .set({ contactId, updatedAt: new Date().toISOString() })
      .where(eq(aiChatState.id, ctx.stateId))
      .run();
  }

  /** Contexto dinâmico mínimo para o prompt (contato/deal aberto/follow-up pendente). */
  dynamicContext(tenantId: string, contactId: string | null, connectionId: string, chatId: string, actor?: UserDto): string {
    if (!contactId) return 'Contato ainda não cadastrado no CRM.';
    const contactConditions = [eq(contacts.id, contactId), eq(contacts.tenantId, tenantId)];
    if (actor) contactConditions.push(scopeCondition(actor, contacts.ownerId));
    const contact = this.db.select().from(contacts)
      .where(and(...contactConditions))
      .get();
    if (!contact) return 'Contato ainda não cadastrado no CRM.';
    const openDeal = this.db.select({ id: deals.id, title: deals.title })
      .from(deals)
      .where(and(eq(deals.tenantId, tenantId), eq(deals.contactId, contactId), eq(deals.status, 'OPEN')))
      .orderBy(desc(deals.createdAt))
      .limit(1)
      .get();
    const pending = this.db.select({ id: followUps.id, runAt: followUps.runAt })
      .from(followUps)
      .where(and(eq(followUps.tenantId, tenantId), eq(followUps.connectionId, connectionId), eq(followUps.chatId, chatId), eq(followUps.status, 'pending')))
      .orderBy(asc(followUps.runAt))
      .limit(1)
      .get();
    const lines = [
      `Contato vinculado: ${contact.name} (tipo ${contact.type}, telefone ${contact.phone}).`,
    ];
    if (openDeal) lines.push(`Deal aberto: "${openDeal.title}" (id ${openDeal.id}).`);
    if (pending) lines.push(`Retorno agendado para ${pending.runAt} (id ${pending.id}); será cancelado se o cliente responder.`);
    return lines.join('\n');
  }
}
