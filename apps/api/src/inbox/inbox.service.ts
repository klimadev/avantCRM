import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { scopeCondition } from '../crm/data-scope.js';
import type {
  ChannelConnectionDto,
  InboxChatsPageDto,
  InboxContactMatchDto,
  InboxMessageDto,
  InboxMessagesPageDto,
  InboxSyncStateDto,
  UnifiedConversationDto,
  UnifiedConversationsPageDto,
  UserDto,
} from '@avantcrm/contracts';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { aiAgents, aiChatState, channelConnections, contactTouches, contacts, messageOrigins } from '../database/schema.js';
import { AI_TEST_CONNECTION_INSTANCE } from '../ai/ai-test-connection.js';
import { newId } from '../common/ids.js';
import { decryptApiKey } from '../common/crypto.js';

const BAILEYGATE_TIMEOUT_MS = 20_000;
const MAX_MEDIA_BYTES = 32 * 1024 * 1024;

type ConnectionRow = typeof channelConnections.$inferSelect;

function toConnectionDto(row: ConnectionRow): ChannelConnectionDto {
  return {
    id: row.id,
    name: row.name,
    instance: row.instance,
    provider: row.provider,
    baseUrl: row.baseUrl,
    ownerId: row.ownerId,
    aiAgentId: row.aiAgentId ?? null,
    phone: row.phone ?? null,
    color: row.color,
    status: row.status,
    createdAt: row.createdAt,
  };
}

function digitsOf(value: string): string {
  return value.replace(/\D/g, '');
}

