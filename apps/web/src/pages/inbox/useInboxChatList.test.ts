import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { UnifiedConversationDto, UnifiedConversationsPageDto } from '@avantcrm/contracts';
import { useInboxChatList, mergeConversationPages } from './useInboxChatList';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../../lib/api', () => ({
  apiRequest: apiRequestMock,
  apiUrl: (path: string) => path,
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
}));

function conversation(timestamp: number, text: string): UnifiedConversationDto {
  return {
    chatId: '5551999309404@s.whatsapp.net', connectionId: 'conn-1', displayName: 'eu mesmo',
    isGroup: false, lastMessage: {
      id: `m-${timestamp}`, instance: 'teste', chatId: '5551999309404@s.whatsapp.net',
      sender: { id: 'self' }, fromMe: true, type: 'text', timestamp, text,
    },
    instanceColor: '#FF6A2B', instancePhone: null, instanceName: 'teste', icon: 'whatsapp',
    totalMessages: 1, contact: null,
  };
}

describe('mergeConversationPages', () => {
  it('deduplica páginas sobrepostas e mantém a última versão da conversa', () => {
    const merged = mergeConversationPages([conversation(100, 'antiga')], [conversation(200, 'nova')]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.lastMessage?.text).toBe('nova');
  });

  it('mantém conversas de conexões diferentes separadas', () => {
    const other = { ...conversation(200, 'outra conexão'), connectionId: 'conn-2' };
    expect(mergeConversationPages([conversation(100, 'antiga')], [other])).toHaveLength(2);
  });
});

describe('useInboxChatList — busca', () => {
  const activeConnRef = { current: null as string | null };
  const chatsLenRef = { current: 0 as number };
  const searchInputRef = { current: null as HTMLInputElement | null };
  const setSearchQuery = vi.fn();
  const setPageError = vi.fn();

  function renderHookWithDeps(searchQuery: string, activeConnectionId: string | null = null) {
    return renderHook(() => useInboxChatList({
      activeConnectionId,
      searchQuery,
      setSearchQuery,
      setPageError,
      activeConnRef,
      chatsLenRef,
      searchInputRef,
    }));
  }

  beforeEach(() => {
    activeConnRef.current = null;
    chatsLenRef.current = 0;
    searchInputRef.current = null;
    setSearchQuery.mockClear();
    setPageError.mockClear();
    apiRequestMock.mockReset();
  });

  afterEach(() => {
    apiRequestMock.mockReset();
  });

  it('busca reseta a lista e refetch a página 1 (offset 0)', async () => {
    const page1: UnifiedConversationsPageDto = {
      conversations: [conversation(100, 'pagina 1')],
      pagination: { limit: 25, offset: 0, total: 1 },
    };
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/conexoes') return [];
      if (path.startsWith('/api/inbox/conversations')) return page1;
      throw new Error(`Unexpected: ${path}`);
    });

    const { result } = renderHookWithDeps('Fabiano', null);

    // Aguarda efeitos de mount (fetchConnections + fetchChatsPage com activeConnectionId=null → omnichannel carrega 1 conversa)
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Após mount com connectionId=null, fetchChatsPage já populou chats (1 chamada ao mock)
    expect(result.current.chats).toHaveLength(1);
    const callsBefore = apiRequestMock.mock.calls.length;

    // Simula mudança de busca: handleSearchChange dispara refetch da página 1
    await act(async () => {
      result.current.handleSearchChange({ target: { value: 'Fabiano' } } as React.ChangeEvent<HTMLInputElement>);
      await Promise.resolve();
      await Promise.resolve();
    });

    // Verifica que uma nova requisição foi feita para a lista de conversas com offset 0 (página 1)
    expect(apiRequestMock.mock.calls.length).toBeGreaterThan(callsBefore);
    expect(apiRequestMock.mock.calls.at(-1)![0]).toContain('/api/inbox/conversations?limit=25&offset=0');
  });

  it('descarte de resposta antiga: resposta de busca antiga não sobrescreve a nova', async () => {
    const page1: UnifiedConversationsPageDto = {
      conversations: [conversation(100, 'antiga')],
      pagination: { limit: 25, offset: 0, total: 1 },
    };
    const page2: UnifiedConversationsPageDto = {
      conversations: [conversation(200, 'nova')],
      pagination: { limit: 25, offset: 0, total: 1 },
    };

    let resolvePage1!: (value: UnifiedConversationsPageDto) => void;
    let resolvePage2!: (value: UnifiedConversationsPageDto) => void;

    let callCount = 0;
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/conexoes') return [];
      if (path.startsWith('/api/inbox/conversations')) {
        callCount += 1;
        if (callCount === 1) {
          return new Promise<UnifiedConversationsPageDto>((res) => { resolvePage1 = res; });
        }
        return new Promise<UnifiedConversationsPageDto>((res) => { resolvePage2 = res; });
      }
      throw new Error(`Unexpected: ${path}`);
    });

    const { result } = renderHookWithDeps('Fabiano', null);

    // Primeira busca (resolve devagar)
    act(() => {
      result.current.handleSearchChange({ target: { value: 'Fabiano' } } as React.ChangeEvent<HTMLInputElement>);
    });

    // Segunda busca (deve prevalecer)
    act(() => {
      result.current.handleSearchChange({ target: { value: 'Novo' } } as React.ChangeEvent<HTMLInputElement>);
    });

    // Resolve a resposta antiga primeiro (deve ser descartada porque seq mudou)
    resolvePage1(page1);
    await act(async () => { await Promise.resolve(); });

    // Resolve a resposta nova (deve prevalecer porque seq é o atual)
    resolvePage2(page2);
    await act(async () => { await Promise.resolve(); });

    // A lista deve conter apenas a resposta nova
    expect(result.current.chats).toHaveLength(1);
    expect(result.current.chats[0]?.lastMessage?.text).toBe('nova');
  });
});
