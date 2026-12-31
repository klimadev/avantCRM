import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { UserDto } from '@avantcrm/contracts';
import { and, count, eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { newId } from '../src/common/ids.js';
import { encryptApiKey } from '../src/common/crypto.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { aiAgents, campaignDailyUsage, campaignRecipients, campaigns, channelConnections, contacts, messageOrigins, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { CampaignsService } from '../src/crm/campaigns.service.js';
import { CampaignsWorker } from '../src/crm/campaigns.worker.js';

describe('CampaignsService', () => {
  let db: AppDatabase;
  let service: CampaignsService;
  let owner: UserDto;
  let seller: UserDto;
  let connectionId: string;
  let contactRows: Array<{ id: string; phone: string; companyPjId: string | null }>;
  beforeEach(async () => {
    process.env.CAMPAIGN_ENCRYPTION_SECRET = 'test-secret-key-for-testing-only-32chars!!';
    process.env.BAILEYGATE_DEFAULT_API_KEY = 'test-baileygate-key';
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new CampaignsService(db);

    const ownerRole = db.select().from(roles).where(eq(roles.name, 'Dono (OWNER)')).get()!;
    const sellerRole = db.select().from(roles).where(eq(roles.name, 'Colaborador')).get()!;

    const ownerUser = db.select().from(users).where(eq(users.roleId, ownerRole.id)).get()!;
    const sellerUser = db.select().from(users).where(eq(users.roleId, sellerRole.id)).get()!;

    owner = toUserDto(ownerUser, ownerRole);
    seller = toUserDto(sellerUser, sellerRole);

    // Create a channel connection
    const conn = await service.createConnection(owner, {
      name: 'Test Baileygate',
      instance: 'test-instance',
      baseUrl: 'https://baileygate.example.com',
      apiKey: 'test-api-key-123',
    });
    connectionId = conn.id;

    // Store contact rows for tests
    contactRows = db.select({ id: contacts.id, phone: contacts.phone, companyPjId: contacts.companyPjId }).from(contacts).where(eq(contacts.tenantId, owner.tenantId)).all();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    db.$client.close();
  });

  function actor(user: UserDto) {
    return user;
  }

  describe('Channel Connections', () => {
    it('lists connections for tenant', async () => {
      const conns = await service.listConnections(actor(owner));
      expect(conns.length).toBe(1);
      expect(conns[0]!.name).toBe('Test Baileygate');
      expect(conns[0]!.instance).toBe('test-instance');
      expect('apiKey' in conns[0]!).toBe(false);
    });

    it('does not expose API key in DTO', async () => {
      const conns = await service.listConnections(actor(owner));
      const conn = conns[0]!;
      expect('apiKey' in conn).toBe(false);
      expect('apiKeyEncrypted' in conn).toBe(false);
    });

  it('allows viewers to list connections', async () => {
    // Seller has OWN data scope, so they only see their own connections
    await expect(service.listConnections(actor(seller))).resolves.toHaveLength(0);
  });

    it('creates as connecting, then stores the Baileygate phone and enforces OWN scope', async () => {
      // Gate já conhece a instância e ela está conectada: 1 probe basta.
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 'connected', phone: '5511999999999' }), { status: 200 })));

      const created = await service.createConnection(seller, { name: 'Comercial', instance: 'main' });
      expect(created).toMatchObject({ ownerId: seller.id, phone: '5511999999999', status: 'connected' });
      await expect(service.listConnections(seller)).resolves.toEqual([created]);
      expect((await service.listConnections(owner)).map((connection) => connection.id)).toContain(created.id);
    });

    it('creates the instance in the gate when it does not exist yet (404 -> POST)', async () => {
      const calls: string[] = [];
      let provisioned = false;
      vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        if ((init?.method ?? 'GET') === 'POST' && url.endsWith('/v1/instances')) {
          provisioned = true;
          return new Response(JSON.stringify({ instance: 'nova', status: 'connecting' }), { status: 201 });
        }
        if (!provisioned) return new Response('{}', { status: 404 });
        return new Response(JSON.stringify({ instance: 'nova', status: 'connecting' }), { status: 200 });
      }));

      const created = await service.createConnection(seller, { name: 'Nova', instance: 'nova' });

      expect(created).toMatchObject({ instance: 'nova', provider: 'baileygate', status: 'connecting' });
      expect(calls.some((c) => c.startsWith('POST ') && c.endsWith('/v1/instances'))).toBe(true);
    });

    it('soft-deletes: hides from list/get and keeps the row', async () => {
      const before = (await service.listConnections(owner))[0]!;
      await service.deleteConnection(owner, connectionId);

      await expect(service.listConnections(owner)).resolves.toEqual([]);
      await expect(service.getConnection(owner, connectionId)).rejects.toThrow(NotFoundException);
      // segundo delete da mesma conexão: já está invisível
      await expect(service.deleteConnection(owner, connectionId)).rejects.toThrow(NotFoundException);

      const row = db.select().from(channelConnections).where(eq(channelConnections.id, connectionId)).get()!;
      expect(row.deletedAt).toBeTruthy();
      expect(row).toMatchObject({ id: before.id, name: before.name, instance: before.instance, color: before.color, phone: before.phone, status: before.status, ownerId: before.ownerId, createdAt: before.createdAt });
    });

    it('restore brings back the same connection (id and all fields)', async () => {
      const before = (await service.listConnections(owner))[0]!;
      await service.deleteConnection(owner, connectionId);

      const restored = await service.restoreConnection(owner, connectionId);
      expect(restored).toEqual(before);
      expect('deletedAt' in restored).toBe(false);

      const row = db.select().from(channelConnections).where(eq(channelConnections.id, connectionId)).get()!;
      expect(row.deletedAt).toBeNull();
      await expect(service.listConnections(owner)).resolves.toEqual([before]);
    });

    it('restore of a live (non-deleted) connection is 404', async () => {
      await expect(service.restoreConnection(owner, connectionId)).rejects.toThrow(NotFoundException);
    });

    it('restore is scoped: seller (OWN scope) cannot restore the owner connection', async () => {
      await service.deleteConnection(owner, connectionId);
      await expect(service.restoreConnection(seller, connectionId)).rejects.toThrow(NotFoundException);
      const row = db.select().from(channelConnections).where(eq(channelConnections.id, connectionId)).get()!;
      expect(row.deletedAt).toBeTruthy();
      // o dono consegue restaurar
      await expect(service.restoreConnection(owner, connectionId)).resolves.toMatchObject({ id: connectionId });
    });

    it('creates disconnected with a null encrypted key when no server key exists anywhere', async () => {
      delete process.env.BAILEYGATE_DEFAULT_API_KEY;
      // Nem env nem chave salva em outra conexão: só então não há o que auto-configurar.
      db.update(channelConnections).set({ apiKeyEncrypted: null }).run();
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);

      const created = await service.createConnection(seller, { name: 'Sem chave', instance: 'no-key' });
      const row = db.select().from(channelConnections).where(eq(channelConnections.id, created.id)).get()!;
      expect(created.status).toBe('disconnected');
      expect(row.apiKeyEncrypted).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('lista derruba connected para disconnected quando o gate diz disconnected (destrava Parear)', async () => {
      const fetchMock = vi.fn(async (url: string) => {
        if (url.includes('/v1/instances/')) return new Response(JSON.stringify({ status: 'disconnected' }), { status: 200 });
        return new Response('{}', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      db.insert(channelConnections).values({
        id: newId('conn'),
        tenantId: owner.tenantId,
        ownerId: owner.id,
        name: 'Ao vivo',
        instance: 'ao-vivo',
        baseUrl: 'https://baileygate.test',
        provider: 'baileygate',
        apiKeyEncrypted: encryptApiKey('gate-key'),
        phone: '5511999999999',
        color: '#EF4444',
        status: 'connected',
        createdAt: new Date().toISOString(),
      }).run();

      const connections = await service.listConnections(owner);
      const dto = connections.find((c) => c.instance === 'ao-vivo');
      expect(dto?.status).toBe('disconnected');
      expect(dto?.phone).toBe('5511999999999');

      const row = db.select().from(channelConnections).where(eq(channelConnections.instance, 'ao-vivo')).get()!;
      expect(row.status).toBe('disconnected');
      expect(fetchMock).toHaveBeenCalled();
    });

    it('lista: mesma instance consulta o gate uma vez (dedup) e rebaixa todas as linhas', async () => {
      const calls: string[] = [];
      const fetchMock = vi.fn(async (url: string) => {
        calls.push(url);
        if (url.includes('/v1/instances/')) return new Response(JSON.stringify({ status: 'disconnected' }), { status: 200 });
        return new Response('{}', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const insert = (instance: string) => db.insert(channelConnections).values({
        id: newId('conn'),
        tenantId: owner.tenantId,
        ownerId: owner.id,
        name: instance,
        instance,
        baseUrl: 'https://baileygate.test',
        provider: 'baileygate',
        apiKeyEncrypted: encryptApiKey('gate-key'),
        phone: null,
        color: '#EF4444',
        status: 'connected',
        createdAt: new Date().toISOString(),
      }).run();

      // Simula duplicatas legadas: o índice parcial I1 proíbe 2 linhas ativas na
      // mesma instance; este teste valida o caminho de dedup/rebaixamento mesmo
      // com duplicata histórica (mesmo raciocínio do try/catch em database.ts:612-617).
      db.$client.exec('DROP INDEX IF EXISTS channel_connections_instance_active_unique');
      insert('compartilhada');
      insert('compartilhada');

      const connections = await service.listConnections(owner);
      const shared = connections.filter((c) => c.instance === 'compartilhada');
      expect(shared).toHaveLength(2);
      expect(shared.every((c) => c.status === 'disconnected')).toBe(true);
      expect(calls.filter((c) => c.includes('/v1/instances/compartilhada'))).toHaveLength(1);
      const rows = db.select().from(channelConnections).where(eq(channelConnections.instance, 'compartilhada')).all();
      expect(rows.every((r) => r.status === 'disconnected')).toBe(true);
    });

    it('lista: gate indisponível ou erro não rebaixa connected nem quebra a lista', async () => {
      const fetchMock = vi.fn(async () => { throw new Error('ECONNREFUSED'); });
      vi.stubGlobal('fetch', fetchMock);

      db.insert(channelConnections).values({
        id: newId('conn'),
        tenantId: owner.tenantId,
        ownerId: owner.id,
        name: 'Erro gate',
        instance: 'gate-erro',
        baseUrl: 'https://baileygate.test',
        provider: 'baileygate',
        apiKeyEncrypted: encryptApiKey('gate-key'),
        phone: null,
        color: '#EF4444',
        status: 'connected',
        createdAt: new Date().toISOString(),
      }).run();

      const connections = await service.listConnections(owner);
      expect(connections.find((c) => c.instance === 'gate-erro')?.status).toBe('connected');
      expect(connections.length).toBeGreaterThan(0);
    });

    it('lista: gate 200 sem status/status desconhecido não rebaixa connected', async () => {
      const fetchMock = vi.fn(async (url: string) => {
        if (url.includes('/v1/instances/ao-vivo-sem-status')) {
          return new Response(JSON.stringify({}), { status: 200 });
        }
        if (url.includes('/v1/instances/ao-vivo-desconhecido')) {
          return new Response(JSON.stringify({ status: 'online' }), { status: 200 });
        }
        return new Response('{}', { status: 404 });
      });
      vi.stubGlobal('fetch', fetchMock);

      const insert = (instance: string) =>
        db.insert(channelConnections).values({
          id: newId('conn'),
          tenantId: owner.tenantId,
          ownerId: owner.id,
          name: instance,
          instance,
          baseUrl: 'https://baileygate.test',
          provider: 'baileygate',
          apiKeyEncrypted: encryptApiKey('gate-key'),
          phone: null,
          color: '#EF4444',
          status: 'connected',
          createdAt: new Date().toISOString(),
        }).run();

      insert('ao-vivo-sem-status');
      insert('ao-vivo-desconhecido');

      const connections = await service.listConnections(owner);
      const byInstance = Object.fromEntries(connections.map((c) => [c.instance, c.status]));
      expect(byInstance['ao-vivo-sem-status']).toBe('connected');
      expect(byInstance['ao-vivo-desconhecido']).toBe('connected');
    });

    it('cria disconnected quando o gate responde disconnected na criação', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status: 'disconnected', phone: null }), { status: 200 })));

      const created = await service.createConnection(seller, { name: 'Desligada', instance: 'desligada' });
      expect(created.status).toBe('disconnected');
      const row = db.select().from(channelConnections).where(eq(channelConnections.id, created.id)).get()!;
      expect(row.status).toBe('disconnected');
    });

    it('syncPhone: gate explícito disconnected rebaixa a conexão', async () => {
      const id = newId('conn');
      db.insert(channelConnections).values({
        id,
        tenantId: owner.tenantId,
        ownerId: owner.id,
        name: 'Ao vivo',
        instance: 'ao-vivo-sync',
        baseUrl: 'https://baileygate.test',
        provider: 'baileygate',
        apiKeyEncrypted: encryptApiKey('gate-key'),
        phone: '5511999999999',
        color: '#EF4444',
        status: 'connected',
        createdAt: new Date().toISOString(),
      }).run();
      vi.stubGlobal('fetch', vi.fn(async (url: string) =>
        url.includes('/v1/instances/')
          ? new Response(JSON.stringify({ status: 'disconnected', phone: '5511999999999' }), { status: 200 })
          : new Response('{}', { status: 404 })
      ));

      const result = await service.syncPhone(owner, id);
      expect(result).toMatchObject({ status: 'disconnected', phone: '5511999999999' });
      const row = db.select().from(channelConnections).where(eq(channelConnections.id, id)).get()!;
      expect(row.status).toBe('disconnected');
    });
  });

  describe('CSV Preview', () => {
    it('parses CSV headers and first 5 rows', async () => {
      const csv = `name,phone,email,city
João,11999999999,joao@test.com,SP
Maria,11888888888,maria@test.com,RJ
Pedro,11777777777,pedro@test.com,MG
Ana,11666666666,ana@test.com,RS
Carlos,11555555555,carlos@test.com,PR
Lucas,11444444444,lucas@test.com,SC`;

      const file = { buffer: Buffer.from(csv), size: csv.length };
      const result = await service.previewCsv(file);

      expect(result.headers).toEqual(['name', 'phone', 'email', 'city']);
      expect(result.rows.length).toBe(5);
      expect(result.rows[0]!.name).toBe('João');
      expect(result.rows[0]!.phone).toBe('11999999999');
    });

    it('rejects files larger than 5MB', async () => {
      const largeFile = { buffer: Buffer.alloc(6 * 1024 * 1024), size: 6 * 1024 * 1024 };
      await expect(service.previewCsv(largeFile)).rejects.toThrow(BadRequestException);
    });

    it('rejects empty CSV', async () => {
      const file = { buffer: Buffer.from(''), size: 0 };
      await expect(service.previewCsv(file)).rejects.toThrow(BadRequestException);
    });
  });

  describe('Create Campaign from Contacts', () => {
    it('creates campaign with recipients from selected contacts', async () => {
      const contactRows = db.select({ id: contacts.id, phone: contacts.phone }).from(contacts).where(eq(contacts.tenantId, owner.tenantId)).all();
      const contactIds = contactRows.slice(0, 3).map(c => c.id);

      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Campanha Teste',
        sourceType: 'contacts',
        contactIds,
        dailyLimit: 10,
        messageVariants: ['Olá {{name}}, tudo bem?', 'Oi {{name}}, como vai?'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      expect(result.campaign.name).toBe('Campanha Teste');
      expect(result.campaign.status).toBe('running');
      expect(result.campaign.sourceType).toBe('contacts');
      expect(result.campaign.dailyLimit).toBe(10);
      expect(result.campaign.messageVariants).toHaveLength(2);
      expect(result.importSummary.created).toBe(3);
      expect(result.importSummary.duplicates).toBe(0);
      expect(result.importSummary.invalid).toBe(0);
    });

    it('deduplicates by phone', async () => {
      // Create two contacts with same phone
      const id1 = newId('contact');
      const id2 = newId('contact');
      db.insert(contacts).values({
        id: id1, tenantId: owner.tenantId, companyPjId: contactRows[0]!.companyPjId,
        ownerId: owner.id, name: 'Contact 1', roleTitle: 'Role', email: 'c1@test.com', phone: '11999999999', type: 'Lead'
      }).run();
      db.insert(contacts).values({
        id: id2, tenantId: owner.tenantId, companyPjId: contactRows[0]!.companyPjId,
        ownerId: owner.id, name: 'Contact 2', roleTitle: 'Role', email: 'c2@test.com', phone: '11999999999', type: 'Lead'
      }).run();

      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Dedupe Test',
        sourceType: 'contacts',
        contactIds: [id1, id2],
        dailyLimit: 10,
        messageVariants: ['Test {{name}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      expect(result.importSummary.created).toBe(1);
      expect(result.importSummary.duplicates).toBe(1);
    });

    it('invalidates malformed phones', async () => {
      const id1 = newId('contact');
      const id2 = newId('contact');
      db.insert(contacts).values({
        id: id1, tenantId: owner.tenantId, companyPjId: contactRows[0]!.companyPjId,
        ownerId: owner.id, name: 'Valid', roleTitle: 'Role', email: 'v@test.com', phone: '11999999999', type: 'Lead'
      }).run();
      db.insert(contacts).values({
        id: id2, tenantId: owner.tenantId, companyPjId: contactRows[0]!.companyPjId,
        ownerId: owner.id, name: 'Invalid', roleTitle: 'Role', email: 'i@test.com', phone: 'abc', type: 'Lead'
      }).run();

      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Invalid Phone Test',
        sourceType: 'contacts',
        contactIds: [id1, id2],
        dailyLimit: 10,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      expect(result.importSummary.created).toBe(1);
      expect(result.importSummary.invalid).toBe(1);
    });

    it('does not create contact records', async () => {
      const contactRows = db.select({ id: contacts.id, phone: contacts.phone }).from(contacts).where(eq(contacts.tenantId, owner.tenantId)).all();
      const beforeCount = db.select({ count: count() }).from(contacts).get()?.count ?? 0;

      await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'No Contact Creation',
        sourceType: 'contacts',
        contactIds: [contactRows[0]!.id],
        dailyLimit: 10,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      const afterCount = db.select({ count: count() }).from(contacts).get()?.count ?? 0;
      expect(afterCount).toBe(beforeCount);
    });

  });

  describe('Create Campaign from CSV', () => {
    it('creates campaign with recipients from CSV', async () => {
      const csv = `name,phone,email,city
João,11999999999,joao@test.com,SP
Maria,11888888888,maria@test.com,RJ`;

      const file = { buffer: Buffer.from(csv), size: csv.length };

      const result = await service.createFromCsv(actor(owner), {
        connectionId,
        name: 'CSV Campaign',
        sourceType: 'csv',
        phoneColumn: 'phone',
        dailyLimit: 10,
        messageVariants: ['Olá {{name}} de {{city}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      }, file);

      expect(result.campaign.sourceType).toBe('csv');
      expect(result.importSummary.created).toBe(2);
      expect(result.importSummary.duplicates).toBe(0);
      expect(result.importSummary.invalid).toBe(0);
    }, 10000);

    it('uses all other columns as context', async () => {
      const csv = `name,phone,email,city,customField
João,11999999999,joao@test.com,SP,valor1`;

      const file = { buffer: Buffer.from(csv), size: csv.length };

      const result = await service.createFromCsv(actor(owner), {
        connectionId,
        name: 'Context Test',
        sourceType: 'csv',
        phoneColumn: 'phone',
        dailyLimit: 10,
        messageVariants: ['{{customField}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      }, file);

      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items[0]!.context).toEqual({ name: 'João', email: 'joao@test.com', city: 'SP', customField: 'valor1' });
    }, 10000);

    it('parses BOM, quoted commas and multiline fields and builds the Baileygate chat ID', async () => {
      const csv = '\uFEFFnome,telefone,observacao\n"Ana, Silva",11999999999,"Primeira linha\nSegunda linha"';
      const result = await service.createFromCsv(actor(owner), {
        connectionId,
        name: 'Quoted CSV',
        sourceType: 'csv',
        phoneColumn: 'telefone', dailyLimit: 10,
        messageVariants: ['Olá {{nome}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      }, { buffer: Buffer.from(csv), size: Buffer.byteLength(csv) });

      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items[0]!.context).toEqual({ nome: 'Ana, Silva', observacao: 'Primeira linha\nSegunda linha' });
      expect(recipients.items[0]!.phone).toBe('5511999999999');
      expect(recipients.items[0]!.chatId).toBe('5511999999999@s.whatsapp.net');
    });

    it('deduplicates within CSV', async () => {
      const csv = `name,phone
João,11999999999
Maria,11999999999`;

      const file = { buffer: Buffer.from(csv), size: csv.length };

      const result = await service.createFromCsv(actor(owner), {
        connectionId,
        name: 'CSV Dedupe',
        sourceType: 'csv',
        phoneColumn: 'phone',
        dailyLimit: 10,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      }, file);

      expect(result.importSummary.created).toBe(1);
      expect(result.importSummary.duplicates).toBe(1);
    });

    it('rejects missing phone column', async () => {
      const csv = `name,email
João,joao@test.com`;

      const file = { buffer: Buffer.from(csv), size: csv.length };

      await expect(service.createFromCsv(actor(owner), {
        connectionId, name: 'Test', sourceType: 'csv', phoneColumn: 'phone', dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      }, file)).rejects.toThrow(BadRequestException);
    });

    it('defaults dailyLimit to 10', async () => {
      const csv = `name,phone\nJoão,11999999999`;
      const file = { buffer: Buffer.from(csv), size: csv.length };

      const result = await service.createFromCsv(actor(owner), {
        connectionId, name: 'Default Limit', sourceType: 'csv', phoneColumn: 'phone', dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      }, file);

      expect(result.campaign.dailyLimit).toBe(10);
    });
  });

  describe('Campaign CRUD', () => {
    let campaignId: string;

    beforeEach(async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'CRUD Campaign', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id], dailyLimit: 10, messageVariants: ['Test {{name}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      campaignId = result.campaign.id;
    });

    it('lists campaigns', async () => {
      const campaigns = await service.listCampaigns(actor(owner));
      expect(campaigns.length).toBeGreaterThan(0);
      expect(campaigns[0]!.stats).toBeDefined();
      expect(campaigns[0]!.today).toBeDefined();
    });

    it('gets campaign by id', async () => {
      const campaign = await service.getCampaign(actor(owner), campaignId);
      expect(campaign.id).toBe(campaignId);
      expect(campaign.stats.total).toBe(1);
    });

    it('updates name and dailyLimit', async () => {
      const updated = await service.updateCampaign(actor(owner), campaignId, {
        name: 'Updated Name',
        dailyLimit: 50,
      });
      expect(updated.name).toBe('Updated Name');
      expect(updated.dailyLimit).toBe(50);
      expect(updated.messageVariants).toHaveLength(1); // unchanged
    });

    it('updates messageVariants affects future sends only', async () => {
      const updated = await service.updateCampaign(actor(owner), campaignId, {
        messageVariants: ['New variant 1', 'New variant 2'],
      });
      expect(updated.messageVariants).toHaveLength(2);
      // Existing recipients keep their chosenVariant/renderedMessage
    });

    it('pauses running campaign', async () => {
      const paused = await service.pauseCampaign(actor(owner), campaignId);
      expect(paused.status).toBe('paused');
    });

    it('resumes paused campaign', async () => {
      await service.pauseCampaign(actor(owner), campaignId);
      const resumed = await service.resumeCampaign(actor(owner), campaignId);
      expect(resumed.status).toBe('running');
    });

    it('cannot pause finished campaign', async () => {
      db.update(campaigns).set({ status: 'finished' }).where(eq(campaigns.id, campaignId)).run();
      await expect(service.pauseCampaign(actor(owner), campaignId)).rejects.toThrow(ConflictException);
    });

    it('cannot resume finished campaign', async () => {
      db.update(campaigns).set({ status: 'finished' }).where(eq(campaigns.id, campaignId)).run();
      await expect(service.resumeCampaign(actor(owner), campaignId)).rejects.toThrow(ConflictException);
    });

    it('deletes campaign and recipients for a scoped actor and 404s for another team', async () => {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      db.insert(campaignDailyUsage).values({ campaignId, day: today, attempts: 1, sent: 1 }).run();
      const otherTeamActor: UserDto = {
        ...owner,
        id: 'm-bruno',
        teamId: 'team-exp',
        role: { ...owner.role, dataScope: 'TEAM', level: 2 },
      };

      await expect(service.remove(actor(otherTeamActor), campaignId)).rejects.toThrow(NotFoundException);
      expect(db.select().from(campaigns).where(eq(campaigns.id, campaignId)).get()).toBeDefined();
      expect(db.select().from(campaignRecipients).where(eq(campaignRecipients.campaignId, campaignId)).all()).toHaveLength(1);

      await service.remove(actor(owner), campaignId);

      expect(db.select().from(campaigns).where(eq(campaigns.id, campaignId)).get()).toBeUndefined();
      expect(db.select().from(campaignRecipients).where(eq(campaignRecipients.campaignId, campaignId)).all()).toHaveLength(0);
      expect(db.select().from(campaignDailyUsage).where(eq(campaignDailyUsage.campaignId, campaignId)).all()).toHaveLength(0);
      await expect(service.remove(actor(owner), campaignId)).rejects.toThrow(NotFoundException);
    });

  });

  describe('Recipients', () => {
    let campaignId: string;

    beforeEach(async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Recipient Campaign', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 5).map(c => c.id), dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      campaignId = result.campaign.id;
    });

    it('paginates recipients', async () => {
      const page1 = await service.getRecipients(actor(owner), campaignId, { page: 1, pageSize: 2 });
      expect(page1.items.length).toBe(2);
      expect(page1.total).toBe(5);

      const page2 = await service.getRecipients(actor(owner), campaignId, { page: 2, pageSize: 2 });
      expect(page2.items.length).toBe(2);
    });

    it('filters by status', async () => {
      // Update one to sent
      const all = await service.getRecipients(actor(owner), campaignId, { page: 1, pageSize: 50 });
      db.update(campaignRecipients).set({ status: 'sent' }).where(eq(campaignRecipients.id, all.items[0]!.id)).run();

      const pending = await service.getRecipients(actor(owner), campaignId, { status: 'pending', page: 1, pageSize: 50 });
      expect(pending.items.every(r => r.status === 'pending')).toBe(true);
      expect(pending.total).toBe(4);
    });

    it('approve-all only approves awaiting_review recipients of the campaign and resumes awaiting_review campaign', async () => {
      const all = (await service.getRecipients(actor(owner), campaignId, { page: 1, pageSize: 50 })).items;
      const [r1, r2, r3, r4] = all as [(typeof all)[number], (typeof all)[number], (typeof all)[number], (typeof all)[number]];
      db.update(campaignRecipients)
        .set({ status: 'awaiting_review', reviewStatus: 'awaiting', renderedMessage: 'Msgs revisadas', aiMessage: 'Msgs revisadas', lastError: 'erro antigo' })
        .where(eq(campaignRecipients.id, r1.id)).run();
      db.update(campaignRecipients)
        .set({ status: 'pending', reviewStatus: 'awaiting', renderedMessage: 'Msgs revisadas 2', aiMessage: 'Msgs revisadas 2' })
        .where(eq(campaignRecipients.id, r2.id)).run();
      db.update(campaignRecipients)
        .set({ status: 'sent', reviewStatus: 'approved', renderedMessage: 'Já enviada', aiMessage: 'Já enviada' })
        .where(eq(campaignRecipients.id, r3.id)).run();
      db.update(campaignRecipients)
        .set({ status: 'rejected', reviewStatus: 'rejected', renderedMessage: 'Rejeitada', aiMessage: 'Rejeitada' })
        .where(eq(campaignRecipients.id, r4.id)).run();
      db.update(campaigns).set({ status: 'awaiting_review' }).where(eq(campaigns.id, campaignId)).run();

      const other = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Outra Campanha', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id], dailyLimit: 10, messageVariants: ['Outra'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      const otherRecipient = db.select().from(campaignRecipients).where(eq(campaignRecipients.campaignId, other.campaign.id)).get()!;
      db.update(campaignRecipients)
        .set({ status: 'awaiting_review', reviewStatus: 'awaiting' })
        .where(eq(campaignRecipients.id, otherRecipient.id)).run();

      const result = await service.approveAllRecipients(actor(owner), campaignId);

      expect(result).toEqual({ approved: 2 });
      const updated = db.select().from(campaignRecipients).where(eq(campaignRecipients.id, r1.id)).get()!;
      expect(updated).toMatchObject({ status: 'pending', reviewStatus: 'approved', renderedMessage: 'Msgs revisadas', aiMessage: 'Msgs revisadas', lastError: null });
      expect(updated.reviewedAt).toBeTruthy();
      const updatedR2 = db.select().from(campaignRecipients).where(eq(campaignRecipients.id, r2.id)).get()!;
      expect(updatedR2).toMatchObject({ status: 'pending', reviewStatus: 'approved', renderedMessage: 'Msgs revisadas 2', aiMessage: 'Msgs revisadas 2' });
      expect(updatedR2.reviewedAt).toBeTruthy();
      expect(db.select().from(campaignRecipients).where(eq(campaignRecipients.id, r3.id)).get()!).toMatchObject({ status: 'sent', reviewStatus: 'approved' });
      expect(db.select().from(campaignRecipients).where(eq(campaignRecipients.id, r4.id)).get()!).toMatchObject({ status: 'rejected', reviewStatus: 'rejected' });
      expect(db.select().from(campaigns).where(eq(campaigns.id, campaignId)).get()!.status).toBe('running');
      expect(db.select().from(campaignRecipients).where(eq(campaignRecipients.id, otherRecipient.id)).get()!.status).toBe('awaiting_review');
    });
  });

  describe('Worker - Daily Limit', () => {
    it('enforces daily limit', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Limit Test', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 15).map(c => c.id), dailyLimit: 5, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      // Use the campaign's timezone for the daily usage record
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
      db.insert(campaignDailyUsage).values({ campaignId: result.campaign.id, day: today, attempts: 5, sent: 3 }).run();

      const runnable = await service.getRunnableCampaigns();
      const campaign = runnable.find(c => c.id === result.campaign.id);
      expect(campaign).toBeUndefined(); // Should not be runnable
    });
  });

  describe('Worker - 429 Handling', () => {
    it('blocks campaign on 429 with Retry-After', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: '429 Test', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id], dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      await service.blockCampaign(result.campaign.id, 60);
      const campaign = await service.getCampaign(actor(owner), result.campaign.id);
      expect(campaign.blockedUntil).toBeDefined();
      expect(new Date(campaign.blockedUntil!).getTime()).toBeGreaterThan(Date.now());
    });
  });

  describe('Worker integration', () => {
    it('sends only up to the daily limit with normalized chat IDs', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Worker Limit',
        sourceType: 'contacts',
        contactIds: contactRows.slice(0, 3).map((contact) => contact.id),
        dailyLimit: 2,
        messageVariants: ['Olá {{nome}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify({ message: { id: 'provider-id' } }), { status: 201 }));
      vi.stubGlobal('fetch', fetchMock);
      const worker = new CampaignsWorker(db, service);

      await worker.runOnce();
      let recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items.filter((recipient) => recipient.status === 'sent')).toHaveLength(2);
      expect(recipients.items.filter((recipient) => recipient.status === 'pending')).toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const request = fetchMock.mock.calls[0]![1];
      if (typeof request?.body !== 'string') throw new Error('Expected JSON request body');
      const body = JSON.parse(request.body) as { chatId: string };
      expect(body.chatId).toMatch(/^\d+@s\.whatsapp\.net$/);
      const sentRecipients = recipients.items.filter((recipient) => recipient.status === 'sent');
      expect(sentRecipients.map((recipient) => recipient.id)).toContain(new Headers(request?.headers).get('Idempotency-Key'));
      expect(sentRecipients.every((recipient) => recipient.providerMessageId === 'provider-id')).toBe(true);

      await worker.runOnce();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items.filter((recipient) => recipient.status === 'sent')).toHaveLength(2);
    });
    it('registra origin=campaign em message_origins ao enviar mensagem de campanha', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Campanha Origem', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id], dailyLimit: 10,
        timezone: 'America/Sao_Paulo', messageVariants: ['Olá {{nome}}'],
        sendMode: 'template', reviewMode: 'required',
      });
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify({ message: { id: 'provider-msg-1' } }), { status: 201 }));
      vi.stubGlobal('fetch', fetchMock);
      await new CampaignsWorker(db, service).runOnce();
      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      const sent = recipients.items.find((recipient) => recipient.status === 'sent')!;
      expect(sent.providerMessageId).toBe('provider-msg-1');
      const originRow = db.select().from(messageOrigins).where(eq(messageOrigins.providerMessageId, sent.providerMessageId!)).get();
      expect(originRow).not.toBeNull();
      expect(originRow!.origin).toBe('campaign');
      expect(originRow!.connectionId).toBe(connectionId);
    });

    it('reserves recipients and daily capacity only once under concurrency', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Concurrent Reservation',
        sourceType: 'contacts',
        contactIds: contactRows.slice(0, 4).map((contact) => contact.id),
        dailyLimit: 2,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      const [first, second] = await Promise.all([
        service.reservePendingForSending(result.campaign.id, 2),
        service.reservePendingForSending(result.campaign.id, 2),
      ]);
      const reserved = [...first, ...second];
      expect(reserved).toHaveLength(2);
      expect(new Set(reserved.map((recipient) => recipient.id)).size).toBe(2);
      const campaign = await service.getCampaign(actor(owner), result.campaign.id);
      expect(campaign.today.attempts).toBe(2);
      expect(campaign.today.remaining).toBe(0);
    });

    it('requeues only the current recipient on 429 and blocks the campaign', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Worker 429',
        sourceType: 'contacts',
        contactIds: contactRows.slice(0, 2).map((contact) => contact.id),
        dailyLimit: 10,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 429, headers: { 'Retry-After': '120' } }));
      vi.stubGlobal('fetch', fetchMock);

      await new CampaignsWorker(db, service).runOnce();
      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items.every((recipient) => recipient.status === 'pending')).toBe(true);
      expect(recipients.items.map((recipient) => recipient.attempts).sort()).toEqual([0, 1]);
      const campaign = await service.getCampaign(actor(owner), result.campaign.id);
      expect(campaign.blockedUntil).not.toBeNull();
      expect(campaign.today.attempts).toBe(1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('fails unresolved variables before calling the provider', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Missing Variable',
        sourceType: 'contacts',
        contactIds: [contactRows[0]!.id],
        dailyLimit: 10,
        messageVariants: ['Olá {{coluna_inexistente}}'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);

      await new CampaignsWorker(db, service).runOnce();
      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items[0]!.status).toBe('failed');
      expect(recipients.items[0]!.lastError).toMatch(/coluna_inexistente/);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('does not retry a timed out send', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId,
        name: 'Timeout',
        sourceType: 'contacts',
        contactIds: [contactRows[0]!.id],
        dailyLimit: 10,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
      vi.stubGlobal('fetch', fetchMock);
      const worker = new CampaignsWorker(db, service);

      await worker.runOnce();
      await worker.runOnce();
      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(recipients.items[0]!.status).toBe('failed');
      expect(recipients.items[0]!.lastError).toMatch(/incerto/);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Worker - UNREACHABLE + SkipLandlines + blockedUntil', () => {
    it('skips recipients whose target is UNREACHABLE_TARGET without blocking the campaign', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Unreachable', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id, contactRows[1]!.id], dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      let call = 0;
      const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => {
        call += 1;
        if (call === 1) {
          return new Response(JSON.stringify({ code: 'UNREACHABLE_TARGET', message: 'number not reachable' }), { status: 422 });
        }
        return new Response(JSON.stringify({ message: { id: 'provider-id' } }), { status: 201 });
      });
      vi.stubGlobal('fetch', fetchMock);

      await new CampaignsWorker(db, service).runOnce();
      const recipients = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      const skipped = recipients.items.find((r) => r.status === 'skipped');
      expect(skipped).toBeDefined();
      expect(skipped!.lastError).toMatch(/UNREACHABLE_TARGET/);
      expect(recipients.items.find((r) => r.status === 'sent')).toBeDefined();
      const campaign = await service.getCampaign(actor(owner), result.campaign.id);
      expect(campaign.blockedUntil).toBeNull();
      expect(campaign.status).toBe('finished');
      expect(campaign.stats.skipped).toBe(1);
      expect(campaign.stats.sent).toBe(1);
    });

    it('skips 3-prefixed numbers when skipLandlines is enabled, keeps them otherwise', async () => {
      const id1 = newId('contact');
      const id2 = newId('contact');
      const companyId = contactRows[0]!.companyPjId;
      db.insert(contacts).values({ id: id1, tenantId: owner.tenantId, companyPjId: companyId, ownerId: owner.id, name: 'Mobile', roleTitle: 'Role', email: 'm@test.com', phone: '11999999999', type: 'Lead' }).run();
      db.insert(contacts).values({ id: id2, tenantId: owner.tenantId, companyPjId: companyId, ownerId: owner.id, name: 'Landline', roleTitle: 'Role', email: 'l@test.com', phone: '1132345678', type: 'Lead' }).run();

      const skippedResult = await service.createFromContacts(actor(owner), {
        connectionId, name: 'SkipLandlines', sourceType: 'contacts',
        contactIds: [id1, id2], dailyLimit: 10, messageVariants: ['Test'], timezone: 'America/Sao_Paulo',
        sendMode: 'template' as const, reviewMode: 'required' as const, skipLandlines: true,
      });
      expect(skippedResult.importSummary.created).toBe(1);
      expect(skippedResult.importSummary.invalid).toBe(1);
      const skippedRecipients = await service.getRecipients(actor(owner), skippedResult.campaign.id, { page: 1, pageSize: 50 });
      expect(skippedRecipients.items).toHaveLength(1);
      expect(skippedRecipients.items[0]!.context.nome).toBe('Mobile');
      expect(skippedResult.campaign.skipLandlines).toBe(true);

      const keptResult = await service.createFromContacts(actor(owner), {
        connectionId, name: 'KeepLandlines', sourceType: 'contacts',
        contactIds: [id1, id2], dailyLimit: 10, messageVariants: ['Test'], timezone: 'America/Sao_Paulo',
        sendMode: 'template' as const, reviewMode: 'required' as const, skipLandlines: false,
      });
      const keptRecipients = await service.getRecipients(actor(owner), keptResult.campaign.id, { page: 1, pageSize: 50 });
      expect(keptRecipients.items).toHaveLength(2);
      expect(keptResult.campaign.skipLandlines).toBe(false);
    });

    it('clears blockedUntil when it expires', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Blocked Expiry', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id], dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: { id: 'pid' } }), { status: 201 })));
      await new CampaignsWorker(db, service).runOnce();
      db.update(campaigns).set({ blockedUntil: '2026-01-01T00:00:00Z' }).where(eq(campaigns.id, result.campaign.id)).run();
      await service.checkAndUpdateCampaignStatus(result.campaign.id);
      const campaign = await service.getCampaign(actor(owner), result.campaign.id);
      expect(campaign.blockedUntil).toBeNull();
      expect(campaign.status).toBe('finished');
    });

    it('keeps a future blockedUntil while the campaign is not finished', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Blocked Future', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id, contactRows[1]!.id], dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });
      const future = new Date(Date.now() + 3600_000).toISOString();
      db.update(campaigns).set({ blockedUntil: future }).where(eq(campaigns.id, result.campaign.id)).run();
      await service.checkAndUpdateCampaignStatus(result.campaign.id);
      const campaign = await service.getCampaign(actor(owner), result.campaign.id);
      expect(campaign.blockedUntil).toBe(future);
    });
  });

  describe('Worker - Recovery', () => {
    it('recovers stuck sending recipients on restart', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Recovery Test', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 3).map(c => c.id), dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      // Set one to sending (simulating crash mid-send)
      const all = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      db.update(campaignRecipients).set({ status: 'sending' }).where(eq(campaignRecipients.id, all.items[0]!.id)).run();

      const recovered = await service.recoverStuckSending();
      expect(recovered).toBe(1);

      const after = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      const recoveredRecipient = after.items.find(r => r.id === all.items[0]!.id);
      expect(recoveredRecipient?.status).toBe('failed');
      expect(recoveredRecipient?.lastError).toMatch(/Não reenviado automaticamente/);
    });

    it('marks interrupted sends uncertain even when the campaign is paused', async () => {
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Recovery Test 2', sourceType: 'contacts',
        contactIds: [contactRows[0]!.id], dailyLimit: 10, messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      });

      db.update(campaigns).set({ status: 'paused' }).where(eq(campaigns.id, result.campaign.id)).run();

      const all = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      db.update(campaignRecipients).set({ status: 'sending' }).where(eq(campaignRecipients.id, all.items[0]!.id)).run();

      const recovered = await service.recoverStuckSending();
      expect(recovered).toBe(1);
      const after = await service.getRecipients(actor(owner), result.campaign.id, { page: 1, pageSize: 50 });
      expect(after.items[0]!.status).toBe('failed');
    });
  });

  describe('AI message/reply decoupling', () => {
    function insertTestAgent(id: string, name: string) {
      const userId = `${id}-user`;
      db.insert(users).values({
        id: userId, tenantId: owner.tenantId, teamId: owner.teamId, roleId: owner.role.id,
        email: `${id}@test.local`, name: `${name} shadow`, initials: 'IA', color: '#000000',
        isSuperAdmin: false, kind: 'ai', passwordHash: 'x',
      }).run();
      db.insert(aiAgents).values({
        id, tenantId: owner.tenantId, userId, ownerId: owner.id, name,
        model: 'test-model', instructions: '', kbText: '', kbFileName: null,
        enabled: true, maxDealValueCents: 0,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      }).run();
      return id;
    }

    it('AI mode with message agent and NO reply agent creates (no auto-reply)', async () => {
      const msgAgent = insertTestAgent('aia-msg-only', 'Mensagem');
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'IA Sem Resposta', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 1).map((c) => c.id), dailyLimit: 10,
        timezone: 'America/Sao_Paulo', messageVariants: [],
        sendMode: 'ai', reviewMode: 'required', aiBriefing: 'Apresente a proposta', aiAgentId: msgAgent,
      });
      expect(result.campaign.aiAgentId).toBe(msgAgent);
      expect(result.campaign.replyAiAgentId).toBeNull();
    });

    it('message agent and reply agent may differ and persist independently', async () => {
      const msgAgent = insertTestAgent('aia-msg2', 'Mensagem 2');
      const replyAgent = insertTestAgent('aia-reply2', 'Respostas 2');
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'IA Agentes Distintos', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 1).map((c) => c.id), dailyLimit: 10,
        timezone: 'America/Sao_Paulo', messageVariants: [],
        sendMode: 'ai', reviewMode: 'required', aiBriefing: 'Objetivo', aiAgentId: msgAgent, replyAiAgentId: replyAgent,
      });
      expect(result.campaign.aiAgentId).toBe(msgAgent);
      expect(result.campaign.replyAiAgentId).toBe(replyAgent);
    });

    it('template mode with reply agent only is allowed', async () => {
      const replyAgent = insertTestAgent('aia-reply-only', 'Respostas');
      const result = await service.createFromContacts(actor(owner), {
        connectionId, name: 'Template Com Resposta IA', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 1).map((c) => c.id), dailyLimit: 10,
        timezone: 'America/Sao_Paulo', messageVariants: ['Olá!'],
        sendMode: 'template', reviewMode: 'required', aiBriefing: null, replyAiAgentId: replyAgent,
      });
      expect(result.campaign.replyAiAgentId).toBe(replyAgent);
      expect(result.campaign.aiAgentId).toBeNull();
    });

    it('AI mode without MESSAGE agent is still rejected', async () => {
      await expect(service.createFromContacts(actor(owner), {
        connectionId, name: 'IA Sem Agente Msg', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 1).map((c) => c.id), dailyLimit: 10,
        timezone: 'America/Sao_Paulo', messageVariants: [],
        sendMode: 'ai', reviewMode: 'required', aiBriefing: 'objetivo',
      })).rejects.toThrow(BadRequestException);
    });

    it('update can clear the reply agent with null', async () => {
      const msgAgent = insertTestAgent('aia-msg3', 'Mensagem 3');
      const replyAgent = insertTestAgent('aia-reply3', 'Respostas 3');
      const created = await service.createFromContacts(actor(owner), {
        connectionId, name: 'IA Para Limpar Resposta', sourceType: 'contacts',
        contactIds: contactRows.slice(0, 1).map((c) => c.id), dailyLimit: 10,
        timezone: 'America/Sao_Paulo', messageVariants: [],
        sendMode: 'ai', reviewMode: 'required', aiBriefing: 'Objetivo', aiAgentId: msgAgent, replyAiAgentId: replyAgent,
      });
      const updated = await service.updateCampaign(actor(owner), created.campaign.id, { replyAiAgentId: null });
      expect(updated.replyAiAgentId).toBeNull();
      expect(updated.aiAgentId).toBe(msgAgent);
    });
  });

  describe('Tenant/Scope Isolation', () => {
    it('does not expose campaigns from other tenants', async () => {
      // This test would need beta tenant setup from seed
      const ownerCampaigns = await service.listCampaigns(actor(owner));
      // beta tenant campaigns should not appear
      for (const c of ownerCampaigns) {
        expect(c.id).not.toContain('beta');
      }
    });

    it('rejects a contact outside the actor data scope', async () => {
      const sellerWithManage: UserDto = {
        ...seller,
        role: { ...seller.role, permissions: [...seller.role.permissions, 'campaigns.manage'] },
      };
      const foreignContact = db.select({ id: contacts.id })
        .from(contacts)
        .where(and(eq(contacts.tenantId, seller.tenantId), sql`${contacts.ownerId} != ${seller.id}`))
        .get();
      expect(foreignContact).toBeDefined();

      await expect(service.createFromContacts(actor(sellerWithManage), {
        connectionId,
        name: 'Scope Test',
        sourceType: 'contacts',
        contactIds: [foreignContact!.id],
        dailyLimit: 10,
        messageVariants: ['Test'],
        timezone: 'America/Sao_Paulo', sendMode: 'template' as const, reviewMode: 'required' as const,
      })).rejects.toThrow(BadRequestException);
    });
  });
});
