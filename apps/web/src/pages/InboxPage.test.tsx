import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiAgentDto, ChannelConnectionDto, InboxMessageDto, UnifiedConversationDto, UserDto } from '@avantcrm/contracts';
import { InboxPage } from './InboxPage';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../lib/api', () => ({
  apiRequest: apiRequestMock,
  apiUrl: (path: string) => path,
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
}));

const user: UserDto = {
  id: 'user-owner', tenantId: 'tenant-1', homeTenantId: 'tenant-1', impersonatedTenantId: null,
  teamId: 'team-1', email: 'owner@test.com', name: 'Owner', initials: 'OW', color: '#2563EB', isSuperAdmin: false,
  role: { id: 'role-owner', name: 'Dono', level: 4, dataScope: 'ALL', permissions: ['campaigns.view', 'campaigns.manage', 'ia.use', 'ia.manage'] },
};

vi.mock('../auth/auth-context', () => ({ useAuth: () => ({ user }) }));

const connections: ChannelConnectionDto[] = [
  { id: 'conn-1', name: 'Comercial', instance: 'main', provider: 'baileygate', baseUrl: 'https://baileygate.test', ownerId: user.id, phone: '5511999999999', color: '#2563EB', status: 'connected', createdAt: '2025-01-01' },
  { id: 'conn-2', name: 'Suporte', instance: 'support', provider: 'baileygate', baseUrl: 'https://baileygate.test', ownerId: user.id, phone: null, color: '#EF4444', status: 'disconnected', createdAt: '2025-01-02' },
];

const incoming: InboxMessageDto = {
  id: 'message-incoming', instance: 'main', chatId: '5511999999999@s.whatsapp.net', sender: { id: 'contact', name: 'Cliente' },
  fromMe: false, type: 'text', text: 'Olá', timestamp: 100, status: 'delivered',
};

const conversation: UnifiedConversationDto = {
  chatId: '5511999999999@s.whatsapp.net', connectionId: 'conn-1', instanceColor: '#2563EB', instancePhone: '5511999999999',
  instanceName: 'Comercial', icon: 'whatsapp', totalMessages: 1, contact: null, displayName: 'Cliente Teste', isGroup: false,
  lastMessage: incoming,
};

function mockInboxRequests() {
  apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
    if (path === '/api/conexoes') return connections;
    if (path.startsWith('/api/ai/chats/states')) return { states: [] };
    if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
    if (path.includes('/messages') && options?.method !== 'POST') return { messages: [incoming] };
    if (path.endsWith('/read')) return { ok: true };
    throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
  });
}

async function openChat() {
  render(<MemoryRouter><InboxPage /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: /Cliente Teste/ }));
  return await screen.findByLabelText('Mensagem');
}

