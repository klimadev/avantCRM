import type { UserDto } from '@avantcrm/contracts';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { AiAgentsService } from '../src/ai/ai-agents.service.js';
import { AiRunnerService } from '../src/ai/ai-runner.service.js';
import { AiSimulationService } from '../src/ai/ai-simulation.service.js';
import { AiToolsService } from '../src/ai/ai-tools.service.js';
import { ContactsService } from '../src/crm/contacts.service.js';
import { DealsService } from '../src/crm/deals.service.js';
import { NotificationService } from '../src/common/notification.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { aiAgents, aiLlmCalls, contacts, deals, followUps, roles, users } from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { InboxService } from '../src/inbox/inbox.service.js';

type FakeCall = { id: string; name: string; args: Record<string, unknown> };

describe('AiRunnerService.simulate — chat de teste da IA', () => {
  let db: AppDatabase;
  let owner: UserDto;
  let agents: AiAgentsService;
  let agentRow: ReturnType<AiAgentsService['getEnabledAgent']>;
  let inbox: InboxService;
  let sendSpy: { mock: { calls: unknown[] } };
  let runner: AiRunnerService;

  beforeEach(async () => {
    process.env.CAMPAIGN_ENCRYPTION_SECRET = 'test-secret-key-for-testing-only-32chars!!';
    delete process.env.OPENAI_API_KEY;
    delete process.env.AI_MODEL;
    db = createDatabase(':memory:');
    await seedDatabase(db);
    const ownerRole = db.select().from(roles).where(eq(roles.name, 'Dono (OWNER)')).get()!;
    owner = toUserDto(db.select().from(users).where(eq(users.roleId, ownerRole.id)).get()!, ownerRole);
    agents = new AiAgentsService(db);
    const agent = agents.create(owner, { name: 'Atendente Teste', model: 'gpt-test', instructions: 'Seja breve' });
    agentRow = agents.getEnabledAgent(agent.id, owner.tenantId)!;
    inbox = new InboxService(db);
    const spy = vi.spyOn(inbox, 'sendText').mockResolvedValue({ id: 'never-sent' } as never);
    sendSpy = spy;
    const dealsSvc = new DealsService(db, new QuotaService(db));
    const tools = new AiToolsService(db, inbox, new ContactsService(db, dealsSvc), dealsSvc, new NotificationService(db));
    runner = new AiRunnerService(tools, inbox, db);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    db.$client.close();
  });

  function setFakeClient(script: FakeCall[][]) {
    let step = 0;
    const fakeClient = {
      async create() {
        const calls = script[Math.min(step, script.length - 1)] ?? [];
        step += 1;
        if (calls.length === 0) return { choices: [{ message: { content: 'ok', tool_calls: [] } }] };
        return {
          choices: [{
            message: {
              content: null,
              tool_calls: calls.map((c) => ({ id: c.id, type: 'function' as const, function: { name: c.name, arguments: JSON.stringify(c.args) } })),
            },
          }],
        };
      },
    };
    (runner as unknown as { client: unknown }).client = fakeClient;
    return () => step;
  }

  it('captura send_text_message como fala da IA, sem enviar ao WhatsApp nem gravar nada', async () => {
    setFakeClient([
      [{ id: 'c1', name: 'send_text_message', args: { text: 'Olá! Como posso ajudar?' } }],
      [],
    ]);
    const outcome = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'oi' }],
    });
    expect(outcome?.replies).toEqual(['Olá! Como posso ajudar?']);
    expect(outcome?.actions).toEqual([]);
    expect(outcome?.handoffReason).toBeNull();
    expect(sendSpy.mock.calls).toHaveLength(0);
    expect(db.select().from(contacts).where(eq(contacts.name, 'Maria Teste')).all()).toHaveLength(0);
    expect(db.select().from(deals).where(eq(deals.title, 'Plano anual')).all()).toHaveLength(0);
    expect(db.select().from(followUps).all()).toHaveLength(0);
    expect(db.select().from(aiLlmCalls).all()).toHaveLength(0);
    expect(db.select().from(aiAgents).all()).toHaveLength(1);
  });

  it('descreve ações de CRM simuladas e alimenta o loop com o resultado fictício', async () => {
    setFakeClient([
      [
        { id: 'c1', name: 'create_contact', args: { name: 'Maria Teste', type: 'Lead' } },
        { id: 'c2', name: 'create_deal', args: { title: 'Plano anual', valueCents: 0 } },
      ],
      [{ id: 'c3', name: 'send_text_message', args: { text: 'Cadastrei seu interesse!' } }],
      [],
    ]);
    const outcome = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'quero saber do plano' }],
    });
    expect(outcome?.replies).toEqual(['Cadastrei seu interesse!']);
    expect(outcome?.actions.map((a) => a.tool)).toEqual(['create_contact', 'create_deal']);
    expect(outcome?.actions[0]?.summary).toContain('Maria Teste');
    expect(db.select().from(contacts).where(eq(contacts.name, 'Maria Teste')).all()).toHaveLength(0);
    expect(db.select().from(deals).where(eq(deals.title, 'Plano anual')).all()).toHaveLength(0);
    expect(sendSpy.mock.calls).toHaveLength(0);
  });

  it('handoff simulado encerra a simulação com o motivo, sem tocar no estado real', async () => {
    setFakeClient([
      [{ id: 'c1', name: 'request_handoff', args: { reason: 'Preço fora da base' } }],
      [{ id: 'c2', name: 'send_text_message', args: { text: 'não deveria chegar' } }],
    ]);
    const outcome = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'qual o desconto máximo?' }],
    });
    expect(outcome?.handoffReason).toBe('Preço fora da base');
    expect(outcome?.actions).toHaveLength(1);
    expect(outcome?.replies).toEqual([]);
    expect(sendSpy.mock.calls).toHaveLength(0);
  });

  it('sem provedor configurado retorna null (service vira 502 explicativo)', async () => {
    const outcome = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'oi' }],
    });
    expect(outcome).toBeNull();
  });

  it('AiSimulationService: agente de outro dono sem ia.manage é rejeitado', async () => {
    const simulation = new AiSimulationService(agents, runner);
    const otherRow = db.select().from(users).where(eq(users.email, 'lucas@avant.com.br')).get()!;
    const lucasRole = db.select().from(roles).where(eq(roles.name, 'Colaborador')).get()!;
    const lucas = toUserDto(otherRow, lucasRole);
    const lucasUse = { ...lucas, role: { ...lucas.role, permissions: [...lucas.role.permissions, 'ia.use' as const] } };
    await expect(simulation.simulate(lucasUse, {
      agentId: agentRow!.id,
      messages: [{ role: 'customer', text: 'oi' }],
    })).rejects.toThrow(/inválido/i);
    expect(sendSpy.mock.calls).toHaveLength(0);
  });
});
