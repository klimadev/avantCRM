import { NotFoundException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { encryptApiKey } from '../src/common/crypto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { aiChatState, channelConnections, contacts, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { CampaignsService } from '../src/crm/campaigns.service.js';
import { InboxService } from '../src/inbox/inbox.service.js';

function chat(chatId: string, timestamp: number) {
  return {
    chatId,
    totalMessages: 1,
    lastMessage: {
      id: `message-${chatId}`, instance: 'main', chatId, sender: { id: 'contact' },
      fromMe: false, type: 'text' as const, text: chatId, timestamp, status: 'delivered' as const,
    },
  };
}

describe('InboxService unified conversations', () => {
  let db: AppDatabase;
  let service: InboxService;
  let owner: UserDto;
  let seller: UserDto;

  beforeEach(async () => {
    process.env.CAMPAIGN_ENCRYPTION_SECRET = 'test-secret-key-for-testing-only-32chars!!';
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new InboxService(db);
    const ownerRole = db.select().from(roles).where(eq(roles.name, 'Dono (OWNER)')).get()!;
    const sellerRole = db.select().from(roles).where(eq(roles.name, 'Colaborador')).get()!;
    owner = toUserDto(db.select().from(users).where(eq(users.roleId, ownerRole.id)).get()!, ownerRole);
    seller = toUserDto(db.select().from(users).where(eq(users.roleId, sellerRole.id)).get()!, sellerRole);

    db.insert(channelConnections).values([
      { id: 'conn-1', tenantId: owner.tenantId, ownerId: owner.id, name: 'Um', instance: 'one', baseUrl: 'https://baileygate.test', apiKeyEncrypted: encryptApiKey('key'), phone: null, color: '#2563EB', status: 'connected', createdAt: '2025-01-01' },
      { id: 'conn-2', tenantId: owner.tenantId, ownerId: owner.id, name: 'Dois', instance: 'two', baseUrl: 'https://baileygate.test', apiKeyEncrypted: encryptApiKey('key'), phone: null, color: '#EF4444', status: 'connected', createdAt: '2025-01-02' },
    ]).run();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    db.$client.close();
  });

  it('merges before paginating and sums provider totals', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/sync')) return new Response(JSON.stringify({ sync: { state: 'synced', progress: 100 } }), { status: 200 });
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      const isFirst = url.includes('/instances/one/');
      const chats = isFirst
        ? [chat('5511000000003@s.whatsapp.net', 300), chat('5511000000001@s.whatsapp.net', 100), chat('120363@g.us', 400), chat('120363@newsletter', 350)]
        : [chat('5511000000002@s.whatsapp.net', 200)];
      return new Response(JSON.stringify({ chats, pagination: { limit: 2, offset: 0, total: isFirst ? 4 : 2 } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.listAllConversations(owner, { limit: 1, offset: 1 });
    expect(result.conversations.map((conversation) => conversation.chatId)).toEqual(['5511000000003@s.whatsapp.net']);
    // total = tamanho do conjunto ordenado carregado (fetchLimit=2 de cada conexão → 4), não a soma das páginas brutas do gate.
    expect(result.pagination).toEqual({ limit: 1, offset: 1, total: 4 });
    expect(result.syncByConnection?.['conn-1']).toEqual({ state: 'synced', progress: 100 });
    for (const call of fetchMock.mock.calls.filter(([input]) => String(input).includes('/chats?'))) {
      expect(String(call[0])).toContain('limit=2');
      expect(String(call[0])).toContain('offset=0');
    }
  });

  it('propagates gate enrichment (name, resolved phone, avatar) and matches CRM contact by resolved phone', async () => {
    const lidChat = {
      chatId: '72992985993261@lid',
      totalMessages: 3,
      name: 'Maria Silva',
      avatarUrl: 'https://pps.whatsapp.net/avatar.jpg',
      resolvedPhone: '5572992985993261@s.whatsapp.net',
      lastMessage: {
        id: 'm1', instance: 'one', chatId: '72992985993261@lid',
        sender: { id: '72992985993261@lid', name: 'Maria Silva' },
        fromMe: false, type: 'text' as const, text: 'oi', timestamp: 500, status: 'delivered' as const,
      },
    };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/sync')) return new Response(JSON.stringify({ sync: { state: 'syncing', progress: 42, messagesCount: 900 } }), { status: 200 });
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      return new Response(JSON.stringify({ chats: [lidChat], pagination: { limit: 30, offset: 0, total: 1 } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    db.insert(contacts).values({
      id: 'crm-1', tenantId: owner.tenantId, ownerId: owner.id, name: 'Maria CRM',
      roleTitle: '', email: '', phone: '5572992985993261', type: 'Lead',
    }).run();

    const result = await service.listAllConversations(owner, { limit: 30, offset: 0 });
    const [conversation] = result.conversations;
    expect(conversation?.displayName).toBe('Maria CRM');
    expect(conversation?.whatsappName).toBe('Maria Silva');
    expect(conversation?.resolvedPhone).toBe('5572992985993261');
    expect(conversation?.avatarUrl).toBe('https://pps.whatsapp.net/avatar.jpg');
    expect(result.syncByConnection?.['conn-1']?.state).toBe('syncing');
  });

  it('includes groups with subject and per-chat unread count, but not newsletters', async () => {
    const group = { ...chat('120363@g.us', 400), unreadCount: 2 };
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/sync')) return new Response(JSON.stringify({ sync: { state: 'synced' } }), { status: 200 });
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [{ jid: '120363@g.us', subject: 'Clientes VIP' }] }), { status: 200 });
      const chats = url.includes('/instances/one/') ? [group, chat('120363@newsletter', 350)] : [];
      return new Response(JSON.stringify({ chats, pagination: { limit: 30, offset: 0, total: chats.length } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.listAllConversations(owner, { limit: 30, offset: 0 });
    expect(result.conversations).toHaveLength(1);
    expect(result.conversations[0]).toMatchObject({ chatId: '120363@g.us', displayName: 'Clientes VIP', isGroup: true, unreadCount: 2, contact: null });
  });

  it('rejects direct access outside the actor OWN scope', async () => {
    await expect(service.listChats(seller, 'conn-1', { limit: 10, offset: 0 })).rejects.toBeInstanceOf(NotFoundException);
  });
  it('isola conversas por connectionId (filtro de canal não mistura outras instâncias)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/sync')) return new Response(JSON.stringify({ sync: { state: 'synced', progress: 100 } }), { status: 200 });
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      const isConn1 = url.includes('/instances/one/');
      const chats = isConn1
        ? [chat('5511000000001@s.whatsapp.net', 100)]
        : [chat('5511000000002@s.whatsapp.net', 200)];
      return new Response(JSON.stringify({ chats, pagination: { limit: 30, offset: 0, total: 1 } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.listAllConversations(owner, { limit: 30, offset: 0, connectionId: 'conn-1' });
    expect(result.conversations).toHaveLength(1);
    expect(result.conversations[0]!.chatId).toBe('5511000000001@s.whatsapp.net');
    expect(result.conversations[0]!.connectionId).toBe('conn-1');
    // Apenas a instância solicitada foi consultada (durante o deep-link de canal).
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/instances/one/'))).toBe(true);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/instances/two/'))).toBe(false);
  });

  it('contactMatcher não colide contatos com mesmo tail-9 e DDD diferente', () => {
    db.insert(contacts).values([
      { id: 'c-11', tenantId: owner.tenantId, ownerId: owner.id, name: 'João SP', roleTitle: '', email: '', phone: '5511999999999', type: 'Lead' },
      { id: 'c-12', tenantId: owner.tenantId, ownerId: owner.id, name: 'Maria RJ', roleTitle: '', email: '', phone: '5521999999999', type: 'Lead' },
    ]).run();
    const match = service.contactMatcher(owner.tenantId, ['5511999999999@s.whatsapp.net', '5521999999999@s.whatsapp.net']);
    expect(match('5511999999999@s.whatsapp.net')).toMatchObject({ id: 'c-11', name: 'João SP' });
    expect(match('5521999999999@s.whatsapp.net')).toMatchObject({ id: 'c-12', name: 'Maria RJ' });
    expect(match('5511999999999@s.whatsapp.net')).not.toMatchObject({ id: 'c-12' });
  });
  it('troca rápida entre contatos não mistura mensagens (listMessages estrito por connectionId + chatId)', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/sync')) return new Response(JSON.stringify({ sync: { state: 'synced', progress: 100 } }), { status: 200 });
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      const isConn1 = url.includes('/instances/one/');
      const isConn2 = url.includes('/instances/two/');
      // Cada conexão retorna chats próprios com o mesmo chatId (mesmo contato, canais diferentes).
      const chats = isConn1
        ? [chat('5511999999999@s.whatsapp.net', 100)]
        : isConn2
          ? [chat('5511999999999@s.whatsapp.net', 200)]
          : [];
      return new Response(JSON.stringify({ chats, pagination: { limit: 30, offset: 0, total: 1 } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    // Carrega lista apenas da conn-1.
    const byConn1 = await service.listAllConversations(owner, { limit: 30, offset: 0, connectionId: 'conn-1' });
    expect(byConn1.conversations).toHaveLength(1);
    expect(byConn1.conversations[0]!.connectionId).toBe('conn-1');
    expect(byConn1.conversations[0]!.chatId).toBe('5511999999999@s.whatsapp.net');

    // Troca rápida para conn-2 — não deve conter chats da conn-1.
    const byConn2 = await service.listAllConversations(owner, { limit: 30, offset: 0, connectionId: 'conn-2' });
    expect(byConn2.conversations).toHaveLength(1);
    expect(byConn2.conversations[0]!.connectionId).toBe('conn-2');
    expect(byConn2.conversations[0]!.chatId).toBe('5511999999999@s.whatsapp.net');

    // Nunca houve consulta cruzada: conn-1 não consultou instância two e vice-versa.
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/instances/one/') && String(input).includes('/instances/two/'))).toBe(false);
  });

  it('listMessages não retorna mensagens de outra conexão para o mesmo chatId', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/v1/instances/one/messages')) {
        return new Response(JSON.stringify({ messages: [chat('5511999999999@s.whatsapp.net', 100)] }), { status: 200 });
      }
      if (url.includes('/v1/instances/two/messages')) {
        return new Response(JSON.stringify({ messages: [chat('5511999999999@s.whatsapp.net', 200)] }), { status: 200 });
      }
      return new Response(JSON.stringify({ messages: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const m1 = await service.listMessages(owner, 'conn-1', '5511999999999@s.whatsapp.net', { limit: 30 });
    const m2 = await service.listMessages(owner, 'conn-2', '5511999999999@s.whatsapp.net', { limit: 30 });

    expect(m1.messages).toHaveLength(1);
    expect(m1.messages[0]?.chatId).toBe('5511999999999@s.whatsapp.net');
    expect(m2.messages).toHaveLength(1);
    expect(m2.messages[0]?.chatId).toBe('5511999999999@s.whatsapp.net');
    // Cada conexão consultou apenas sua própria instância.
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/v1/instances/one/') && String(input).includes('/v1/instances/two/'))).toBe(false);
  });

  it('conversa de teste da IA aparece na lista unificada (isTest) e some no filtro por outro canal', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/sync')) return new Response(JSON.stringify({ sync: { state: 'synced', progress: 100 } }), { status: 200 });
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      return new Response(JSON.stringify({ chats: [], pagination: { limit: 30, offset: 0, total: 0 } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    db.insert(contacts).values({
      id: 'test-c1', tenantId: owner.tenantId, ownerId: owner.id, name: 'Maria Teste',
      roleTitle: 'Cliente de teste', email: '', phone: '550000123456', type: 'Lead', origin: 'Teste',
    }).run();
    db.insert(channelConnections).values({
      id: 'conn-test', tenantId: owner.tenantId, ownerId: owner.id, name: 'Teste de IA', instance: 'ai-test',
      provider: 'baileygate', baseUrl: '', apiKeyEncrypted: null, phone: null, color: '#7C3AED', status: 'disconnected', createdAt: '2025-01-03',
    }).run();
    db.insert(aiChatState).values({
      id: 'acs-test', tenantId: owner.tenantId, connectionId: 'conn-test', chatId: '550000123456@s.whatsapp.net',
      contactId: 'test-c1', agentId: null, mode: 'ai', handoffReason: null,
      lastSeenProviderMsgId: null, lastIncomingAt: null,
      createdAt: '2025-01-03T00:00:00.000Z', updatedAt: '2025-01-03T00:00:00.000Z',
    }).run();

    const result = await service.listAllConversations(owner, { limit: 30, offset: 0 });
    expect(result.pagination.total).toBe(1);
    expect(result.conversations).toHaveLength(1);
    expect(result.conversations[0]).toMatchObject({
      chatId: '550000123456@s.whatsapp.net',
      connectionId: 'conn-test',
      displayName: 'Maria Teste',
      contact: { id: 'test-c1', name: 'Maria Teste', isTest: true },
      isTest: true,
      testAgentId: null,
    });
    expect(result.conversations[0]?.lastMessage.id).toBe('ai-test:acs-test');

    // Filtro por canal real esconde a conversa de teste (isolamento por conexão).
    const filtered = await service.listAllConversations(owner, { limit: 30, offset: 0, connectionId: 'conn-1' });
    expect(filtered.conversations.some((c) => c.isTest)).toBe(false);

    // A conexão sintética não aparece nas listas de canais (inbox nem conexões/campanhas).
    expect(service.listConnections(owner).map((c) => c.id)).not.toContain('conn-test');
    expect(service.listConnections(owner).map((c) => c.id)).toEqual(expect.arrayContaining(['conn-1', 'conn-2']));
    const campaignConns = await new CampaignsService(db).listConnections(owner);
    expect(campaignConns.map((c) => c.id)).not.toContain('conn-test');
  });
});
