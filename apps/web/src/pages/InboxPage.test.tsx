import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChannelConnectionDto, InboxMessageDto, UnifiedConversationDto, UserDto } from '@avantcrm/contracts';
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
  role: { id: 'role-owner', name: 'Dono', level: 4, dataScope: 'ALL', permissions: ['campaigns.view', 'campaigns.manage'] },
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
    await screen.findByText('Mensagem B');
    expect(screen.queryByText('Mensagem A')).toBeNull();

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
    await screen.findByText('Mensagem B');
    expect(screen.queryByText('Mensagem A')).toBeNull();
  });

  it('troca de canal com mesmo chatId atualiza mensagens e linha ativa (via ChannelSwitcher)', async () => {
    const chatId = '5511999999999@s.whatsapp.net';
    const convA = { ...conversation, connectionId: 'conn-1', chatId };
    const convB = { ...conversation, connectionId: 'conn-2', chatId, displayName: 'Suporte' };
    const msgA = { ...incoming, id: 'msg-a', chatId, text: 'Mensagem A', instance: 'main' };
    const msgB = { ...incoming, id: 'msg-b', chatId, text: 'Mensagem B', instance: 'support' };

    apiRequestMock.mockImplementation(async (path: string, options?: { method?: string }) => {
      if (path === '/api/conexoes') return [...connections];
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
    await screen.findByText('Mensagem B');
    expect(screen.queryByText('Mensagem A')).toBeNull();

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
    await screen.findByText('Mensagem B');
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
});
