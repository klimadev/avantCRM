import type { UserDto } from '@avantcrm/contracts';
import { ForbiddenException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toUserDto } from '../src/auth/user-dto.js';
import { AiAgentsService } from '../src/ai/ai-agents.service.js';
import { AiGovernanceService } from '../src/ai/ai-governance.service.js';
import { AiRunnerService, normalizeChatMessages } from '../src/ai/ai-runner.service.js';
import { AiSimulationService } from '../src/ai/ai-simulation.service.js';
import { AiToolsService } from '../src/ai/ai-tools.service.js';
import { ContactsService } from '../src/crm/contacts.service.js';
import { DealsService } from '../src/crm/deals.service.js';
import { AuditService } from '../src/common/audit.service.js';
import { NotificationService } from '../src/common/notification.service.js';
import { QuotaService } from '../src/common/quota.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import {
  aiAgents,
  aiChatState,
  aiLlmCalls,
  auditLogs,
  channelConnections,
  contactTouches,
  contacts,
  deals,
  followUps,
  notifications,
  platformAiProviderKeys,
  roles,
  users,
} from '../src/database/schema.js';
import { seedDatabase } from '../src/database/seed.js';
import { InboxService } from '../src/inbox/inbox.service.js';

type FakeCall = { id: string; name: string; args: Record<string, unknown> };

