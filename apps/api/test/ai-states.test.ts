import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { ZodValidationPipe } from '../src/common/zod-validation.pipe.js';
import { toUserDto } from '../src/auth/user-dto.js';
import { AiAgentsService } from '../src/ai/ai-agents.service.js';
import { AiChatsService } from '../src/ai/ai-chats.service.js';
import { AiController } from '../src/ai/ai.controller.js';
import { AiRunnerService } from '../src/ai/ai-runner.service.js';
import type { AiToolsService } from '../src/ai/ai-tools.service.js';
import type { InboxService } from '../src/inbox/inbox.service.js';
import type { BaileygateWebhookService } from '../src/ai/baileygate-webhook.service.js';
import type { AiWorker } from '../src/ai/ai.worker.js';
import type { ContactsService } from '../src/crm/contacts.service.js';
import type { TasksService } from '../src/tasks/tasks.service.js';
import type { AiCopilotService } from '../src/ai/ai-copilot.service.js';
import type { AiSimulationService } from '../src/ai/ai-simulation.service.js';
import { createDatabase, type AppDatabase } from '../src/database/database.js';
import { aiAgents, aiChatState, channelConnections, roles, teams, tenants, users } from '../src/database/schema.js';
import type { AiChatStateDto, Permission } from '@avantcrm/contracts';
import { chatStatesQuerySchema, permissions } from '@avantcrm/contracts';

const TENANT = 'tenant-ts';
const CONN = 'conn-ts';
const CHAT_A = '5511999990001@s.whatsapp.net';
const CHAT_B = '5511999990002@s.whatsapp.net';
const CHAT_C = '5511999990003@s.whatsapp.net';

const TEAM = 'team-ts';

function insertTenant(db: AppDatabase, id: string = TENANT) {
  db.insert(tenants).values({
    id,
    name: id,
    cnpj: '00.000.000/0001-00',
    ownerName: 'Test',
    plan: 'Starter',
    mrrCents: 0,
    status: 'EM DIA',
    trialDays: 0,
    maxUsers: 5,
    maxDeals: 50,
    maxFunnels: 2,
    maxApiCalls: 5_000,
    modules: { financeiro: false, equipe: false, exportCsv: false },
    createdAt: new Date().toISOString(),
  }).run();
}

function insertRole(db: AppDatabase, id: string, dataScope: 'ALL' | 'TEAM' | 'OWN', perms: Permission[]) {
  db.insert(roles).values({
    id,
    tenantId: TENANT,
    name: id,
    level: dataScope === 'ALL' ? 4 : dataScope === 'TEAM' ? 2 : 1,
    dataScope,
    permissions: perms,
  }).run();
}

function insertTeam(db: AppDatabase, id: string, tenantId: string = TENANT) {
  db.insert(teams).values({
    id,
    tenantId,
    name: id,
    desc: 't',
    color: '#000000',
    managerId: null,
  }).run();
}

function insertUser(db: AppDatabase, id: string, roleId: string, teamId: string = TEAM) {
  db.insert(users).values({
    id,
    tenantId: TENANT,
    teamId,
    roleId,
    email: `${id}@test.com`,
    name: id,
    initials: id.slice(0, 2).toUpperCase(),
    color: '#000000',
    isSuperAdmin: false,
    passwordHash: 'x',
    managerId: null,
    lastLoginAt: new Date().toISOString(),
  }).run();
  return toUserDto(
    db.select().from(users).where(eq(users.id, id)).get()!,
    db.select().from(roles).where(eq(roles.id, roleId)).get()!,
  );
}

function insertConnection(db: AppDatabase, id: string, ownerId: string, tenantId: string = TENANT) {
  db.insert(channelConnections).values({
    id,
    tenantId,
    ownerId,
    name: 'Conn',
    instance: `inst-${id}`,
    provider: 'baileygate',
    baseUrl: 'https://baileygate.test',
    aiAgentId: null,
    webhookSecret: null,
    apiKeyEncrypted: null,
    phone: null,
    color: '#2563EB',
    status: 'connected',
    createdAt: new Date().toISOString(),
  }).run();
}

