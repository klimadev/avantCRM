import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type {
  ChannelConnectionDto,
  InboxChatSummaryDto,
  InboxChatsPageDto,
  InboxContactMatchDto,
  InboxMessageDto,
  InboxMessagesPageDto,
  UserDto,
} from '@avantcrm/contracts';
import { DATABASE, type AppDatabase } from '../database/database.js';
import { channelConnections, contacts } from '../database/schema.js';
import { decryptApiKey } from '../common/crypto.js';

const BAILEYGATE_TIMEOUT_MS = 20_000;
const MAX_MEDIA_BYTES = 32 * 1024 * 1024;

type ConnectionRow = typeof channelConnections.$inferSelect;

function toConnectionDto(row: ConnectionRow): ChannelConnectionDto {
  return {
    id: row.id,
    name: row.name,
    instance: row.instance,
    baseUrl: row.baseUrl,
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
}

export interface MessagesQuery {
  limit: number;
  before?: number | undefined;
  beforeId?: string | undefined;
}

interface BaileygateErrorBody {
  error?: string;
}

@Injectable()
export class InboxService {
  constructor(@Inject(DATABASE) private readonly db: AppDatabase) {}

  listConnections(actor: UserDto): ChannelConnectionDto[] {
    return this.db
      .select()
      .from(channelConnections)
      .where(eq(channelConnections.tenantId, actor.tenantId))
      .orderBy(channelConnections.createdAt)
      .all()
      .map(toConnectionDto);
  }

  private connectionOrThrow(actor: UserDto, connectionId: string): ConnectionRow {
    const row = this.db
      .select()
      .from(channelConnections)
      .where(and(eq(channelConnections.id, connectionId), eq(channelConnections.tenantId, actor.tenantId)))
      .get();
    if (!row) throw new NotFoundException({ statusCode: 404, message: 'Conexão não encontrada' });
    return row;
  }

  private async baileygate<T>(
    conn: ConnectionRow,
    path: string,
    init?: { method?: string; body?: unknown; idempotencyKey?: string },
  ): Promise<T> {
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
    } catch {
      throw new BadGatewayException({ statusCode: 502, message: 'Baileygate indisponível. Tente novamente em instantes.' });
    }
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as BaileygateErrorBody | null;
      const upstream = body?.error ?? `Baileygate respondeu ${response.status}`;
      if (response.status === 401) {
        throw new BadGatewayException({ statusCode: 502, message: 'Credenciais da instância inválidas. Verifique a conexão em Campanhas.' });
      }
      if (response.status === 404) throw new NotFoundException({ statusCode: 404, message: upstream });
      if (response.status === 429) {
        throw new HttpException({ statusCode: 429, message: 'Limite de envios da instância atingido. Aguarde alguns minutos.' }, 429);
      }
      throw new BadGatewayException({ statusCode: 502, message: upstream });
    }
    return (await response.json()) as T;
  }

  async listChats(actor: UserDto, connectionId: string, query: ChatsQuery): Promise<InboxChatsPageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const params = new URLSearchParams({ limit: String(query.limit), offset: String(query.offset) });
    if (query.q) params.set('q', query.q);
    const [page, groupNames] = await Promise.all([
      this.baileygate<{ chats: Array<Omit<InboxChatSummaryDto, 'contact' | 'displayName' | 'isGroup'>>; pagination: InboxChatsPageDto['pagination'] }>(
        conn,
        `/v1/instances/${encodeURIComponent(conn.instance)}/chats?${params.toString()}`,
      ),
      this.groupSubjects(conn),
    ]);
    const contactsByPhone = this.contactMatcher(actor.tenantId, page.chats.map((chat) => chat.chatId));
    const chats = page.chats.map((chat) => {
      const isGroup = chat.chatId.endsWith('@g.us');
      const contact = isGroup ? null : contactsByPhone(chat.chatId);
      const displayName =
        (isGroup ? groupNames.get(chat.chatId) : undefined) ??
        contact?.name ??
        chat.lastMessage.sender?.name ??
        (isGroup ? 'Grupo' : formatPhone(chat.chatId.split('@')[0] ?? chat.chatId));
      return { ...chat, isGroup, contact, displayName };
    });
    return { chats, pagination: page.pagination };
  }

  async listMessages(actor: UserDto, connectionId: string, chatId: string, query: MessagesQuery): Promise<InboxMessagesPageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const params = new URLSearchParams({ chatId, limit: String(query.limit) });
    if (query.before !== undefined) params.set('before', String(query.before));
    if (query.beforeId) params.set('beforeId', query.beforeId);
    return this.baileygate<InboxMessagesPageDto>(conn, `/v1/instances/${encodeURIComponent(conn.instance)}/messages?${params.toString()}`);
  }

  async sendText(
    actor: UserDto,
    connectionId: string,
    chatId: string,
    input: { text: string; replyToId?: string },
  ): Promise<InboxMessageDto> {
    const conn = this.connectionOrThrow(actor, connectionId);
    const body: Record<string, unknown> = { chatId, text: input.text };
    if (input.replyToId) body.replyToId = input.replyToId;
    const { message } = await this.baileygate<{ message: InboxMessageDto }>(
      conn,
      `/v1/instances/${encodeURIComponent(conn.instance)}/messages`,
      { method: 'POST', body, idempotencyKey: crypto.randomUUID() },
    );
    return message;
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
    } catch {
      return new Map();
    }
  }

  private contactMatcher(tenantId: string, chatIds: string[]): (chatId: string) => InboxContactMatchDto | null {
    const wants = chatIds.some((id) => id.endsWith('@s.whatsapp.net'));
    if (!wants) return () => null;
    const rows = this.db
      .select({ id: contacts.id, name: contacts.name, phone: contacts.phone })
      .from(contacts)
      .where(eq(contacts.tenantId, tenantId))
      .all();
    const byTail = new Map<string, InboxContactMatchDto>();
    for (const row of rows) {
      const tail = lastDigits(row.phone);
      if (tail.length >= 8 && !byTail.has(tail)) byTail.set(tail, { id: row.id, name: row.name });
    }
    return (chatId) => byTail.get(lastDigits(chatId.split('@')[0] ?? '')) ?? null;
  }
}

function kindFromMime(mime: string): 'image' | 'video' | 'audio' | 'sticker' | 'document' {
  if (mime === 'image/webp') return 'sticker';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/') || mime === 'application/ogg') return 'audio';
  return 'document';
}
