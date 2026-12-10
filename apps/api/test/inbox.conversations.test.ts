import { NotFoundException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { encryptApiKey } from '../src/common/crypto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { channelConnections, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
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
      if (url.includes('/groups')) return new Response(JSON.stringify({ groups: [] }), { status: 200 });
      const isFirst = url.includes('/instances/one/');
      const chats = isFirst ? [chat('newest', 300), chat('oldest', 100)] : [chat('middle', 200)];
      return new Response(JSON.stringify({ chats, pagination: { limit: 2, offset: 0, total: isFirst ? 4 : 2 } }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await service.listAllConversations(owner, { limit: 1, offset: 1 });
    expect(result.conversations.map((conversation) => conversation.chatId)).toEqual(['middle']);
    expect(result.pagination).toEqual({ limit: 1, offset: 1, total: 6 });
    for (const call of fetchMock.mock.calls.filter(([input]) => String(input).includes('/chats?'))) {
      expect(String(call[0])).toContain('limit=2');
      expect(String(call[0])).toContain('offset=0');
    }
  });

  it('rejects direct access outside the actor OWN scope', async () => {
    await expect(service.listChats(seller, 'conn-1', { limit: 10, offset: 0 })).rejects.toBeInstanceOf(NotFoundException);
  });
});