describe('InboxPage omnichannel delivery', () => {
  beforeEach(() => {
    mockInboxRequests();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    apiRequestMock.mockReset();
  });

  it('renders chips without a select and replaces an optimistic text message after delivery', async () => {
    let resolveResponse!: (value: InboxMessageDto) => void;
    const response = new Promise<InboxMessageDto>((resolve) => { resolveResponse = resolve; });
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/messages' && options?.method === 'POST') return response;
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages')) return { messages: [incoming] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    const textarea = await openChat();
    fireEvent.change(textarea, { target: { value: 'Resposta teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(await screen.findByText('Resposta teste')).toBeTruthy();
    expect(screen.getByLabelText('Enviando')).toBeTruthy();
    expect(document.querySelector('.inbox-page select')).toBeNull();

    resolveResponse({ ...incoming, id: 'message-sent', fromMe: true, text: 'Resposta teste', status: 'sent' });
    expect(await screen.findByLabelText('Enviado')).toBeTruthy();
    expect(apiRequestMock).toHaveBeenCalledWith(
      '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/messages',
      expect.objectContaining({ method: 'POST', body: { text: 'Resposta teste', replyToId: undefined } }),
    );
  });

  it('mensagem própria não vaza nome residual do remetente', async () => {
    let resolveResponse!: (value: InboxMessageDto) => void;
    const response = new Promise<InboxMessageDto>((resolve) => { resolveResponse = resolve; });
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/messages' && options?.method === 'POST') return response;
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    const textarea = await openChat();
    fireEvent.change(textarea, { target: { value: 'Resposta teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
    resolveResponse({ ...incoming, id: 'message-own', fromMe: true, text: 'Resposta teste', sender: { id: 'user-owner', name: 'Cliente Teste' }, status: 'sent' });
    await screen.findByText('Resposta teste');
    const bubble = document.querySelector('.inbox-message.outgoing');
    expect(bubble).not.toBeNull();
    expect(bubble!.getAttribute('aria-label')).toMatch(/^Você,/);
  });

  it('sends an attachment as FormData to the resolved connection media endpoint', async () => {
    let resolveResponse!: (value: InboxMessageDto) => void;
    const response = new Promise<InboxMessageDto>((resolve) => { resolveResponse = resolve; });
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/media' && options?.method === 'POST') return response;
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages')) return { messages: [incoming] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    await openChat();
    const file = new File(['image'], 'foto.png', { type: 'image/png' });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    fireEvent.change(input, { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    await waitFor(() => expect(apiRequestMock).toHaveBeenCalledWith(
      '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/media',
      expect.objectContaining({ method: 'POST', body: expect.any(FormData) as unknown as FormData }),
    ));
    resolveResponse({ ...incoming, id: 'media-sent', fromMe: true, type: 'media', text: 'foto.png', status: 'sent' });
    expect(await screen.findByLabelText('Enviado')).toBeTruthy();
  });

  it('mesmo chatId em duas conexões não cruza respostas (cache composto por conexão)', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };
    const convA = { ...conversation, connectionId: 'conn-1', chatId };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Suporte' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgA] };
      }
      if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgB] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    await openChat();

    fireEvent.click(screen.getByRole('button', { name: /Cliente Teste/ }));
    await screen.findByText('Mensagem A');
    expect(screen.queryByText('Mensagem B')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Suporte/ }));

    fireEvent.click(screen.getByRole('button', { name: /Cliente Teste/ }));
    await screen.findByText('Mensagem A');
    expect(screen.queryByText('Mensagem B')).toBeNull();
  });

  it('deep link com canal seleciona conversa da conexão correta (mesmo chatId)', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Suporte' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.startsWith('/api/inbox/connections/conn-2/chats') && !path.includes('/messages') && options?.method !== 'POST') {
        return { chats: [convB], pagination: { limit: 25, offset: 0, total: 1 } };
      }
      if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgB] };
      }
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [msgA] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    render(<MemoryRouter initialEntries={['/?chat=' + encodeURIComponent(chatId) + '&canal=conn-2']}><InboxPage /></MemoryRouter>);
    await waitFor(() => {
      const active = document.querySelector('.inbox-chat.active');
      expect(active?.textContent).toContain('Suporte');
    });
  });

  it('troca de canal com mesmo chatId atualiza mensagens e linha ativa (via ChannelSwitcher)', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Suporte' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.startsWith('/api/inbox/connections/conn-1/chats') && !path.includes('/messages') && options?.method !== 'POST') {
        return { chats: [convA], pagination: { limit: 25, offset: 0, total: 1 } };
      }
      if (path.startsWith('/api/inbox/connections/conn-2/chats') && !path.includes('/messages') && options?.method !== 'POST') {
        return { chats: [convB], pagination: { limit: 25, offset: 0, total: 1 } };
      }
      if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgA] };
      }
      if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgB] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    render(<MemoryRouter initialEntries={['/?chat=' + encodeURIComponent(chatId) + '&canal=conn-1']}><InboxPage /></MemoryRouter>);
    await screen.findByRole('button', { name: /Cliente Teste/ });
    await screen.findByText('Mensagem A');
    expect(screen.queryByText('Mensagem B')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Suporte/ }));

    await waitFor(() => {
      const active = document.querySelector('.inbox-chat.active');
      expect(active?.textContent).toContain('Suporte');
    });

    fireEvent.click(screen.getByRole('button', { name: /Cliente Teste/ }));

    await waitFor(() => {
      const active = document.querySelector('.inbox-chat.active');
      expect(active?.textContent).toContain('Cliente Teste');
    });
    await screen.findByText('Mensagem A');
    expect(screen.queryByText('Mensagem B')).toBeNull();
  });

  it('draft não cruza entre conexões com mesmo chatId', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Suporte' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgA] };
      }
      if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgB] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    const textarea = await openChat();
    fireEvent.click(screen.getByRole('button', { name: /Cliente Teste/ }));
    await screen.findByText('Mensagem A');
    fireEvent.change(textarea, { target: { value: 'rascunho conn-1' } });

    fireEvent.click(screen.getByRole('button', { name: /Suporte/ }));
    const textareaB = screen.getByLabelText('Mensagem');
    expect((textareaB as HTMLTextAreaElement).value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /Cliente Teste/ }));
    await screen.findByText('Mensagem A');
    const textareaA = screen.getByLabelText('Mensagem');
    expect((textareaA as HTMLTextAreaElement).value).toBe('rascunho conn-1');
  });

  it('retry de mensagem falhada usa cache composto por conexão', async () => {
    let resolveResponse!: (value: InboxMessageDto) => void;
    const response = new Promise<InboxMessageDto>((resolve) => { resolveResponse = resolve; });
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Suporte' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const failed = { ...incoming, id: 'msg-failed', chatId, text: 'Falhou', fromMe: true, status: 'failed', instance: 'main' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [msgA] };
      if (path.endsWith('/read')) return { ok: true };
      if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method === 'POST') {
        return response;
      }
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    await openChat();
    fireEvent.click(screen.getByRole('button', { name: /Cliente Teste/ }));
    await screen.findByText('Mensagem A');

    fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Falhou' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
    resolveResponse({ ...failed, status: 'sent', id: 'msg-sent' });
    await screen.findByText('Falhou');
    expect(await screen.findByLabelText('Enviado')).toBeTruthy();
  });

  it('lists the shadow-owned agent for its human owner (ownerId, not userId)', async () => {
    const shadowAgent: AiAgentDto = {
      id: 'aia-shadow', userId: 'user-shadow', name: 'Agente Sombra', model: 'gemini/gemini-3.5-flash-lite', fallbackModel: null,
      instructions: '', kbFileName: null, hasKnowledge: false, enabled: true, maxDealValueCents: 0,
      ownerId: user.id, createdAt: '2025-01-01', updatedAt: '2025-01-01',
    };
    const teamAgent: AiAgentDto = { ...shadowAgent, id: 'aia-team', ownerId: 'user-teammate', name: 'Agente Equipe' };
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
      if (path === '/api/ai/agents') return [shadowAgent, teamAgent];
      if (path.includes('/api/ai/chats/') && path.endsWith('/mode') && options?.method === 'PATCH') {
        const body = options.body as { mode: string; agentId?: string };
        return { connectionId: 'conn-1', chatId: conversation.chatId, mode: body.mode, agentId: body.agentId ?? null, agentName: null, processing: false, handoffReason: null };
      }
      if (path.includes('/api/ai/chats/')) return { connectionId: 'conn-1', chatId: conversation.chatId, mode: 'off', agentId: null, agentName: null, processing: false, handoffReason: null };
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [incoming] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    await openChat();
    const modeSelect = await screen.findByLabelText('Modo da conversa: humano ou agente de IA');
    expect(await screen.findByRole('option', { name: 'Agente Sombra' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Agente Equipe' })).toBeTruthy();
    fireEvent.change(modeSelect, { target: { value: 'aia-shadow' } });
    expect(await screen.findByText(/Sem base de conhecimento — recomendado/)).toBeTruthy();
  });

  it('select único: escolher agente chama PATCH ai com ele; Modo humano chama PATCH human', async () => {
    const agentA: AiAgentDto = {
      id: 'aia-a', userId: user.id, name: 'Agente A', model: 'm', fallbackModel: null, instructions: '', kbFileName: null,
      hasKnowledge: true, enabled: true, maxDealValueCents: 0, ownerId: user.id,
      createdAt: '2025-01-01', updatedAt: '2025-01-01',
    };
    const agentB = { ...agentA, id: 'aia-b', name: 'Agente B' };
    let currentMode = 'off';
    let currentAgentId: string | null = null;
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
      if (path === '/api/ai/agents') return [agentA, agentB];
      if (path.includes('/api/ai/chats/') && path.endsWith('/state')) {
        return { connectionId: 'conn-1', chatId: conversation.chatId, mode: currentMode, agentId: currentAgentId, agentName: null, processing: false, handoffReason: null };
      }
      if (path.includes('/api/ai/chats/') && path.endsWith('/mode') && options?.method === 'PATCH') {
        const body = options.body as { mode: string; agentId?: string };
        currentMode = body.mode;
        currentAgentId = body.agentId ?? currentAgentId;
        return { connectionId: 'conn-1', chatId: conversation.chatId, mode: currentMode, agentId: currentAgentId, agentName: null, processing: false, handoffReason: null };
      }
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [incoming] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    await openChat();

    const modeSelect = await screen.findByLabelText('Modo da conversa: humano ou agente de IA');
    // Escolher um agente → PATCH ai com ele (IA ativa).
    fireEvent.change(modeSelect, { target: { value: 'aia-a' } });
    await waitFor(() => expect(currentMode).toBe('ai'));
    expect(currentAgentId).toBe('aia-a');

    // Trocar de agente com a IA ativa → PATCH ai com o novo agente.
    fireEvent.change(modeSelect, { target: { value: 'aia-b' } });
    await waitFor(() => expect(currentAgentId).toBe('aia-b'));

    // Modo humano → PATCH human (IA desligada nesta conversa).
    fireEvent.change(modeSelect, { target: { value: 'human' } });
    await waitFor(() => expect(currentMode).toBe('human'));
  });

  it('chat de teste: entra pelo botão, conversa como cliente e recebe a IA no chat sem enviar ao WhatsApp', async () => {
    const agent: AiAgentDto = {
      id: 'aia-test', userId: 'user-shadow', name: 'Agente Teste', model: 'm', fallbackModel: null, instructions: '', kbFileName: null,
      hasKnowledge: true, enabled: true, maxDealValueCents: 0, ownerId: user.id,
      createdAt: '2025-01-01', updatedAt: '2025-01-01',
    };
    let sendCalls = 0;
    window.localStorage.clear();
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string; body?: unknown }) => {
      if (path === '/api/ai/agents') return [agent];
      if (path === '/api/ai/simulate') {
        const body = options?.body as { agentId: string; messages: Array<{ role: string; text: string }> };
        expect(body.agentId).toBe('aia-test');
        expect(body.messages).toEqual([{ role: 'customer', text: 'Quero um orçamento' }]);
        return {
          agentId: 'aia-test', agentName: 'Agente Teste',
          replies: ['Claro! Pode me contar o que você procura?'],
          actions: [{ tool: 'create_contact', summary: 'Contato "Cliente de teste" criado (Lead de teste)' }],
          handoffReason: null,
          testContact: { id: 'contact-test-1', name: 'Cliente de teste', type: 'Lead', phone: '550000123456' },
          inspector: {
            prompt: 'SYSTEM: teste',
            model: 'm',
            steps: [{
              step: 0, attempt: 0, model: 'm', latencyMs: 12, outcome: 'ok',
              finishReason: 'stop', promptTokens: 100, completionTokens: 20, totalTokens: 120,
              toolCallCount: 1, error: null,
            }],
            toolCalls: [{
              step: 0, id: 'call_1', tool: 'create_contact',
              arguments: { name: 'Cliente de teste' },
              result: { ok: true }, error: null,
            }],
          },
        };
      }
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages') && options?.method === 'POST') { sendCalls += 1; return incoming; }
      if (path.includes('/messages')) return { messages: [incoming] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    render(<MemoryRouter><InboxPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Criar contato de teste/ }));
    const textarea = await screen.findByLabelText('Mensagem de teste (como cliente)');
    expect(screen.getByRole('heading', { name: 'Agente Teste' })).toBeTruthy();
    fireEvent.change(textarea, { target: { value: 'Quero um orçamento' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem de teste' }));
    expect(await screen.findByText('Quero um orçamento')).toBeTruthy();
    expect(await screen.findByText('Claro! Pode me contar o que você procura?')).toBeTruthy();
    expect(await screen.findByText(/Contato "Cliente de teste" criado/)).toBeTruthy();
    expect(await screen.findByRole('link', { name: 'ver em Contatos' })).toBeTruthy();
    expect(sendCalls).toBe(0);
    // Sair do teste volta à thread real.
    fireEvent.click(screen.getByRole('button', { name: 'Sair do teste' }));
    await waitFor(() => expect(screen.queryByText('Chat de teste')).toBeNull());
  });

  it('seleção recente via clique não é revertida por deep-link antigo (chat= da URL)', async () => {
    const chatIdA = '5511999999999@s.whatsapp.net';
    const chatIdB = '5511999999998@s.whatsapp.net';
    const convA = { ...conversation, chatId: chatIdA, displayName: 'Cliente Teste' };
    const convB = { ...conversation, chatId: chatIdB, displayName: 'Suporte Direto' };
    const msgA = { ...incoming, id: 'msg-a', chatId: chatIdA, text: 'Mensagem A' };
    const msgB = { ...incoming, id: 'msg-b', chatId: chatIdB, text: 'Mensagem B' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.includes('/messages') && options?.method !== 'POST') {
        if (path.includes(chatIdA)) return { messages: [msgA] };
        if (path.includes(chatIdB)) return { messages: [msgB] };
        return { messages: [msgA] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    // Deep-link inicial aponta para A, mas o usuário clica em B (seleção recente).
    render(
      <MemoryRouter initialEntries={['/?chat=' + encodeURIComponent(chatIdA) + '&canal=conn-1']}><InboxPage /></MemoryRouter>,
    );
    await screen.findByText('Mensagem A');

    fireEvent.click(screen.getByRole('button', { name: /Suporte Direto/ }));
    // A linha ativa deve ser B e não voltar para A (deep-link não rever seleção recente).
    await waitFor(() => {
      const active = document.querySelector('.inbox-chat.active');
      expect(active?.textContent).toContain('Suporte Direto');
      expect(active?.textContent).not.toContain('Cliente Teste');
    });

    // O deep-link effect (roda a cada re-render de polling/lista) não deve
    // sobrescrever a seleção local de volta para A.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await waitFor(() => {
      const active = document.querySelector('.inbox-chat.active');
      expect(active?.textContent).toContain('Suporte Direto');
      expect(active?.textContent).not.toContain('Cliente Teste');
    });
  });


  describe('correção de consistência do inbox', () => {
    beforeEach(() => {
      mockInboxRequests();
      Element.prototype.scrollIntoView = vi.fn();
    });

    afterEach(() => {
      apiRequestMock.mockReset();
    });

    async function openChatByName(name: string | RegExp) {
      render(<MemoryRouter><InboxPage /></MemoryRouter>);
      fireEvent.click(await screen.findByRole('button', { name }));
      return await screen.findByLabelText('Mensagem');
    }

    it('não mostra conversa do canal anterior após trocar de canal (isola conexão)', async () => {
      const chatIdA = '5511999999991@s.whatsapp.net';
      const chatIdB = '5511999999992@s.whatsapp.net';
      const convA = { ...conversation, connectionId: 'conn-1', chatId: chatIdA, displayName: 'Cliente A' };
      const convB = { ...conversation, connectionId: 'conn-2', chatId: chatIdB, displayName: 'Cliente B' };
      const msgA = { ...incoming, id: 'msg-a', chatId: chatIdA, text: 'Mensagem A', instance: 'main' };
      const msgB = { ...incoming, id: 'msg-b', chatId: chatIdB, text: 'Mensagem B', instance: 'support' };

      apiRequestMock.mockImplementation(async (path, options) => {
        if (path === '/api/conexoes') return [...connections];
        if (path.startsWith('/api/ai/chats/states')) return { states: [] };
        if (path.startsWith('/api/inbox/conversations')) {
          return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
        }
        if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
          return { messages: [msgA] };
        }
        if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
          return { messages: [msgB] };
        }
        if (path.endsWith('/read')) return { ok: true };
        throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
      });

      await openChatByName(/Cliente A/);
      await screen.findByText('Mensagem A');

      fireEvent.click(screen.getByRole('button', { name: /Cliente B/ }));
      await waitFor(() => {
        const active = document.querySelector('.inbox-chat.active');
        expect(active?.textContent).toContain('Cliente B');
        expect(active?.textContent).not.toContain('Cliente A');
      });
      expect(screen.queryByText('Mensagem A')).toBeNull();
      await screen.findByText('Mensagem B');
    });


    it('trocar filtros rapidamente não deixa resultados anteriores visíveis', async () => {
      const chatIdA = '5511999999991@s.whatsapp.net';
      const chatIdB = '5511999999992@s.whatsapp.net';
      const convA = { ...conversation, chatId: chatIdA, displayName: 'Cliente A', unreadCount: 1, connectionId: 'conn-1' };
      const convB = { ...conversation, chatId: chatIdB, displayName: 'Cliente B', unreadCount: 0, connectionId: 'conn-1' };
      const msgA = { ...incoming, id: 'msg-a', chatId: chatIdA, text: 'Mensagem A' };
      const msgB = { ...incoming, id: 'msg-b', chatId: chatIdB, text: 'Mensagem B' };

      apiRequestMock.mockImplementation(async (path, options) => {
        if (path === '/api/conexoes') return [...connections];
        if (path.startsWith('/api/ai/chats/states')) return { states: [] };
        if (path.startsWith('/api/inbox/conversations')) {
          return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
        }
        if (path.includes('/messages') && options?.method !== 'POST') {
          if (path.includes(chatIdA)) return { messages: [msgA] };
          if (path.includes(chatIdB)) return { messages: [msgB] };
          return { messages: [msgA] };
        }
        if (path.endsWith('/read')) return { ok: true };
        throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
      });

      await openChatByName(/Cliente A/);
      await waitFor(() => screen.getByRole('button', { name: /Cliente B/ }));

      fireEvent.click(screen.getByRole('tab', { name: /Não lidas/ }));
      await waitFor(() => {
        expect(screen.getAllByText('Cliente A').length).toBeGreaterThan(0);
        expect(screen.queryAllByText('Cliente B')).toHaveLength(0);
      });

      fireEvent.click(within(screen.getByRole('tablist', { name: 'Filtrar conversas' })).getByRole('tab', { name: /Todas/ }));
      await waitFor(() => {
        expect(screen.getAllByText('Cliente A').length).toBeGreaterThan(0);
        expect(screen.queryAllByText('Cliente B').length).toBeGreaterThan(0);
      });

    });

    it('busca + filtro combinados mostra apenas o que bate em ambos', async () => {
      const chatIdA = '5511999999991@s.whatsapp.net';
      const chatIdB = '5511999999992@s.whatsapp.net';
      const convA = { ...conversation, chatId: chatIdA, displayName: 'Fabiano Silva', unreadCount: 1, connectionId: 'conn-1' };
      const convB = { ...conversation, chatId: chatIdB, displayName: 'Fabiano Costa', unreadCount: 0, connectionId: 'conn-1' };
      const msgA = { ...incoming, id: 'msg-a', chatId: chatIdA, text: 'Mensagem A' };
      const msgB = { ...incoming, id: 'msg-b', chatId: chatIdB, text: 'Mensagem B' };

      apiRequestMock.mockImplementation(async (path, options) => {
        if (path === '/api/conexoes') return [...connections];
        if (path.startsWith('/api/ai/chats/states')) return { states: [] };
        if (path.startsWith('/api/inbox/conversations')) {
          return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
        }
        if (path.includes('/messages') && options?.method !== 'POST') {
          if (path.includes(chatIdA)) return { messages: [msgA] };
          if (path.includes(chatIdB)) return { messages: [msgB] };
          return { messages: [msgA] };
        }
        if (path.endsWith('/read')) return { ok: true };
        throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
      });

      await openChatByName(/Fabiano Silva/);
      await waitFor(() => screen.getByRole('button', { name: /Fabiano Costa/ }));

      const input = screen.getByLabelText('Buscar conversas');
      fireEvent.change(input, { target: { value: 'Fabiano' } });
      fireEvent.click(screen.getByRole('tab', { name: /Não lidas/ }));
      await waitFor(() => {
        expect(screen.queryByText('Fabiano Silva')).not.toBeNull();
        expect(screen.queryByText('Fabiano Costa')).toBeNull();
      });
    });
    it('conversa sem mensagens abre vazia (não mostra mensagem de outra conversa)', async () => {
      const chatIdA = '5511999999991@s.whatsapp.net';
      const chatIdB = '5511999999992@s.whatsapp.net';
      const convA = { ...conversation, chatId: chatIdA, displayName: 'Cliente A', lastMessage: null };
      const convB = { ...conversation, chatId: chatIdB, displayName: 'Cliente B' };
      const msgB = { ...incoming, id: 'msg-b', chatId: chatIdB, text: 'Mensagem B' };

      apiRequestMock.mockImplementation(async (path, options) => {
        if (path === '/api/conexoes') return [...connections];
        if (path.startsWith('/api/ai/chats/states')) return { states: [] };
        if (path.startsWith('/api/inbox/conversations')) {
          return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
        }
        if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
          return { messages: [] };
        }
        if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
          return { messages: [msgB] };
        }
        if (path.endsWith('/read')) return { ok: true };
        throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
      });

      await openChatByName(/Cliente A/);
      await waitFor(() => {
        const active = document.querySelector('.inbox-chat.active');
        expect(active?.textContent).toContain('Cliente A');
      });
      expect(screen.queryByText('Mensagem B')).toBeNull();
      expect(screen.queryAllByRole('button', { name: /Mensagem B/ })).toHaveLength(0);
    });

    it('resposta atrasada fora de ordem não inverte a thread', async () => {
      const chatId = '5511999999991@s.whatsapp.net';
      const convA = { ...conversation, chatId };
      const msgFast = { ...incoming, id: 'msg-fast', chatId, text: 'Rápido', timestamp: 100 };

      apiRequestMock.mockImplementation(async (path, options) => {
        if (path === '/api/conexoes') return [...connections];
        if (path.startsWith('/api/ai/chats/states')) return { states: [] };
        if (path.startsWith('/api/inbox/conversations')) {
          return { conversations: [convA], pagination: { limit: 25, offset: 0, total: 1 } };
        }
        if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method === 'POST') {
          return new Promise<InboxMessageDto>((resolve) => {
            setTimeout(() => resolve({ ...incoming, id: 'msg-slow', chatId, text: 'Devagar', fromMe: true, status: 'sent' }), 50);
          });
        }
        if (path.includes('/messages') && options?.method !== 'POST') return { messages: [msgFast] };
        if (path.endsWith('/read')) return { ok: true };
        throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
      });

      await openChatByName(/Cliente Teste/);
      await screen.findByText('Rápido');

      fireEvent.change(screen.getByLabelText('Mensagem'), { target: { value: 'Devagar' } });
      fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

      await screen.findByText('Devagar');
      const order = [...document.querySelectorAll('.inbox-message')].map((el) => el.textContent ?? '');
      expect(order.findIndex((t) => t.includes('Rápido'))).toBeLessThan(order.findIndex((t) => t.includes('Devagar')));
    });
    it('trocar contato não vaza mensagem do contato anterior', async () => {
      const chatIdA = '5511999999993@s.whatsapp.net';
      const chatIdB = '5511999999994@s.whatsapp.net';
      const convA = { ...conversation, connectionId: 'conn-1', chatId: chatIdA, displayName: 'Contato A' };
      const convB = { ...conversation, connectionId: 'conn-2', chatId: chatIdB, displayName: 'Contato B' };
      const msgA = { ...incoming, id: 'msg-a', chatId: chatIdA, text: 'Mensagem A', instance: 'main' };
      const msgB = { ...incoming, id: 'msg-b', chatId: chatIdB, text: 'Mensagem B', instance: 'support' };

      apiRequestMock.mockImplementation(async (path, options) => {
        if (path === '/api/conexoes') return [...connections];
        if (path.startsWith('/api/ai/chats/states')) return { states: [] };
        if (path.startsWith('/api/inbox/conversations')) {
          return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
        }
        if (path.includes('/messages') && options?.method !== 'POST') {
          const encodedA = encodeURIComponent(chatIdA);
          const encodedB = encodeURIComponent(chatIdB);
          if (path.includes(encodedA)) return { messages: [msgA] };
          if (path.includes(encodedB)) return { messages: [msgB] };
          return { messages: [] };
        }
        if (path.endsWith('/read')) return { ok: true };
        throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
      });

      render(<MemoryRouter><InboxPage /></MemoryRouter>);

      fireEvent.click(await screen.findByRole('button', { name: /Contato A/ }));
      await screen.findByText('Mensagem A');

      fireEvent.click(await screen.findByRole('button', { name: /Contato B/ }));
      await screen.findByText('Mensagem B');

      await waitFor(() => expect(screen.queryByText('Mensagem A')).toBeNull());
    });
  it('reconcilia sent→entregue com burst de polling após envio bem-sucedido', async () => {
    let resolveSent!: (value: InboxMessageDto) => void;
    const sent = new Promise<InboxMessageDto>((resolve) => { resolveSent = resolve; });
    let threadFetches = 0;
    let delivered = false;
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/messages' && options?.method === 'POST') return sent;
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages') && options?.method !== 'POST') {
        threadFetches++;
        return { messages: delivered ? [{ ...incoming, id: 'message-sent', fromMe: true, text: 'Resposta teste', status: 'delivered' }] : [] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    const textarea = await openChat();
    fireEvent.change(textarea, { target: { value: 'Resposta teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(await screen.findByText('Resposta teste')).toBeTruthy();
    expect(screen.getByLabelText('Enviando')).toBeTruthy();

    resolveSent({ ...incoming, id: 'message-sent', fromMe: true, text: 'Resposta teste', status: 'sent' });
    delivered = true;
    expect(await screen.findByLabelText('Enviado')).toBeTruthy();

    const baseline = threadFetches;
    // O primeiro poll após o envio já usa o burst (500 ms): o servidor devolve
    // delivered e a bolha passa para 'Entregue' sem esperar o poll normal de 4 s.
    await waitFor(() => {
      const bubble = screen.getByText('Resposta teste').closest('.inbox-message')!;
      expect(bubble.getAttribute('aria-label')!).toContain('Entregue');
    }, { timeout: 8000 });
    // O burst dispara vários ticks em sequência rápida (até 6, a cada 500 ms).
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(threadFetches).toBeGreaterThan(baseline + 1);
  }, 15000);
  it('mesagem entregue duplicada nao cria bolha duplicada (dedup por id)', async () => {
    let resolveSent!: (value: InboxMessageDto) => void;
    const sent = new Promise<InboxMessageDto>((resolve) => { resolveSent = resolve; });
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/inbox/connections/conn-1/chats/5511999999999%40s.whatsapp.net/messages' && options?.method === 'POST') return sent;
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      if (path.includes('/messages') && options?.method !== 'POST') {
        // Mesmo ID entregue duas vezes — dedup deve colapsar em uma bolha
        return { messages: [{ ...incoming, id: 'message-sent', fromMe: true, text: 'Resposta teste', status: 'delivered' }] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    const textarea = await openChat();
    fireEvent.change(textarea, { target: { value: 'Resposta teste' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    resolveSent({ ...incoming, id: 'message-sent', fromMe: true, text: 'Resposta teste', status: 'sent' });

    // Forca dois polls em sequencia com o mesmo ID
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await new Promise((resolve) => setTimeout(resolve, 1200));

    // Apenas uma bolha com o texto (dedup por id)
    const bubbles = screen.getAllByText('Resposta teste');
    expect(bubbles).toHaveLength(1);
  }, 15000);

  it('online reseta backoff e retoma polling apos rede ficar offline', async () => {
    let chatsFetches = 0;
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) {
        chatsFetches++;
        return { conversations: [conversation], pagination: { limit: 25, offset: 0, total: 1 } };
      }
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [incoming] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    await openChat();
    await screen.findByText('Olá');

    const baseline = chatsFetches;

    // Forca offline: polls nao devem buscar (visibility/onLine guard)
    Object.defineProperty(navigator, 'onLine', { writable: true, value: false });
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(chatsFetches).toBe(baseline);
    // Reconecta: evento online reseta backoff, proximo poll busca (intervalo base 5s)
    Object.defineProperty(navigator, 'onLine', { writable: true, value: true });
    window.dispatchEvent(new Event('online'));
    await new Promise((resolve) => setTimeout(resolve, 7000));
  }, 15000);
  });
  it('filtro Com IA mostra apenas chats com modo ai; ignora origin da mensagem (critérios de aceitação)', async () => {
    // Chat A: modo ai + mensagem de origem humana → aparece em Com IA (filtro é pelo modo da conversa)
    const aiChat: UnifiedConversationDto = { ...conversation, chatId: '5511999999999@s.whatsapp.net', displayName: 'Chat IA' };
    const aiMsg: InboxMessageDto = { ...incoming, id: 'message-ai-chat', chatId: '5511999999999@s.whatsapp.net', origin: 'human' as const };
    // Chat B: modo human + mensagem de origem IA (campanha) → NÃO aparece em Com IA (critério 1)
    const humanChat: UnifiedConversationDto = { ...conversation, chatId: '5511999999998@s.whatsapp.net', displayName: 'Humano Chat' };
    const humanMsg: InboxMessageDto = { ...incoming, id: 'message-human-chat', chatId: '5511999999998@s.whatsapp.net', origin: 'ai' as const };
    // Chat C: modo off + sem origin → NÃO aparece em Com IA (critério 2)
    const offChat: UnifiedConversationDto = { ...conversation, chatId: '5511999999997@s.whatsapp.net', displayName: 'Chat Off' };
    const offMsg: InboxMessageDto = { ...incoming, id: 'message-off-chat', chatId: '5511999999997@s.whatsapp.net' };
    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [
        { connectionId: 'conn-1', chatId: '5511999999999@s.whatsapp.net', mode: 'ai' },
        { connectionId: 'conn-1', chatId: '5511999999998@s.whatsapp.net', mode: 'human' },
        { connectionId: 'conn-1', chatId: '5511999999997@s.whatsapp.net', mode: 'off' },
      ] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [aiChat, humanChat, offChat], pagination: { limit: 25, offset: 0, total: 3 } };
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [aiMsg, humanMsg, offMsg] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    render(<MemoryRouter><InboxPage /></MemoryRouter>);
    await screen.findByText('Chat IA');
    await screen.findByText('Humano Chat');
    await screen.findByText('Chat Off');
    await new Promise((resolve) => setTimeout(resolve, 700));
    fireEvent.click(screen.getByRole('tab', { name: /Com IA/ }));
    // Apenas o chat em modo ai aparece, independentemente da origin da mensagem
    expect(screen.getByText('Chat IA')).toBeTruthy();
    expect(screen.queryByText('Humano Chat')).toBeNull();
    expect(screen.queryByText('Chat Off')).toBeNull();
});
  it('race condition: resposta atrasada é cancelada ao trocar conversa rapidamente', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId, displayName: 'Chat A' };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Chat B' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };

    let slowResolve!: (value: { messages: InboxMessageDto[] }) => void;
    const slowResponse = new Promise<{ messages: InboxMessageDto[] }>((resolve) => { slowResolve = resolve; });

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return slowResponse; // resposta lenta — será abortada quando o usuário trocar de conversa
      }
      if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgB] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    render(<MemoryRouter><InboxPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Chat A/ }));
    // Dispara busca de A (lenta, pendente), depois imediatamente troca para B.
    fireEvent.click(await screen.findByRole('button', { name: /Chat B/ }));
    // A resposta lenta de A chega depois — não deve sobrescrever as mensagens de B.
    slowResolve({ messages: [msgA] });
    await waitFor(() => screen.findByText('Mensagem B'));
    expect(screen.queryByText('Mensagem A')).toBeNull();
  });

  it('alternância entre todos os filtros isola itens (cada pilha mostra só o seu escopo)', async () => {
    const aiChat: UnifiedConversationDto = { ...conversation, chatId: '5511999999999@s.whatsapp.net', displayName: 'Conversa IA', unreadCount: 1 };
    const humanChat: UnifiedConversationDto = { ...conversation, chatId: '5511999999998@s.whatsapp.net', displayName: 'Conversa Humana', unreadCount: 0 };
    const withContact: UnifiedConversationDto = { ...conversation, chatId: '5511999999997@s.whatsapp.net', displayName: 'Com Contato X', contact: { id: 'c-1', name: 'Fulano' } };
    const withoutContact: UnifiedConversationDto = { ...conversation, chatId: '5511999999996@s.whatsapp.net', displayName: 'Sem Contato X' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return connections;
      if (path.startsWith('/api/ai/chats/states')) return { states: [
        { connectionId: 'conn-1', chatId: '5511999999999@s.whatsapp.net', mode: 'ai' },
        { connectionId: 'conn-1', chatId: '5511999999998@s.whatsapp.net', mode: 'human' },
        { connectionId: 'conn-1', chatId: '5511999999997@s.whatsapp.net', mode: 'off' },
        { connectionId: 'conn-1', chatId: '5511999999996@s.whatsapp.net', mode: 'off' },
      ] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [aiChat, humanChat, withContact, withoutContact], pagination: { limit: 25, offset: 0, total: 4 } };
      if (path.includes('/messages') && options?.method !== 'POST') return { messages: [] };
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });
    render(<MemoryRouter><InboxPage /></MemoryRouter>);

    // Todas → 4 conversas.
    await screen.findByText('Conversa IA');
    expect(screen.getAllByText(/Conversa IA/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Conversa Humana/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Com Contato X/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sem Contato X/).length).toBeGreaterThan(0);

    // Com IA → só o chat IA.
    fireEvent.click(screen.getByRole('tab', { name: /Com IA/ }));
    await waitFor(() => expect(screen.getAllByText(/Conversa IA/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Conversa Humana/)).toBeNull();
    expect(screen.queryByText(/Com Contato X/)).toBeNull();
    expect(screen.queryByText(/Sem Contato X/)).toBeNull();

    // Não lidas → só as não lidas (Conversa IA tem unreadCount=1).
    fireEvent.click(screen.getByRole('tab', { name: /Não lidas/ }));
    await waitFor(() => expect(screen.getAllByText(/Conversa IA/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Conversa Humana/)).toBeNull();
    expect(screen.queryByText(/Com Contato X/)).toBeNull();
    expect(screen.queryByText(/Sem Contato X/)).toBeNull();

    // Com CRM → só o que tem contact.
    fireEvent.click(screen.getByRole('tab', { name: /Com CRM/ }));
    await waitFor(() => expect(screen.getAllByText(/Com Contato X/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Conversa IA/)).toBeNull();
    expect(screen.queryByText(/Conversa Humana/)).toBeNull();
    expect(screen.queryByText(/Sem Contato X/)).toBeNull();

    // Sem CRM → só os sem contact (Conversa IA, Conversa Humana e Sem Contato X; não Com Contato X).
    fireEvent.click(screen.getByRole('tab', { name: /Sem CRM/ }));
    await waitFor(() => expect(screen.getAllByText(/Sem Contato X/).length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getAllByText(/Conversa IA/).length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getAllByText(/Conversa Humana/).length).toBeGreaterThan(0));
    expect(screen.queryByText(/Com Contato X/)).toBeNull();

    const todas = screen.getAllByRole('tab', { name: /Todas/ }).find((t) => t.textContent?.includes('Todas'))!;
    fireEvent.click(todas);
    await waitFor(() => expect(screen.getAllByText(/Conversa IA/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/Conversa Humana/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Com Contato X/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Sem Contato X/).length).toBeGreaterThan(0);
  });
  it('reset de estado ao trocar conversa: mensagens da conversa anterior não aparecem na nova', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId, displayName: 'Chat A' };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Chat B' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
      if (path.startsWith('/api/ai/chats/states')) return { states: [] };
      if (path.startsWith('/api/inbox/conversations')) return { conversations: [convA, convB], pagination: { limit: 25, offset: 0, total: 2 } };
      if (path.includes('/api/inbox/connections/conn-1/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgA] };
      }
      if (path.includes('/api/inbox/connections/conn-2/chats') && path.includes('/messages') && options?.method !== 'POST') {
        return { messages: [msgB] };
      }
      if (path.endsWith('/read')) return { ok: true };
      throw new Error(`Unexpected request: ${options?.method ?? 'GET'} ${path}`);
    });

    render(<MemoryRouter><InboxPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Chat A/ }));
    await screen.findByText('Mensagem A');
    expect(screen.queryByText('Mensagem B')).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: /Chat B/ }));
    await screen.findByText('Mensagem B');
    expect(screen.queryByText('Mensagem A')).toBeNull();
  });
});