describe('AiRunnerService.simulate — chat de teste da IA', () => {
  let db: AppDatabase;
  let owner: UserDto;
  let agents: AiAgentsService;
  let agentRow: ReturnType<AiAgentsService['getEnabledAgent']>;
  let inbox: InboxService;
  let tools: AiToolsService;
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
    tools = new AiToolsService(db, inbox, new ContactsService(db, dealsSvc), dealsSvc, new NotificationService(db));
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

  it('captura send_text_message como fala da IA, sem enviar ao WhatsApp nem criar contato/deal/follow-up', async () => {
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
    expect(outcome?.testContact).toBeNull();
    expect(sendSpy.mock.calls).toHaveLength(0);
    expect(db.select().from(contacts).where(eq(contacts.name, 'Maria Teste')).all()).toHaveLength(0);
    expect(db.select().from(deals).where(eq(deals.title, 'Plano anual')).all()).toHaveLength(0);
    expect(db.select().from(followUps).all()).toHaveLength(0);
    expect(db.select().from(aiLlmCalls).all()).toHaveLength(0);
    expect(db.select().from(aiAgents).all()).toHaveLength(1);
  });

  it('executa ações de CRM de verdade no contato de teste e alimenta o loop com o resultado real', async () => {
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
    expect(outcome?.actions[0]?.summary).toContain('criado');
    expect(outcome?.testContact).toMatchObject({ name: 'Maria Teste', type: 'Lead' });
    const created = db.select().from(contacts).where(eq(contacts.name, 'Maria Teste')).all();
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({ type: 'Lead', origin: 'Teste', roleTitle: 'Cliente de teste' });
    // A marca é estrutural: todo DTO de contato (listagem, detalhe, workspace,
    // deal) expõe isTest derivado da origem — nunca só o nome sufixado.
    expect(tools.testContactSummary(owner.tenantId, created[0]!.id, owner)).not.toBeNull();
    const contactsSvc = new ContactsService(db, new DealsService(db, new QuotaService(db)));
    const listed = await contactsSvc.list(owner);
    expect(listed.find((c) => c.id === created[0]!.id)?.isTest).toBe(true);
    expect(listed.filter((c) => c.isTest).every((c) => c.origin === 'Teste')).toBe(true);
    expect(created[0]?.phone).toMatch(/^5500\d{8}$/);
    const createdDeals = db.select().from(deals).where(eq(deals.title, 'Plano anual')).all();
    expect(createdDeals).toHaveLength(1);
    expect(createdDeals[0]?.contactId).toBe(created[0]?.id);
    expect(sendSpy.mock.calls).toHaveLength(0);
  });

  it('turnos seguintes reutilizam o contato de teste: deal, nota, aprovação e follow-up reais', async () => {
    setFakeClient([
      [{ id: 'c1', name: 'create_contact', args: { name: 'Maria Teste', type: 'Lead' } }],
      [{ id: 'c2', name: 'send_text_message', args: { text: 'Prazer, Maria!' } }],
      [],
    ]);
    const turn1 = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'oi, quero saber do plano' }],
    });
    const testContactId = turn1?.testContact?.id;
    expect(testContactId).toBeTruthy();

    const runAt = new Date(Date.now() + 86_400_000).toISOString();
    setFakeClient([
      [
        { id: 'd1', name: 'create_deal', args: { title: 'Plano anual', valueCents: 0 } },
        { id: 'n1', name: 'add_note', args: { scope: 'contact', text: 'Cliente interessado no plano anual' } },
        { id: 'f1', name: 'schedule_follow_up', args: { message: 'Retomar o plano anual', runAtISO: runAt } },
        { id: 'a1', name: 'mark_approved', args: {} },
      ],
      [{ id: 's1', name: 'send_text_message', args: { text: 'Fechado!' } }],
      [],
    ]);
    const turn2 = await runner.simulate({
      agent: agentRow!,
      owner,
      testContactId: testContactId!,
      messages: [
        { role: 'customer', text: 'oi, quero saber do plano' },
        { role: 'ai', text: 'Prazer, Maria!' },
        { role: 'customer', text: 'Quero fechar o plano, pode prosseguir' },
      ],
    });
    expect(turn2?.testContact?.id).toBe(testContactId);
    expect(turn2?.actions.map((a) => a.tool)).toEqual(['create_deal', 'add_note', 'schedule_follow_up', 'mark_approved']);

    const testContacts = db.select().from(contacts).where(eq(contacts.origin, 'Teste')).all();
    expect(testContacts).toHaveLength(1);
    expect(testContacts[0]?.id).toBe(testContactId);
    expect(testContacts[0]?.type).toBe('Cliente');

    const createdDeals = db.select().from(deals).where(eq(deals.contactId, testContactId!)).all();
    expect(createdDeals).toHaveLength(1);

    const touches = db.select().from(contactTouches).where(eq(contactTouches.contactId, testContactId!)).all();
    expect(touches.some((t) => t.channel === 'Nota IA' && t.summary.includes('plano anual'))).toBe(true);

    const followUpRows = db.select().from(followUps).all();
    expect(followUpRows).toHaveLength(1);
    expect(followUpRows[0]).toMatchObject({ contactId: testContactId, message: 'Retomar o plano anual', status: 'pending', runAt });
    const testConn = db.select().from(channelConnections).where(eq(channelConnections.id, followUpRows[0]!.connectionId)).get();
    expect(testConn?.instance).toBe('ai-test');
    expect(followUpRows[0]?.chatId).toMatch(/^5500\d{8}@s\.whatsapp\.net$/);

    // Turno 3 sem testContactId: o telefone reservado do agente reencontra o mesmo contato.
    setFakeClient([
      [{ id: 'n2', name: 'add_note', args: { scope: 'contact', text: 'Nota do terceiro turno' } }],
      [{ id: 's2', name: 'send_text_message', args: { text: 'Anotado!' } }],
      [],
    ]);
    const turn3 = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'só registrar uma nota' }],
    });
    expect(turn3?.testContact?.id).toBe(testContactId);
    expect(db.select().from(contacts).where(eq(contacts.origin, 'Teste')).all()).toHaveLength(1);
    expect(sendSpy.mock.calls).toHaveLength(0);
  });

  it('testContactId de contato real é ignorado (teste nunca vincula contato real)', async () => {
    const real = db.insert(contacts).values({
      id: 'contact-real', tenantId: owner.tenantId, ownerId: owner.id, name: 'Cliente Real',
      roleTitle: 'Cliente WhatsApp', email: '', phone: '5511999999999', type: 'Lead', origin: 'Orgânico',
    }).returning().get();
    setFakeClient([
      [{ id: 'c1', name: 'create_contact', args: { name: 'Pessoa Teste', type: 'Lead' } }],
      [],
    ]);
    const outcome = await runner.simulate({
      agent: agentRow!,
      owner,
      testContactId: real.id,
      messages: [{ role: 'customer', text: 'oi' }],
    });
    expect(outcome?.testContact?.id).not.toBe(real.id);
    expect(outcome?.testContact?.name).toContain('Pessoa Teste');
    const states = db.select().from(aiChatState).all();
    expect(states.some((s) => s.contactId === real.id)).toBe(false);
    expect(db.select().from(contacts).where(eq(contacts.id, real.id)).get()?.type).toBe('Lead');
  });

  it('handoff no teste muda o estado real da conversa de teste, sem notificar nem enviar', async () => {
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
    const states = db.select().from(aiChatState).all();
    expect(states).toHaveLength(1);
    expect(states[0]).toMatchObject({ mode: 'handoff', handoffReason: 'Preço fora da base', agentId: agentRow!.id });
    expect(db.select().from(notifications).where(eq(notifications.type, 'ai_handoff')).all()).toHaveLength(0);
  });

  it('step 0 tool call -> retorno -> step 1 resposta final: sem outcome=empty e inspector completo', async () => {
    const captured: Array<{ model: string; messages: Array<Record<string, unknown>>; maxCompletionTokens?: number }> = [];
    let call = 0;
    const fakeClient = {
      async create(body: { model: string; messages: unknown; max_completion_tokens?: number }) {
        captured.push({
          model: body.model,
          messages: body.messages as Array<Record<string, unknown>>,
          ...(body.max_completion_tokens !== undefined ? { maxCompletionTokens: body.max_completion_tokens } : {}),
        });
        call += 1;
        if (call === 1) {
          return {
            choices: [{
              finish_reason: 'tool_calls',
              message: {
                content: null,
                tool_calls: [{
                  id: 'c1',
                  type: 'function' as const,
                  function: { name: 'create_contact', arguments: JSON.stringify({ name: 'Maria Teste', type: 'Lead' }) },
                }],
              },
            }],
            usage: { prompt_tokens: 80, completion_tokens: 12, total_tokens: 92 },
            model: 'gpt-test',
          };
        }
        if (call === 2) {
          return {
            choices: [{
              finish_reason: 'tool_calls',
              message: {
                content: null,
                tool_calls: [{
                  id: 'c2',
                  type: 'function' as const,
                  function: { name: 'send_text_message', arguments: JSON.stringify({ text: 'Cadastrei seu interesse!' }) },
                }],
              },
            }],
            usage: { prompt_tokens: 123, completion_tokens: 45, total_tokens: 168 },
            model: 'gpt-test',
          };
        }
        return { choices: [{ finish_reason: 'stop', message: { content: 'ok', tool_calls: [] } }] };
      },
    };
    (runner as unknown as { client: unknown }).client = fakeClient;

    const outcome = await runner.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'quero saber do plano' }],
    });

    expect(outcome?.replies).toEqual(['Cadastrei seu interesse!']);
    expect(outcome?.inspector.steps.map((step) => step.outcome)).toEqual(['ok', 'ok', 'no_tools']);
    expect(outcome?.inspector.steps.some((step) => step.outcome === 'empty')).toBe(false);
    expect(outcome?.inspector.model).toBe('gpt-test');
    expect(outcome?.inspector.prompt).toContain('Seja breve');
    // Prompt caching: system prompt estático — sem histórico nem contexto dinâmico.
    expect(outcome?.inspector.prompt).not.toContain('Contexto do cliente');
    expect(outcome?.inspector.prompt).not.toContain('Histórico recente');
    expect(outcome?.inspector.prompt).not.toContain('quero saber do plano');
    // Histórico transita pelo array de mensagens (system primeiro, depois a conversa).
    expect(captured[0]?.messages[0]?.role).toBe('system');
    expect(JSON.stringify(captured[0]?.messages)).toContain('quero saber do plano');
    expect(JSON.stringify(captured[0]?.messages)).toContain('Contexto do cliente');
    expect(outcome?.inspector.steps[1]).toMatchObject({
      step: 1,
      outcome: 'ok',
      promptTokens: 123,
      completionTokens: 45,
      totalTokens: 168,
      model: 'gpt-test',
    });
    expect(outcome?.inspector.steps[1]?.latencyMs).toBeGreaterThanOrEqual(0);
    expect(outcome?.inspector.toolCalls).toHaveLength(2);
    expect(outcome?.inspector.toolCalls[0]).toMatchObject({
      step: 0,
      id: 'c1',
      tool: 'create_contact',
      arguments: JSON.stringify({ name: 'Maria Teste', type: 'Lead' }),
      error: null,
    });
    expect(outcome?.inspector.toolCalls[0]?.result).toMatchObject({ created: true });
    expect(outcome?.inspector.toolCalls[1]).toMatchObject({
      step: 1,
      id: 'c2',
      tool: 'send_text_message',
      error: null,
    });
    expect(outcome?.inspector.toolCalls[1]?.result).toMatchObject({ sent: true });

    // Chamada 2 recebe assistant com content null + arguments não vazios e tool result JSON não vazio.
    const secondCallMessages = captured[1]?.messages ?? [];
    const assistantMsg = secondCallMessages.find((message) => message.role === 'assistant') as
      | { content?: unknown; tool_calls?: Array<{ function?: { arguments?: string } }> }
      | undefined;
    const toolMsg = secondCallMessages.find((message) => message.role === 'tool') as
      | { tool_call_id?: unknown; content?: unknown }
      | undefined;
    expect(assistantMsg?.content).toBeNull();
    expect(assistantMsg?.tool_calls?.[0]?.function?.arguments?.length).toBeGreaterThan(0);
    expect(toolMsg?.tool_call_id).toBe('c1');
    expect(() => JSON.parse(String(toolMsg?.content))).not.toThrow();
    expect(captured.every((entry) => entry.maxCompletionTokens === 2000)).toBe(true);
  });

  it('normalizeChatMessages elimina content vazio, arguments vazios e tool_result vazio', () => {
    const normalized = normalizeChatMessages([
      {
        role: 'assistant',
        content: '',
        tool_calls: [{ id: 'c1', type: 'function', function: { name: 'create_contact', arguments: '' } }],
      },
      { role: 'tool', tool_call_id: 'c1', content: '' },
    ] as Parameters<typeof normalizeChatMessages>[0], 'gemini/gemini-2.5-flash');
    const assistant = normalized[0] as unknown as {
      content?: unknown;
      tool_calls?: Array<{ function?: { arguments?: string } }>;
    };
    expect(assistant.content).toBeNull();
    expect(assistant.tool_calls?.[0]?.function?.arguments).toBe('{}');
    expect(normalized[1]).toMatchObject({ role: 'tool', tool_call_id: 'c1', content: '{"ok":true}' });
  });

  it('modelo vazio troca para o fallback do agente sem dobrar maxTokens no mesmo modelo', async () => {
    const fallbackAgent = agents.create(owner, {
      name: 'Agente Fallback',
      model: 'primary-model',
      fallbackModel: 'backup-model',
      instructions: 'Seja objetivo',
    });
    expect(fallbackAgent.fallbackModel).toBe('backup-model');
    const row = agents.getEnabledAgent(fallbackAgent.id, owner.tenantId)!;
    const calls: Array<{ model: string; maxTokens?: number }> = [];
    const fakeClient = {
      async create(body: { model: string; max_completion_tokens?: number }) {
        calls.push({
          model: body.model,
          ...(body.max_completion_tokens !== undefined ? { maxTokens: body.max_completion_tokens } : {}),
        });
        if (body.model === 'primary-model') {
          return { choices: [{ finish_reason: 'stop', message: { content: '', tool_calls: [] } }] };
        }
        const backupCalls = calls.filter((entry) => entry.model === 'backup-model').length;
        if (backupCalls === 1) {
          return {
            choices: [{
              finish_reason: 'tool_calls',
              message: {
                content: null,
                tool_calls: [{
                  id: 'f1',
                  type: 'function' as const,
                  function: { name: 'send_text_message', arguments: JSON.stringify({ text: 'Resposta do fallback' }) },
                }],
              },
            }],
          };
        }
        return { choices: [{ finish_reason: 'stop', message: { content: 'ok', tool_calls: [] } }] };
      },
    };
    (runner as unknown as { client: unknown }).client = fakeClient;

    const outcome = await runner.simulate({
      agent: row,
      owner,
      messages: [{ role: 'customer', text: 'oi' }],
    });

    expect(outcome?.replies).toEqual(['Resposta do fallback']);
    expect(calls[0]?.model).toBe('primary-model');
    expect(calls[1]?.model).toBe('backup-model');
    expect(calls.every((entry) => entry.maxTokens === 2000)).toBe(true);
    expect(outcome?.inspector.steps[0]).toMatchObject({ outcome: 'empty', model: 'primary-model' });
    expect(outcome?.inspector.steps[1]).toMatchObject({ outcome: 'ok', model: 'backup-model' });
    // O fallback do agente é persistido e pode ser limpo no update.
    expect(agents.update(owner, fallbackAgent.id, { fallbackModel: null }).fallbackModel).toBeNull();
  });

  it('fallback global da governança entra como último candidato do runner', async () => {
    const governance = new AiGovernanceService(db, new AuditService(db));
    const carlaRow = db.select().from(users).where(eq(users.id, 'm-carla')).get()!;
    const ownerRole = db.select().from(roles).where(eq(roles.id, carlaRow.roleId)).get()!;
    const superAdmin = toUserDto(carlaRow, ownerRole);
    governance.updateGovernance(superAdmin, { fallbackModel: 'global-model' });
    const runnerWithGovernance = new AiRunnerService(tools, inbox, db, governance);
    const calls: string[] = [];
    const fakeClient = {
      async create(body: { model: string }) {
        calls.push(body.model);
        if (body.model !== 'global-model') {
          return { choices: [{ finish_reason: 'stop', message: { content: '', tool_calls: [] } }] };
        }
        if (calls.filter((model) => model === 'global-model').length === 1) {
          return {
            choices: [{
              finish_reason: 'tool_calls',
              message: {
                content: null,
                tool_calls: [{
                  id: 'g1',
                  type: 'function' as const,
                  function: { name: 'send_text_message', arguments: JSON.stringify({ text: 'Resposta global' }) },
                }],
              },
            }],
          };
        }
        return { choices: [{ finish_reason: 'stop', message: { content: 'ok', tool_calls: [] } }] };
      },
    };
    (runnerWithGovernance as unknown as { client: unknown }).client = fakeClient;
    const outcome = await runnerWithGovernance.simulate({
      agent: agentRow!,
      owner,
      messages: [{ role: 'customer', text: 'oi' }],
    });
    expect(outcome?.replies).toEqual(['Resposta global']);
    expect(calls[0]).toBe('gpt-test');
    expect(calls[1]).toBe('global-model');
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

describe('AiGovernanceService - governança de IA da plataforma', () => {
  let db: AppDatabase;
  let governance: AiGovernanceService;
  let superAdmin: UserDto;
  let regular: UserDto;

  beforeEach(async () => {
    process.env.CAMPAIGN_ENCRYPTION_SECRET = 'test-secret-key-for-testing-only-32chars!!';
    db = createDatabase(':memory:');
    await seedDatabase(db);
    governance = new AiGovernanceService(db, new AuditService(db));
    const carlaRow = db.select().from(users).where(eq(users.id, 'm-carla')).get()!;
    const carlaRole = db.select().from(roles).where(eq(roles.id, carlaRow.roleId)).get()!;
    superAdmin = toUserDto(carlaRow, carlaRole);
    const ownerRow = db.select().from(users).where(eq(users.email, 'rafael@avant.com.br')).get()!;
    const ownerRole = db.select().from(roles).where(eq(roles.id, ownerRow.roleId)).get()!;
    regular = toUserDto(ownerRow, ownerRole);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('restringe leitura/escrita ao superadmin', () => {
    expect(() => governance.getGovernance(regular)).toThrow(ForbiddenException);
    expect(() => governance.updateGovernance(regular, { embeddedEnabled: false })).toThrow(ForbiddenException);
    expect(() => governance.updateProvider(regular, 'openai', { enabled: true })).toThrow(ForbiddenException);
    expect(() => governance.removeProvider(regular, 'openai')).toThrow(ForbiddenException);
  });

  it('persiste modo embutida/BYOK, fallback global e modelos liberados por plano', () => {
    const initial = governance.getGovernance(superAdmin);
    expect(initial.embeddedEnabled).toBe(true);
    expect(initial.fallbackModel).toBeNull();
    expect(initial.providers.map((provider) => provider.provider)).toEqual(['gemini']);
    // Planos reais do produto (Starter/Enterprise) com o único modelo do catálogo.
    expect(initial.modelsByPlan.Starter).toEqual(['gemini/gemini-3.5-flash-lite']);
    expect(initial.modelsByPlan.Enterprise).toEqual(['gemini/gemini-3.5-flash-lite']);

    const updated = governance.updateGovernance(superAdmin, {
      embeddedEnabled: false,
      fallbackModel: 'gemini/gemini-2.5-flash',
      modelsByPlan: {
        Starter: ['gemini/gemini-3.5-flash-lite'],
        // Modelo fora do catálogo é descartado e o plano volta ao default.
        Enterprise: ['openai/gpt-4o'],
      },
    });
    expect(updated.embeddedEnabled).toBe(false);
    expect(updated.fallbackModel).toBe('gemini/gemini-2.5-flash');
    expect(updated.modelsByPlan).toEqual({
      Starter: ['gemini/gemini-3.5-flash-lite'],
      Enterprise: ['gemini/gemini-3.5-flash-lite'],
    });
    expect(governance.resolveGlobalFallbackModel()).toBe('gemini/gemini-2.5-flash');

    const cleared = governance.updateGovernance(superAdmin, { fallbackModel: null });
    expect(cleared.fallbackModel).toBeNull();
    expect(governance.resolveGlobalFallbackModel()).toBeNull();
  });

  it('criptografa chave global, mascara hint, preserva ao atualizar sem chave e remove', () => {
    const withKey = governance.updateProvider(superAdmin, 'gemini', {
      apiKey: 'sk-super-secret-1234',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      enabled: true,
    });
    const provider = withKey.providers.find((item) => item.provider === 'gemini')!;
    expect(provider.hasKey).toBe(true);
    expect(provider.keyHint?.endsWith('1234')).toBe(true);
    expect(provider.keyHint?.startsWith('••••')).toBe(true);
    expect(provider.baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta');
    expect(provider.enabled).toBe(true);
    expect(JSON.stringify(withKey)).not.toContain('sk-super-secret-1234');
    const row = db.select().from(platformAiProviderKeys).where(eq(platformAiProviderKeys.provider, 'gemini')).get()!;
    expect(row.apiKeyEncrypted).toBeTruthy();
    expect(row.apiKeyEncrypted).not.toContain('sk-super-secret-1234');

    const preserved = governance.updateProvider(superAdmin, 'gemini', { enabled: false }).providers
      .find((item) => item.provider === 'gemini')!;
    expect(preserved.hasKey).toBe(true);
    expect(preserved.enabled).toBe(false);
    expect(preserved.keyHint?.endsWith('1234')).toBe(true);

    const removed = governance.removeProvider(superAdmin, 'gemini');
    const gone = removed.providers.find((item) => item.provider === 'gemini')!;
    // Provedor do modelo do catálogo segue listado (sem chave); demais somem sem configuração.
    expect(gone.hasKey).toBe(false);
    expect(gone.keyHint).toBeNull();
    expect(db.select().from(platformAiProviderKeys).where(eq(platformAiProviderKeys.provider, 'gemini')).get()).toBeUndefined();

    const actions = db.select().from(auditLogs).all().map((entry) => entry.action);
    expect(actions).toContain('PLATFORM_AI_PROVIDER_UPDATED');
    expect(actions).toContain('PLATFORM_AI_PROVIDER_REMOVED');
  });
});