function insertAgent(db: AppDatabase, id: string, ownerId: string, name: string) {
  insertUser(db, `${id}-user`, 'r-owner-aux', TEAM);
  db.insert(aiAgents).values({
    id,
    tenantId: TENANT,
    userId: `${id}-user`,
    ownerId,
    name,
    model: 'm',
    instructions: '',
    kbText: '',
    kbFileName: null,
    enabled: true,
    maxDealValueCents: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }).run();
}

function insertState(db: AppDatabase, chatId: string, agentId: string | null, mode: AiChatStateDto['mode'] = 'ai') {
  db.insert(aiChatState).values({
    id: `acs-${chatId}`,
    tenantId: TENANT,
    connectionId: CONN,
    chatId,
    contactId: null,
    agentId,
    mode,
    handoffReason: mode === 'handoff' ? 'humano assumiu' : null,
    lastSeenProviderMsgId: null,
    lastIncomingAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }).run();
}

function services(db: AppDatabase) {
  insertTenant(db);
  insertTeam(db, TEAM);
  insertRole(db, 'r-owner', 'ALL', [...permissions]);
  insertRole(db, 'r-owner-aux', 'ALL', [...permissions]);
  insertRole(db, 'r-seller', 'OWN', ['vendas.create', 'tarefas.self', 'campaigns.view', 'ia.use']);
  insertRole(db, 'r-manager', 'TEAM', [...permissions]);
  const owner = insertUser(db, 'u-owner', 'r-owner');
  insertUser(db, 'u-other-owner', 'r-owner');
  const seller = insertUser(db, 'u-seller', 'r-seller');
  const manager = insertUser(db, 'u-manager', 'r-manager');
  insertConnection(db, CONN, owner.id);
  insertConnection(db, 'conn-other', 'u-other-owner');
  insertTenant(db, 'tenant-outro');
  db.update(channelConnections).set({ tenantId: 'tenant-outro', ownerId: 'u-other-owner' }).where(eq(channelConnections.id, 'conn-other')).run();
  const agents = new AiAgentsService(db);
  const tools: AiToolsService = { dynamicContext: () => '' } as unknown as AiToolsService;
  const inbox: InboxService = {} as InboxService;
  const contactsService: ContactsService = {} as ContactsService;
  const tasksService: TasksService = {} as TasksService;
  const runner = new AiRunnerService(tools, inbox);
  const chats = new AiChatsService(db, agents, runner, tools, contactsService, tasksService);
  return { db, owner, seller, manager, agents, runner, chats };
}

afterEach(() => {
  // não há clientes HTTP reais aqui; nada a limpar fora do banco em memória
});