function formatPhone(value: string): string {
  const d = digitsOf(value);
  if (d.length === 13 && d.startsWith('55')) return `+55 ${d.slice(2, 4)} ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 12 && d.startsWith('55')) return `+55 ${d.slice(2, 4)} ${d.slice(4, 8)}-${d.slice(8)}`;
  return d ? `+${d}` : value;
}

function lastDigits(value: string, size = 9): string {
  const d = digitsOf(value);
  return d.length > size ? d.slice(-size) : d;
}

export interface ChatsQuery {
  limit: number;
  offset: number;
  q?: string | undefined;
  /** Quando informado, restringe a agregação a esta única conexão (isolamento por canal). */
  connectionId?: string | undefined;
}

export interface MessagesQuery {
  limit: number;
  before?: number | undefined;
  beforeId?: string | undefined;
}

interface BaileygateErrorBody {
  error?: string;
}

/** Gate chat payload before CRM enrichment (name/avatarUrl/resolvedPhone added by the gate). */
interface GateChat {
  chatId: string;
  lastMessage: InboxMessageDto;
  totalMessages: number;
  name?: string;
  avatarUrl?: string;
  resolvedPhone?: string;
  syncing?: boolean;
  /** Não lidas vindas do contato (badge na lista). Opcional: gate antigo não expõe. */
  unreadCount?: number;
}

interface GateInstanceSync {
  sync?: InboxSyncStateDto;
}

function digitsOfJid(jid: string | undefined): string | undefined {
  if (!jid) return undefined;
  const digits = jid.replace(/\D/g, '');
  return digits.length >= 8 ? digits : undefined;
}

@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);

  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  /** Fixa/desfixa o agente padrão da conexão (pin) + garante webhook no worker. */
  setConnectionAiAgent(actor: UserDto, connectionId: string, agentId: string | null): ChannelConnectionDto {
    const conn = this.connectionOrThrow(actor, connectionId);
    this.db.update(channelConnections).set({ aiAgentId: agentId }).where(eq(channelConnections.id, conn.id)).run();
    const updated = this.db.select().from(channelConnections).where(eq(channelConnections.id, conn.id)).get();
    if (!updated) throw new NotFoundException({ statusCode: 404, message: 'Conexão não encontrada' });
    return toConnectionDto(updated);
  }

  listConnections(actor: UserDto): ChannelConnectionDto[] {
    return this.db
      .select()
      .from(channelConnections)
      .where(and(
        eq(channelConnections.tenantId, actor.tenantId),
        scopeCondition(actor, channelConnections.ownerId),
        isNull(channelConnections.deletedAt),
      ))
      .orderBy(channelConnections.createdAt)
      .all()
      // A conexão sintética do chat de teste não é um canal: fora do seletor/listas.
      .filter((row) => row.instance !== AI_TEST_CONNECTION_INSTANCE)
      .map(toConnectionDto);
  }

  connectionOrThrow(actor: UserDto, connectionId: string): ConnectionRow {
    const row = this.db
      .select()
      .from(channelConnections)
      .where(and(
        eq(channelConnections.id, connectionId),
        eq(channelConnections.tenantId, actor.tenantId),
        scopeCondition(actor, channelConnections.ownerId),
        isNull(channelConnections.deletedAt),
      ))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Conexão não encontrada' });
    return row;
  }

  async baileygate<T>(
    conn: ConnectionRow,
    path: string,
    init?: { method?: string; body?: unknown; idempotencyKey?: string },
  ): Promise<T> {
    if (!conn.apiKeyEncrypted) {
      throw new BadGatewayException({ statusCode: 502, message: 'Credenciais da instância não configuradas.' });
    }
    const baseUrl = conn.baseUrl.replace(/\/+$/, '');
    const headers: Record<string, string> = { 'x-api-key': decryptApiKey(conn.apiKeyEncrypted) };
    if (init?.body !== undefined) headers['Content-Type'] = 'application/json';
    if (init?.idempotencyKey) headers['Idempotency-Key'] = init.idempotencyKey;
    let response: Response;
    try {
      const hasBody = init?.body !== undefined;
      response = await fetch(`${baseUrl}${path}`, {
        method: init?.method ?? 'GET',
        headers,
        ...(hasBody ? { body: JSON.stringify(init.body) } : {}),
        signal: AbortSignal.timeout(BAILEYGATE_TIMEOUT_MS),
      });
    } catch (error) {
      this.logger.warn(`Baileygate indisponível (${conn.id} ${path}): ${error instanceof Error ? error.message : String(error)}`);
      throw new BadGatewayException({ statusCode: 502, message: 'Baileygate indisponível. Tente novamente em instantes.' });
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as BaileygateErrorBody | null;
      const upstream = body?.error ?? `Baileygate respondeu ${response.status}`;
      if (response.status === 401) {
        throw new BadGatewayException({ statusCode: 502, message: 'Credenciais da instância inválidas. Verifique a conexão em Conexões.' });
      }
      if (response.status === 404) throw new NotFoundException({ statusCode: 404, message: upstream });
      if (response.status === 429) {
        throw new HttpException({ statusCode: 429, message: 'Limite de envios da instância atingido. Aguarde alguns minutos.' }, 429);
      }
      throw new BadGatewayException({ statusCode: 502, message: upstream });
    }
    return (await response.json()) as T;
  }

  private async syncStateOf(conn: ConnectionRow): Promise<InboxSyncStateDto | undefined> {
    try {
      const data = await this.baileygate<GateInstanceSync>(
        conn,
        `/v1/instances/${encodeURIComponent(conn.instance)}/sync`,
      );
      return data.sync;
    } catch (error) {
      this.logger.warn(`Sync state indisponível (${conn.id}): ${error instanceof Error ? error.message : String(error)}`);
      return undefined;
    }
  }

  async getSyncState(actor: UserDto, connectionId: string): Promise<InboxSyncStateDto | null> {
    const conn = this.connectionOrThrow(actor, connectionId);
    return (await this.syncStateOf(conn)) ?? null;
  }

  async fetchContactPicture(actor: UserDto, connectionId: string, jid: string): Promise<{ avatarUrl: string | null }> {
    const conn = this.connectionOrThrow(actor, connectionId);
    try {
      return await this.baileygate<{ avatarUrl: string | null }>(
        conn,
        `/v1/instances/${encodeURIComponent(conn.instance)}/contacts/${encodeURIComponent(jid)}/picture`,
      );
    } catch (error) {
      this.logger.debug(`Avatar indisponível (${conn.id}/${jid}): ${error instanceof Error ? error.message : String(error)}`);
      return { avatarUrl: null };
    }
  }

  async listChats(actor: UserDto, connectionId: string, query: ChatsQuery): Promise<InboxChatsPageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const params = new URLSearchParams({ limit: String(query.limit), offset: String(query.offset) });
    if (query.q) params.set('q', query.q);
    const [page, groupNames, sync] = await Promise.all([
      this.baileygate<{ chats: GateChat[]; pagination: InboxChatsPageDto['pagination'] }>(
        conn,
        `/v1/instances/${encodeURIComponent(conn.instance)}/chats?${params.toString()}`,
      ),
      this.groupSubjects(conn),
      this.syncStateOf(conn),
    ]);
    const contactsByPhone = this.contactMatcher(actor.tenantId, page.chats.map((chat) => chat.chatId));
    // Conversas diretas e grupos; newsletters/broadcast ficam fora do Inbox.
    const chats = page.chats.filter(
      (chat) => chat.chatId.endsWith('@s.whatsapp.net') || chat.chatId.endsWith('@lid') || chat.chatId.endsWith('@g.us'),
    ).map((chat) => {
      const isGroup = chat.chatId.endsWith('@g.us');
      const resolvedPhone = digitsOfJid(chat.resolvedPhone);
      // LID chats match CRM contacts through the resolved PN phone, not the LID digits.
      const contact = isGroup ? null : (contactsByPhone(chat.chatId) ?? contactsByPhone(resolvedPhone ? `${resolvedPhone}@s.whatsapp.net` : chat.chatId));
      // Own messages never name the contact: their sender is us (gate already
      // strips it, but older rows may carry our own pushName — never trust it).
      const whatsappName = chat.name ?? (chat.lastMessage.fromMe ? undefined : chat.lastMessage.sender?.name);
      const displayName =
        (isGroup ? groupNames.get(chat.chatId) : undefined) ??
        contact?.name ??
        whatsappName ??
        (isGroup ? 'Grupo' : formatPhone(resolvedPhone ?? chat.chatId.split('@')[0] ?? chat.chatId));
      return {
        chatId: chat.chatId,
        lastMessage: chat.lastMessage,
        totalMessages: chat.totalMessages,
        isGroup,
        contact,
        displayName,
        ...(resolvedPhone ? { resolvedPhone } : {}),
        ...(chat.avatarUrl ? { avatarUrl: chat.avatarUrl } : {}),
        ...(whatsappName ? { whatsappName } : {}),
        ...(typeof chat.unreadCount === 'number' ? { unreadCount: chat.unreadCount } : {}),
      };
    });
    const lastMessageIds = chats.map((chat) => chat.lastMessage.id);
    const origins = this.originsFor(connectionId, lastMessageIds);
    for (const chat of chats) {
      const origin = origins.get(chat.lastMessage.id);
      if (origin) chat.lastMessage = { ...chat.lastMessage, origin };
    }
    return { chats, pagination: page.pagination, ...(sync ? { sync } : {}) };
  }

  async listAllConversations(actor: UserDto, query: ChatsQuery): Promise<UnifiedConversationsPageDto> {
    // Isolamento estrito por conexão: quando connectionId é informado (filtro de canal no Inbox),
    // agregamos apenas essa conexão. Sem ele, agregamos as conexões do escopo do actor.
    const connectionIds = query.connectionId ? [query.connectionId] : null;

    const connections = this.db
      .select()
      .from(channelConnections)
      .where(and(
        eq(channelConnections.tenantId, actor.tenantId),
        scopeCondition(actor, channelConnections.ownerId),
        connectionIds ? inArray(channelConnections.id, connectionIds) : isNull(channelConnections.deletedAt),
      ))
      .all();

    const allConversations: UnifiedConversationDto[] = [];
    const syncByConnection: Record<string, InboxSyncStateDto> = {};

    for (const conn of connections) {
      if (!conn.apiKeyEncrypted) continue;

      try {
        // Fetch enough items to cover the final offset + limit, then we'll merge and slice once
        const fetchLimit = query.offset + query.limit;
        const params = new URLSearchParams({ limit: String(fetchLimit), offset: '0' });
        if (query.q) params.set('q', query.q);

        const [page, groupNames, sync] = await Promise.all([
          this.baileygate<{ chats: GateChat[]; pagination: InboxChatsPageDto['pagination'] }>(
            conn,
            `/v1/instances/${encodeURIComponent(conn.instance)}/chats?${params.toString()}`,
          ),
          this.groupSubjects(conn),
          this.syncStateOf(conn),
        ]);
        if (sync) syncByConnection[conn.id] = sync;

        const contactsByPhone = this.contactMatcher(actor.tenantId, page.chats.map((chat) => chat.chatId));

        for (const chat of page.chats.filter(
          (entry) => entry.chatId.endsWith('@s.whatsapp.net') || entry.chatId.endsWith('@lid') || entry.chatId.endsWith('@g.us'),
        )) {
          const isGroup = chat.chatId.endsWith('@g.us');
          const resolvedPhone = digitsOfJid(chat.resolvedPhone);
          const contact = isGroup ? null : (contactsByPhone(chat.chatId) ?? contactsByPhone(resolvedPhone ? `${resolvedPhone}@s.whatsapp.net` : chat.chatId));
          const whatsappName = chat.name ?? (chat.lastMessage.fromMe ? undefined : chat.lastMessage.sender?.name);
          const displayName =
            (isGroup ? groupNames.get(chat.chatId) : undefined) ??
            contact?.name ??
            whatsappName ??
            (isGroup ? 'Grupo' : formatPhone(resolvedPhone ?? chat.chatId.split('@')[0] ?? chat.chatId));

          allConversations.push({
            chatId: chat.chatId,
            connectionId: conn.id,
            instanceColor: conn.color,
            instancePhone: conn.phone,
            instanceName: conn.name,
            icon: 'whatsapp',
            lastMessage: chat.lastMessage,
            totalMessages: chat.totalMessages,
            contact,
            displayName,
            isGroup,
            ...(resolvedPhone ? { resolvedPhone } : {}),
            ...(chat.avatarUrl ? { avatarUrl: chat.avatarUrl } : {}),
            ...(whatsappName ? { whatsappName } : {}),
            ...(typeof chat.unreadCount === 'number' ? { unreadCount: chat.unreadCount } : {}),
          });
        }
      } catch (error) {
        // Conexão com falha é registrada e não derruba a agregação das demais.
        this.logger.warn(`Conexão ${conn.id} ignorada na agregação: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
    }

    // Conversas de teste da IA: a conexão sintética `ai-test` não tem gate —
    // a linha da lista nasce do estado real da conversa de teste (contato
    // vinculado + última atividade dele). Clicar nela reabre o chat de teste.
    try {
      const testStates = this.db
        .select({ state: aiChatState, conn: channelConnections, agentName: aiAgents.name })
        .from(aiChatState)
        .innerJoin(channelConnections, and(
          eq(aiChatState.connectionId, channelConnections.id),
          eq(channelConnections.tenantId, actor.tenantId),
          scopeCondition(actor, channelConnections.ownerId),
          eq(channelConnections.instance, AI_TEST_CONNECTION_INSTANCE),
          isNull(channelConnections.deletedAt),
        ))
        .leftJoin(aiAgents, eq(aiChatState.agentId, aiAgents.id))
        .where(and(eq(aiChatState.tenantId, actor.tenantId)))
        .all()
        .filter((row) => !query.connectionId || row.state.connectionId === query.connectionId);
      for (const { state, conn, agentName } of testStates) {
        if (!state.chatId.endsWith('@s.whatsapp.net')) continue;
        const contactRow = state.contactId
          ? this.db.select({ id: contacts.id, name: contacts.name }).from(contacts)
            .where(and(eq(contacts.id, state.contactId), eq(contacts.tenantId, actor.tenantId)))
            .get() ?? null
          : null;
        const contact = contactRow ? { ...contactRow, isTest: true as const } : null;
        const touch = contact
          ? this.db.select({ summary: contactTouches.summary }).from(contactTouches)
            .where(and(eq(contactTouches.tenantId, actor.tenantId), eq(contactTouches.contactId, contact.id)))
            .orderBy(desc(contactTouches.at), desc(contactTouches.id))
            .limit(1)
            .get()
          : undefined;
        const timestamp = Date.parse(state.updatedAt) || Date.now();
        // Uma conversa real (gate) com o mesmo chatId — impossível com o telefone
        // reservado DDD 00 — teria prioridade; id sintético evita colisão de chave.
        if (allConversations.some((c) => c.connectionId === conn.id && c.chatId === state.chatId)) continue;
        allConversations.push({
          chatId: state.chatId,
          connectionId: conn.id,
          instanceColor: conn.color,
          instancePhone: conn.phone,
          instanceName: conn.name,
          icon: 'whatsapp',
          lastMessage: {
            id: `ai-test:${state.id}`,
            instance: AI_TEST_CONNECTION_INSTANCE,
            chatId: state.chatId,
            sender: { id: contact?.id ?? 'ai-test', name: contact?.name ?? 'Cliente de teste' },
            fromMe: false,
            type: 'text',
            text: touch?.summary?.trim() ? touch.summary : 'Conversa de teste com a IA',
            timestamp,
            status: 'read',
          },
          totalMessages: 1,
          contact,
          displayName: contact?.name ?? agentName ?? 'Cliente de teste',
          isGroup: false,
          ...((state.chatId.split('@')[0] ?? '') ? { resolvedPhone: state.chatId.split('@')[0] as string } : {}),
          isTest: true,
          testAgentId: state.agentId ?? null,
        });
      }
    } catch (error) {
      this.logger.warn(`Conversas de teste indisponíveis na lista: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Sort by last message timestamp descending
    allConversations.sort((a, b) => {
      const timeA = a.lastMessage.timestamp;
      const timeB = b.lastMessage.timestamp;
      return timeB - timeA;
    });

    // Apply pagination once after merging and sorting. total é o tamanho do
    // conjunto ordenado (não a soma das páginas brutas de cada conexão).
    const paginated = allConversations.slice(query.offset, query.offset + query.limit);

    return {
      conversations: paginated,
      pagination: { limit: query.limit, offset: query.offset, total: allConversations.length },
      ...(Object.keys(syncByConnection).length ? { syncByConnection } : {}),
    };
  }

  async listMessages(actor: UserDto, connectionId: string, chatId: string, query: MessagesQuery): Promise<InboxMessagesPageDto> {
    if (!(chatId.endsWith('@s.whatsapp.net') || chatId.endsWith('@lid'))) {
      throw new NotFoundException({ statusCode: 404, message: 'Conversa não encontrada' });
    }
    const conn = this.connectionOrThrow(actor, connectionId);
    const params = new URLSearchParams({ chatId, limit: String(query.limit) });
    if (query.before !== undefined) params.set('before', String(query.before));
    if (query.beforeId) params.set('beforeId', query.beforeId);
    const [page, sync] = await Promise.all([
      this.baileygate<InboxMessagesPageDto>(conn, `/v1/instances/${encodeURIComponent(conn.instance)}/messages?${params.toString()}`),
      this.syncStateOf(conn),
    ]);
    const origins = this.originsFor(connectionId, page.messages.map((message) => message.id));
    const messages = page.messages.map((message) => {
      const origin = origins.get(message.id);
      return origin ? { ...message, origin } : message;
    });
    return { messages, ...(sync ? { sync } : {}) };
  }

  async sendText(
    actor: UserDto,
    connectionId: string,
    chatId: string,
    input: { text: string; replyToId?: string; idempotencyKey?: string; origin?: 'human' | 'ai'; actorId?: string },
  ): Promise<InboxMessageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const body: Record<string, unknown> = { chatId, text: input.text };
    if (input.replyToId) body.replyToId = input.replyToId;
    const { message } = await this.baileygate<{ message: InboxMessageDto }>(
      conn,
      `/v1/instances/${encodeURIComponent(conn.instance)}/messages`,
      { method: 'POST', body, idempotencyKey: input.idempotencyKey ?? crypto.randomUUID() },
    );
    this.recordOrigin(conn.id, message.id, input.origin ?? 'human', input.actorId ?? actor.id);
    return { ...message, origin: input.origin ?? 'human' };
  }

  /** Origens ('ai'|'human'|'campaign') das mensagens já enviadas pelo CRM. */
  recordOrigin(connectionId: string, providerMessageId: string, origin: 'human' | 'ai' | 'campaign', actorId: string | null): void {
    const conn = this.db.select().from(channelConnections).where(eq(channelConnections.id, connectionId)).get();
    if (!conn) return;
    this.db.insert(messageOrigins).values({
      id: newId('mor'),
      tenantId: conn.tenantId,
      connectionId,
      providerMessageId,
      origin,
      actorId,
      createdAt: new Date().toISOString(),
    }).onConflictDoNothing().run();
  }

  originsFor(connectionId: string, providerMessageIds: string[]): Map<string, 'human' | 'ai' | 'campaign'> {
    const map = new Map<string, 'human' | 'ai' | 'campaign'>();
    const ids = [...new Set(providerMessageIds.filter(Boolean))];
    if (ids.length === 0) return map;
    const rows = this.db.select({ providerMessageId: messageOrigins.providerMessageId, origin: messageOrigins.origin })
      .from(messageOrigins)
      .where(and(eq(messageOrigins.connectionId, connectionId), inArray(messageOrigins.providerMessageId, ids)))
      .all();
    for (const row of rows) map.set(row.providerMessageId, row.origin);
    return map;
  }

  /** Contatos do tenant ordenados (match por telefone tail-9 usado na UI). */
  contactsOfTenant(tenantId: string) {
    return this.db.select().from(contacts).where(eq(contacts.tenantId, tenantId)).orderBy(asc(contacts.name)).all();
  }

  async sendMedia(
    actor: UserDto,
    connectionId: string,
    chatId: string,
    input: { fileName: string; mime: string; base64: string; caption?: string | undefined; replyToId?: string | undefined },
  ): Promise<InboxMessageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const kind = kindFromMime(input.mime);
    const body: Record<string, unknown> = {
      chatId,
      media: { kind, mime: input.mime, base64: input.base64, fileName: input.fileName },
    };
    if (input.caption) body.caption = input.caption;
    if (input.replyToId) body.replyToId = input.replyToId;
    const { message } = await this.baileygate<{ message: InboxMessageDto }>(
      conn,
      `/v1/instances/${encodeURIComponent(conn.instance)}/messages`,
      { method: 'POST', body, idempotencyKey: crypto.randomUUID() },
    );
    return message;
  }

  async editMessage(actor: UserDto, connectionId: string, messageId: string, text: string): Promise<InboxMessageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const { message } = await this.baileygate<{ message: InboxMessageDto }>(
      conn,
      `/v1/instances/${encodeURIComponent(conn.instance)}/messages/${encodeURIComponent(messageId)}/edit`,
      { method: 'POST', body: { text } },
    );
    return message;
  }

  async deleteMessage(actor: UserDto, connectionId: string, messageId: string): Promise<InboxMessageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const { message } = await this.baileygate<{ message: InboxMessageDto }>(
      conn,
      `/v1/instances/${encodeURIComponent(conn.instance)}/messages/${encodeURIComponent(messageId)}/delete`,
      { method: 'POST' },
    );
    return message;
  }

  async unreadSummary(actor: UserDto): Promise<{ unread: number; chats: number }> {
    const connections = this.db
      .select()
      .from(channelConnections)
      .where(and(
        eq(channelConnections.tenantId, actor.tenantId),
        scopeCondition(actor, channelConnections.ownerId),
        isNull(channelConnections.deletedAt),
      ))
      .all();
    let unread = 0;
    let chats = 0;
    for (const conn of connections) {
      if (!conn.apiKeyEncrypted) continue;
      try {
        const data = await this.baileygate<{ unread: number; chats: number }>(
          conn,
          `/v1/instances/${encodeURIComponent(conn.instance)}/unread`,
        );
        unread += data.unread ?? 0;
        chats += data.chats ?? 0;
      } catch (error) {
        // Conexão indisponível não zera o contador das demais, mas fica registrada.
        this.logger.warn(`Resumo de não lidas indisponível (${conn.id}): ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return { unread, chats };
  }

  async markRead(actor: UserDto, connectionId: string, chatId: string, ids: string[]): Promise<{ ok: true }> {
    const conn = this.connectionOrThrow(actor, connectionId);
    await this.baileygate<{ ok: true }>(conn, `/v1/instances/${encodeURIComponent(conn.instance)}/read`, {
      method: 'POST',
      body: { chatId, ids },
    });
    return { ok: true };
  }

  async listGroups(actor: UserDto, connectionId: string): Promise<Array<{ jid: string; subject: string }>> {
    const conn = this.connectionOrThrow(actor, connectionId);
    return [...(await this.groupSubjects(conn))].map(([jid, subject]) => ({ jid, subject }));
  }

  async fetchMedia(actor: UserDto, connectionId: string, path: string): Promise<{ buffer: Buffer; mime: string }> {
    if (!path || path.includes('..') || path.startsWith('/') || path.length > 512) {
      throw new BadRequestException({ statusCode: 400, message: 'Caminho de mídia inválido' });
    }
    const conn = this.connectionOrThrow(actor, connectionId);
    if (!conn.apiKeyEncrypted) {
      throw new BadGatewayException({ statusCode: 502, message: 'Credenciais da instância não configuradas.' });
    }
    const baseUrl = conn.baseUrl.replace(/\/+$/, '');
    let response: Response;
    try {
      response = await fetch(`${baseUrl}/v1/media/${path}`, {
        headers: { 'x-api-key': decryptApiKey(conn.apiKeyEncrypted) },
        signal: AbortSignal.timeout(BAILEYGATE_TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException({ statusCode: 502, message: 'Baileygate indisponível ao buscar mídia.' });
    }
    if (response.status === 404) throw new NotFoundException({ statusCode: 404, message: 'Mídia não encontrada' });
    if (!response.ok) throw new BadGatewayException({ statusCode: 502, message: `Falha ao buscar mídia (${response.status})` });
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_MEDIA_BYTES) throw new HttpException({ statusCode: 413, message: 'Mídia grande demais' }, 413);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > MAX_MEDIA_BYTES) throw new HttpException({ statusCode: 413, message: 'Mídia grande demais' }, 413);
    return { buffer, mime: response.headers.get('content-type') ?? 'application/octet-stream' };
  }

  private async groupSubjects(conn: ConnectionRow): Promise<Map<string, string>> {
    try {
      const data = await this.baileygate<{ groups?: Array<{ jid: string; subject?: string | null }> }>(
        conn,
        `/v1/instances/${encodeURIComponent(conn.instance)}/groups?limit=500`,
      );
      return new Map((data.groups ?? []).map((group) => [group.jid, group.subject ?? 'Grupo'] as const));
    } catch (error) {
      this.logger.warn(`Assuntos de grupos indisponíveis (${conn.id}): ${error instanceof Error ? error.message : String(error)}`);
      return new Map();
    }
  }

  contactMatcher(tenantId: string, chatIds: string[]): (chatId: string) => InboxContactMatchDto | null {
    // LID-only pages still match: callers pass the resolved PN JID as the key.
    const wants = chatIds.some((id) => id.endsWith('@s.whatsapp.net') || id.endsWith('@lid'));
    if (!wants) return () => null;
    const rows = this.db
      .select({ id: contacts.id, name: contacts.name, phone: contacts.phone, origin: contacts.origin })
      .from(contacts)
      .where(eq(contacts.tenantId, tenantId))
      .all();
    // Chave principal: telefone completo (digits). Isso evita a colisão tail-9
    // (dois contatos com mesmo sufixo de 9 dígitos mas DDDs diferentes).
    const byFullPhone = new Map<string, InboxContactMatchDto>();
    const byTail = new Map<string, InboxContactMatchDto>();
    for (const row of rows) {
      const match: InboxContactMatchDto = row.origin === 'Teste'
        ? { id: row.id, name: row.name, isTest: true }
        : { id: row.id, name: row.name };
      const digits = digitsOf(row.phone);
      if (digits.length >= 8 && !byFullPhone.has(digits)) byFullPhone.set(digits, match);
      const tail = lastDigits(row.phone);
      if (tail.length >= 8 && !byTail.has(tail)) byTail.set(tail, match);
    }
    return (chatId) => {
      const jidDigits = digitsOf(chatId.split('@')[0] ?? '');
      // Tenta match exato pelo telefone completo primeiro.
      if (jidDigits.length >= 8) {
        const exact = byFullPhone.get(jidDigits);
        if (exact) return exact;
      }
      // Fallback tail-9 apenas quando não há telefone completo disponível.
      return byTail.get(lastDigits(chatId.split('@')[0] ?? '')) ?? null;
    };
  }
}

function kindFromMime(mime: string): 'image' | 'video' | 'audio' | 'sticker' | 'document' {
  if (mime === 'image/webp') return 'sticker';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/') || mime === 'application/ogg') return 'audio';
  return 'document';
}
