import type { UserDto } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { newId } from '../src/common/ids.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { aiAgents, campaigns, campaignRecipients, contacts, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { CampaignsService } from '../src/crm/campaigns.service.js';

describe('CampaignsService - generate-bulk + funnel metrics', () => {
  let db: AppDatabase;
  let service: CampaignsService;
  let owner: UserDto;
  let connectionId: string;
  let contactIds: string[];

  beforeEach(async () => {
    process.env.CAMPAIGN_ENCRYPTION_SECRET = 'test-secret-key-for-testing-only-32chars!!';
    process.env.BAILEYGATE_DEFAULT_API_KEY = 'test-baileygate-key';
    db = createDatabase(':memory:');
    await seedDatabase(db);
    service = new CampaignsService(db);

    const ownerRole = db.select().from(roles).where(eq(roles.name, 'Dono (OWNER)')).get()!;
    const ownerUser = db.select().from(users).where(eq(users.roleId, ownerRole.id)).get()!;
    owner = toUserDto(ownerUser, ownerRole);

    const conn = await service.createConnection(owner, {
      name: 'Test Baileygate',
      instance: 'test-instance',
      baseUrl: 'https://baileygate.example.com',
      apiKey: 'test-api-key-123',
    });
    connectionId = conn.id;

    contactIds = db
      .select({ id: contacts.id })
      .from(contacts)
      .where(eq(contacts.tenantId, owner.tenantId))
      .all()
      .map((r) => r.id);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    db.$client.close();
  });

  function insertAiAgent(tenantId: string, userId: string) {
    const id = newId('aiag');
    db.insert(aiAgents).values({
      id,
      tenantId,
      userId,
      ownerId: userId,
      name: 'Test Agent',
      model: 'test-model',
      instructions: '',
      kbText: '',
      kbFileName: null,
      enabled: true,
      maxDealValueCents: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }).run();
    return id;
  }

  function createAICampaign(actor: UserDto, aiAgentId: string, contactIds: string[], reviewMode: 'required' | 'auto') {
    return service.createFromContacts(actor, {
      connectionId,
      name: 'Campanha IA Bulk',
      sourceType: 'contacts',
      contactIds,
      dailyLimit: 10,
      timezone: 'America/Sao_Paulo',
      messageVariants: [],
      sendMode: 'ai',
      reviewMode,
      aiBriefing: 'Envie uma mensagem de boas-vindas.',
      aiAgentId,
    });
  }

  function setAiClient() {
    (service as unknown as { aiClient: unknown }).aiClient = {
      create: async () => ({ choices: [{ message: { content: 'Mensagem gerada' } }] }),
    };
  }

  function recipientStates(campaignId: string) {
    return db
      .select({ id: campaignRecipients.id, status: campaignRecipients.status, reviewStatus: campaignRecipients.reviewStatus, aiMessage: campaignRecipients.aiMessage, renderedMessage: campaignRecipients.renderedMessage })
      .from(campaignRecipients)
      .where(eq(campaignRecipients.campaignId, campaignId))
      .all();
  }

  describe('generate-bulk scope pending', () => {
    it('generates N pending recipients, does not touch approved ones', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      setAiClient();
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 3), 'auto');
      const campaignId = result.campaign.id;

      // Mark one recipient as already approved — must not be regenerated
      const recipientsBefore = recipientStates(campaignId);
      const approvedId = recipientsBefore[0]!.id;
      db.update(campaignRecipients)
        .set({ reviewStatus: 'approved', aiMessage: 'Mensagem aprovada manualmente', renderedMessage: 'Mensagem aprovada manualmente' })
        .where(eq(campaignRecipients.id, approvedId))
        .run();

      const bulk = await service.generateBulkRecipientMessages(owner, campaignId, { scope: 'pending', aiAgentId });

      expect(bulk.total).toBe(2);
      expect(bulk.queued).toBe(2);
      expect(bulk.generated).toBe(2);
      expect(bulk.failed).toBe(0);
      expect(bulk.skipped).toBe(0);
      expect(bulk.aborted).toBe(false);
      expect(bulk.results).toHaveLength(2);
      expect(bulk.results.every((r) => r.ok)).toBe(true);

      const after = recipientStates(campaignId);
      const approvedAfter = after.find((r) => r.id === approvedId)!;
      // Approved recipient untouched: still has manual message
      expect(approvedAfter.aiMessage).toBe('Mensagem aprovada manualmente');
      expect(approvedAfter.reviewStatus).toBe('approved');

      // The other two now have generated messages and pending status (reviewMode auto)
      const generated = after.filter((r) => r.id !== approvedId);
      expect(generated.length).toBe(2);
      expect(generated.every((r) => r.aiMessage === 'Mensagem gerada')).toBe(true);
      expect(generated.every((r) => r.reviewStatus === 'approved' && r.status === 'pending')).toBe(true);
    });

    it('reviewMode required puts recipients into awaiting_review', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      setAiClient();
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'required');
      const campaignId = result.campaign.id;

      const bulk = await service.generateBulkRecipientMessages(owner, campaignId, { scope: 'pending', aiAgentId });

      expect(bulk.generated).toBe(2);
      expect(bulk.failed).toBe(0);

      const after = recipientStates(campaignId);
      expect(after.every((r) => r.aiMessage === 'Mensagem gerada')).toBe(true);
      expect(after.every((r) => r.reviewStatus === 'awaiting' && r.status === 'awaiting_review')).toBe(true);
    });
  });

  describe('generate-bulk scope all', () => {
    it('regenerates pending + failed + awaiting_review non-approved, skips approved/sent', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      setAiClient();
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 5), 'auto');
      const campaignId = result.campaign.id;

      const before = recipientStates(campaignId);
      // Seeding states directly via DB updates
      db.update(campaignRecipients).set({ status: 'failed' }).where(eq(campaignRecipients.id, before[1]!.id)).run();
      db.update(campaignRecipients).set({ status: 'awaiting_review', reviewStatus: 'awaiting' }).where(eq(campaignRecipients.id, before[2]!.id)).run();
      db.update(campaignRecipients).set({ reviewStatus: 'approved', status: 'pending', aiMessage: 'aprovado' }).where(eq(campaignRecipients.id, before[3]!.id)).run();
      db.update(campaignRecipients).set({ status: 'sent' }).where(eq(campaignRecipients.id, before[4]!.id)).run();

      const bulk = await service.generateBulkRecipientMessages(owner, campaignId, { scope: 'all', aiAgentId });

      expect(bulk.total).toBe(3); // pending(0) + failed(1) + awaiting_review(2)
      expect(bulk.queued).toBe(3);
      expect(bulk.generated).toBe(3);
      expect(bulk.failed).toBe(0);
      expect(bulk.skipped).toBe(0);
      expect(bulk.results).toHaveLength(3);
      expect(bulk.results.every((r) => r.ok)).toBe(true);

      const after = recipientStates(campaignId);
      // Index 0 was pending -> regenerated
      expect(after.find((r) => r.id === before[0]!.id)!.aiMessage).toBe('Mensagem gerada');
      // Index 1 was failed -> regenerated
      expect(after.find((r) => r.id === before[1]!.id)!.aiMessage).toBe('Mensagem gerada');
      // Index 2 was awaiting_review -> regenerated
      expect(after.find((r) => r.id === before[2]!.id)!.aiMessage).toBe('Mensagem gerada');
      // Index 3 was approved -> NOT touched
      expect(after.find((r) => r.id === before[3]!.id)!.aiMessage).toBe('aprovado');
      expect(after.find((r) => r.id === before[3]!.id)!.reviewStatus).toBe('approved');
      // Index 4 was sent -> NOT touched
      expect(after.find((r) => r.id === before[4]!.id)!.status).toBe('sent');
    });
  });

  describe('generateRecipientMessage (unit)', () => {
    it('persists aiMessage and renderedMessage', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      setAiClient();
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 1), 'auto');
      const campaignId = result.campaign.id;
      const recipients = recipientStates(campaignId);
      const recipientId = recipients[0]!.id;

      const dto = await service.generateRecipientMessage(owner, campaignId, recipientId, aiAgentId);

      expect(dto.aiMessage).toBe('Mensagem gerada');
      expect(dto.renderedMessage).toBe('Mensagem gerada');

      const row = recipientStates(campaignId).find((r) => r.id === recipientId)!;
      expect(row.aiMessage).toBe('Mensagem gerada');
      expect(row.renderedMessage).toBe('Mensagem gerada');
    });
  });

  describe('getFunnelMetrics cumulative', () => {
    it('returns cumulative counts and real rates', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 6), 'auto');
      const campaignId = result.campaign.id;

      // Seed delivery events directly into recipient statuses
      const rows = recipientStates(campaignId);
      db.update(campaignRecipients).set({ status: 'sent' }).where(eq(campaignRecipients.id, rows[0]!.id)).run();
      db.update(campaignRecipients).set({ status: 'sent' }).where(eq(campaignRecipients.id, rows[1]!.id)).run();
      db.update(campaignRecipients).set({ status: 'delivered' }).where(eq(campaignRecipients.id, rows[2]!.id)).run();
      db.update(campaignRecipients).set({ status: 'viewed' }).where(eq(campaignRecipients.id, rows[3]!.id)).run();
      db.update(campaignRecipients).set({ status: 'replied' }).where(eq(campaignRecipients.id, rows[4]!.id)).run();
      db.update(campaignRecipients).set({ status: 'awaiting_review', reviewStatus: 'awaiting' }).where(eq(campaignRecipients.id, rows[5]!.id)).run();

      const metrics = await service.getFunnelMetrics(owner, campaignId);

      expect(metrics.reviewTotal).toBe(1);
      expect(metrics.sentTotal).toBe(5);
      expect(metrics.deliveredTotal).toBe(3);
      expect(metrics.viewedTotal).toBe(2);
      expect(metrics.repliedTotal).toBe(1);
      expect(metrics.deliveryRate).toBe(3 / 5);
      expect(metrics.viewRate).toBe(2 / 3);
      expect(metrics.responseRate).toBe(1 / 5);
    });

    it('rates are null when there are zero sends', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'auto');
      const campaignId = result.campaign.id;

      // No sent/delivered/viewed/replied rows — only pending
      const metrics = await service.getFunnelMetrics(owner, campaignId);

      expect(metrics.sentTotal).toBe(0);
      expect(metrics.deliveryRate).toBeNull();
      expect(metrics.viewRate).toBeNull();
      expect(metrics.responseRate).toBeNull();
    });
  });
  describe('generatePendingBatch / worker (unit)', () => {
    function setAiBatchClient(messages: Record<string, string>) {
      (service as unknown as { aiClient: unknown }).aiClient = {
        create: async () => ({
          choices: [{ message: { content: JSON.stringify(Object.entries(messages).map(([id, message]) => ({ id, message }))) } }],
        }),
      };
    }

    it('gera vários pendentes em um lote (modo auto)', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 3), 'auto');
      const campaignId = result.campaign.id;
      const ids = recipientStates(campaignId).map((r) => r.id);
      setAiBatchClient(Object.fromEntries(ids.map((id, i) => [id, `Msg ${i + 1}`])));

      const res = await service.generatePendingForWorker(campaignId, 10);

      expect(res.generated).toBe(3);
      expect(res.failed).toBe(0);
      const after = recipientStates(campaignId);
      expect(after.every((r) => r.aiMessage && r.aiMessage.startsWith('Msg '))).toBe(true);
      expect(after.every((r) => r.reviewStatus === 'approved' && r.status === 'pending')).toBe(true);
    });

    it('modo required coloca pendentes em awaiting_review', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'required');
      const campaignId = result.campaign.id;
      const ids = recipientStates(campaignId).map((r) => r.id);
      setAiBatchClient(Object.fromEntries(ids.map((id) => [id, 'Msg required'])));

      const res = await service.generatePendingForWorker(campaignId, 10);

      expect(res.generated).toBe(2);
      expect(res.failed).toBe(0);
      const after = recipientStates(campaignId);
      expect(after.every((r) => r.reviewStatus === 'awaiting' && r.status === 'awaiting_review')).toBe(true);
    });

    it('falha do provedor no lote faz fallback individual e conta falhas', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      let calls = 0;
      (service as unknown as { aiClient: unknown }).aiClient = {
        create: async () => {
          calls += 1;
          if (calls === 1) throw new Error('provedor caiu');
          return { choices: [{ message: { content: 'Mensagem individual' } }] };
        },
      };
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'auto');
      const campaignId = result.campaign.id;

      const res = await service.generatePendingForWorker(campaignId, 10);

      // lote caiu (1 chamada) + 2 individuais (2 chamadas) = 3 chamadas ao provedor
      expect(calls).toBe(3);
      expect(res.generated).toBe(2);
      expect(res.failed).toBe(0);
    });

    it('JSON malformado no lote faz fallback individual', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      let calls = 0;
      (service as unknown as { aiClient: unknown }).aiClient = {
        create: async () => {
          calls += 1;
          if (calls === 1) return { choices: [{ message: { content: 'não é json' } }] };
          return { choices: [{ message: { content: 'Mensagem individual' } }] };
        },
      };
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'auto');
      const campaignId = result.campaign.id;

      const res = await service.generatePendingForWorker(campaignId, 10);

      expect(calls).toBe(3);
      expect(res.generated).toBe(2);
      expect(res.failed).toBe(0);
    });

    it('campanha finalizada não gera nada', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 1), 'auto');
      const campaignId = result.campaign.id;
      db.update(campaigns).set({ status: 'finished' }).where(eq(campaigns.id, campaignId)).run();

      const res = await service.generatePendingForWorker(campaignId, 10);

      expect(res.generated).toBe(0);
      expect(res.failed).toBe(0);
    });

    it('sem agente de IA habilitado gera zero e falha todos', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 1), 'auto');
      const campaignId = result.campaign.id;
      db.update(campaigns).set({ aiAgentId: null }).where(eq(campaigns.id, campaignId)).run();

      const res = await service.generatePendingForWorker(campaignId, 10);

      expect(res.generated).toBe(0);
      expect(res.failed).toBe(1);
    });

    it('não regera quem já tem aiMessage', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'auto');
      const campaignId = result.campaign.id;
      const ids = recipientStates(campaignId).map((r) => r.id);
      db.update(campaignRecipients)
        .set({ aiMessage: 'já existe', renderedMessage: 'já existe', reviewStatus: 'approved', status: 'pending' })
        .where(eq(campaignRecipients.id, ids[0]!)).run();
      setAiBatchClient({ [ids[1]!]: 'Msg 2' });

      const res = await service.generatePendingForWorker(campaignId, 10);

      expect(res.generated).toBe(1);
      expect(res.failed).toBe(0);
      const after = recipientStates(campaignId);
      expect(after.find((r) => r.id === ids[0])!.aiMessage).toBe('já existe');
    });
  });

  describe('generatePendingMessages (HTTP)', () => {
    it('gera pendentes via HTTP em lote (modo auto)', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 2), 'auto');
      const campaignId = result.campaign.id;
      const ids = recipientStates(campaignId).map((r) => r.id);
      (service as unknown as { aiClient: unknown }).aiClient = {
        create: async () => ({
          choices: [{ message: { content: JSON.stringify([{ id: ids[0], message: 'HTTP 1' }, { id: ids[1], message: 'HTTP 2' }]) } }],
        }),
      };

      const res = await service.generatePendingMessages(owner, campaignId, aiAgentId, 50);

      expect(res.generated).toBe(2);
      expect(res.failed).toBe(0);
      const after = recipientStates(campaignId);
      expect(after.every((r) => r.aiMessage && r.aiMessage.startsWith('HTTP '))).toBe(true);
    });

    it('HTTP respeita reviewMode required -> awaiting_review', async () => {
      const aiAgentId = insertAiAgent(owner.tenantId, owner.id);
      const result = await createAICampaign(owner, aiAgentId, contactIds.slice(0, 1), 'required');
      const campaignId = result.campaign.id;
      const ids = recipientStates(campaignId).map((r) => r.id);
      (service as unknown as { aiClient: unknown }).aiClient = {
        create: async () => ({
          choices: [{ message: { content: JSON.stringify([{ id: ids[0], message: 'HTTP required' }]) } }],
        }),
      };

      const res = await service.generatePendingMessages(owner, campaignId, aiAgentId, 50);

      expect(res.generated).toBe(1);
      expect(res.failed).toBe(0);
      const after = recipientStates(campaignId);
      expect(after[0]!.reviewStatus).toBe('awaiting');
      expect(after[0]!.status).toBe('awaiting_review');
    });
  });
});