describe('AiChatsService.getState', () => {
  it('preenche agentName pelo join (sem N+1) e processing false quando ocioso', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);
    insertAgent(db, 'agent-1', owner.id, 'Atendente IA');
    insertState(db, CHAT_A, 'agent-1', 'ai');

    const dto = chats.getState(owner, CONN, CHAT_A);

    expect(dto.agentId).toBe('agent-1');
    expect(dto.agentName).toBe('Atendente IA');
    expect(dto.mode).toBe('ai');
    expect(dto.processing).toBe(false);
    expect(dto.handoffReason).toBeNull();
  });

  it('agentName null quando não há agente vinculado', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);
    insertState(db, CHAT_A, null, 'human');

    const dto = chats.getState(owner, CONN, CHAT_A);

    expect(dto.agentId).toBeNull();
    expect(dto.agentName).toBeNull();
    expect(dto.mode).toBe('human');
    expect(dto.processing).toBe(false);
    expect(dto.handoffReason).toBeNull();
  });

  it('estado inexistente → default off, sem criar linha', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);

    const dto = chats.getState(owner, CONN, 'nao-existe');

    expect(dto.id).toBe('');
    expect(dto.connectionId).toBe(CONN);
    expect(dto.chatId).toBe('nao-existe');
    expect(dto.contactId).toBeNull();
    expect(dto.agentId).toBeNull();
    expect(dto.agentName).toBeNull();
    expect(dto.mode).toBe('off');
    expect(dto.processing).toBe(false);
    expect(db.select().from(aiChatState).all()).toHaveLength(0);
  });

  it('processing true enquanto há execução atual do runner', async () => {
    const db = createDatabase(':memory:');
    const { owner, chats, runner } = services(db);
    insertState(db, CHAT_A, null, 'ai');

    let resolveCreate: ((value: unknown) => void) | null = null;
    const create = new Promise((resolve) => { resolveCreate = resolve; });
    const hanging = {
      async create() { await create; return { choices: [{ message: { content: 'ok', tool_calls: [] } }] }; },
    };
    (runner as unknown as { client: unknown }).client = hanging;
    const run = runner.run({ agent: { id: 'agent-1', tenantId: TENANT, userId: 'u', ownerId: owner.id, name: 'IA', model: 'm', fallbackModel: null, instructions: '', kbText: '', kbFileName: null, enabled: true, maxDealValueCents: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, connectionId: CONN, chatId: CHAT_A, contactId: null, stateId: 'acs-1' }, owner);

    expect(runner.isProcessing(CONN, CHAT_A)).toBe(true);
    expect(chats.getState(owner, CONN, CHAT_A).processing).toBe(true);

    resolveCreate!(undefined);
    await run;
    expect(runner.isProcessing(CONN, CHAT_A)).toBe(false);
    expect(chats.getState(owner, CONN, CHAT_A).processing).toBe(false);
  });
});

describe('AiChatsService.getStates (lote)', () => {
  it('só chats existentes, ordem da requisição, agentName e processing por chat', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);
    insertAgent(db, 'agent-1', owner.id, 'Atendente IA');
    insertState(db, CHAT_A, 'agent-1');
    insertState(db, CHAT_B, null, 'handoff');
    // CHAT_C sem estado: não deve aparecer nem ser criado

    const dto = chats.getStates(owner, CONN, [CHAT_C, CHAT_A, 'desconhecido', CHAT_B]);

    expect(dto.map((s) => s.chatId)).toEqual([CHAT_A, CHAT_B]);
    expect(dto[0]).toMatchObject({ agentId: 'agent-1', agentName: 'Atendente IA', mode: 'ai', processing: false, handoffReason: null });
    expect(dto[1]).toMatchObject({ agentId: null, agentName: null, mode: 'handoff', processing: false, handoffReason: 'humano assumiu' });
    expect(db.select().from(aiChatState).all()).toHaveLength(2);
  });

  it('processing reflete o runner por chat dentro do lote', () => {
    const db = createDatabase(':memory:');
    const { owner, chats, runner } = services(db);
    insertState(db, CHAT_A, null, 'ai');
    insertState(db, CHAT_B, null, 'ai');

    let resolveCreate: ((value: unknown) => void) | null = null;
    const create = new Promise((resolve) => { resolveCreate = resolve; });
    const hanging = { async create() { await create; return { choices: [{ message: { content: 'x', tool_calls: [] } }] }; } };
    (runner as unknown as { client: unknown }).client = hanging;
    void runner.run({ agent: { id: 'a', tenantId: TENANT, userId: 'u', ownerId: owner.id, name: 'IA', model: 'm', fallbackModel: null, instructions: '', kbText: '', kbFileName: null, enabled: true, maxDealValueCents: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, connectionId: CONN, chatId: CHAT_A, contactId: null, stateId: 'acs-1' }, owner);

    const results = chats.getStates(owner, CONN, [CHAT_A, CHAT_B]);
    const a = results[0]!;
    const b = results[1]!;
    expect(a.processing).toBe(true);
    expect(b.processing).toBe(false);

    resolveCreate!(undefined);
  });

  it('conexão inexistente → 404 (RBAC igual ao getState)', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);
    expect(() => chats.getStates(owner, 'conn-nao-existe', [CHAT_A])).toThrow(/Conexão não encontrada/);
  });

  it('RBAC: dono (ALL) vê sua conexão; conexão de outro tenant não é encontrada', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);

    expect(() => chats.getStates(owner, CONN, [CHAT_A])).not.toThrow();
    // conn-other tem tenantId 'tenant-outro' → dono do TENANT não a encontra (cross-tenant barrado).
    expect(() => chats.getStates(owner, 'conn-other', [CHAT_A])).toThrow(/Conexão não encontrada/);
  });

  it('O actor só enxerga estados da conexão informada (não vaza chats de outra conexão)', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);
    insertState(db, CHAT_A, null, 'ai');
    insertState(db, CHAT_B, null, 'off');

    const dto = chats.getStates(owner, CONN, [CHAT_A, CHAT_B]);

    expect(dto.map((s) => s.chatId)).toEqual([CHAT_A, CHAT_B]);
    // Cada linha pertence à conexão CONN; não há vazamento entre conexões.
    expect(dto.every((s) => s.connectionId === CONN)).toBe(true);
  });
});

describe('AiRunnerService.isProcessing', () => {
  it('false sem flight, true com flight ativo, false após abort', () => {
    const tools: AiToolsService = { dynamicContext: () => '' } as unknown as AiToolsService;
    const inbox: InboxService = {} as InboxService;
    const runner = new AiRunnerService(tools, inbox);
    expect(runner.isProcessing('conn', 'chat')).toBe(false);

    const controller = new AbortController();
    (runner as unknown as { flights: Map<string, AbortController> }).flights.set('conn:chat', controller);
    expect(runner.isProcessing('conn', 'chat')).toBe(true);

    controller.abort();
    expect(runner.isProcessing('conn', 'chat')).toBe(false);
    expect(runner.isProcessing('conn', 'outro')).toBe(false);
  });
});

describe('chatStatesQuerySchema (validação do endpoint)', () => {
  const pipe = new ZodValidationPipe(chatStatesQuerySchema);

  it('CSV vira array, trim e remove vazios', () => {
    const data = pipe.transform({ connectionId: CONN, chatIds: ' c1 ,, c2 ,c3 ' });
    expect(data.chatIds).toEqual(['c1', 'c2', 'c3']);
    expect(data.connectionId).toBe(CONN);
  });

  it('rejeita vazio e mais de 200 ids', () => {
    expect(() => pipe.transform({ connectionId: CONN, chatIds: '' })).toThrow();
    const muitos = Array.from({ length: 201 }, (_, i) => `c${i}`).join(',');
    expect(() => pipe.transform({ connectionId: CONN, chatIds: muitos })).toThrow();
    expect(() => pipe.transform({ connectionId: CONN, chatIds: Array.from({ length: 200 }, (_, i) => `c${i}`).join(',') })).not.toThrow();
  });
});

describe('GET /api/ai/chats/states (controller)', () => {
  it('delega ao serviço e retorna { states }', () => {
    const db = createDatabase(':memory:');
    const { owner, chats } = services(db);
    insertState(db, CHAT_A, null, 'off');
    const agentsService: AiAgentsService = {} as AiAgentsService;
    const webhook: BaileygateWebhookService = {} as BaileygateWebhookService;
    const worker: AiWorker = {} as AiWorker;
    const controllerInbox: InboxService = {} as InboxService;
    const copilotService: AiCopilotService = {} as AiCopilotService;
    const simulationService: AiSimulationService = {} as AiSimulationService;
    const controller = new AiController(agentsService, chats, webhook, worker, controllerInbox, copilotService, simulationService);

    const result = controller.listChatStates(owner, { connectionId: CONN, chatIds: [CHAT_A] });

    expect(result).toEqual({ states: [expect.objectContaining({ chatId: CHAT_A, mode: 'off', processing: false, agentName: null })] });
  });
});
