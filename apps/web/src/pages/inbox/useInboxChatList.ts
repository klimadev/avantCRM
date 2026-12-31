import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type {
  ChannelConnectionDto, InboxChatSummaryDto, InboxSyncStateDto,
  UnifiedConversationDto, UnifiedConversationsPageDto,
} from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { CHAT_LIMIT } from './inboxUtils';

/** Paginação por offset pode repetir uma conversa quando sua última mensagem muda
 * de posição entre páginas. A identidade composta é a única dona da linha. */
export function mergeConversationPages(
  previous: UnifiedConversationDto[],
  incoming: UnifiedConversationDto[],
): UnifiedConversationDto[] {
  const merged = new Map(previous.map((chat) => [`${chat.connectionId ?? ''}|${chat.chatId}`, chat]));
  for (const item of incoming) merged.set(`${item.connectionId ?? ''}|${item.chatId}`, item);
  return [...merged.values()].sort((a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0));
}

/**
 * Conexões + lista de conversas do inbox (extraído do InboxPage na rodada 12):
 * carrega conexões, pagina a lista (omnichannel ou por canal) e mantém
 * o estado de sincronização por conexão. A busca textual é client-side na
 * página (o `q` do gate não casa o displayName do CRM). A restauração do
 * canal inicial (URL/localStorage) permanece na página/deep-link.
 */
export interface UseInboxChatListDeps {
  activeConnectionId: string | null;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  setPageError: (error: string | null) => void;
  activeConnRef: RefObject<string | null>;
  chatsLenRef: RefObject<number>;
  searchInputRef: RefObject<HTMLInputElement | null>;
}

export function useInboxChatList(deps: UseInboxChatListDeps) {
  const {
    activeConnectionId, searchQuery, setSearchQuery, setPageError,
    activeConnRef, chatsLenRef, searchInputRef,
  } = deps;


  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [chats, setChats] = useState<UnifiedConversationDto[]>([]);
  const [chatsTotal, setChatsTotal] = useState(0);
  const [loadingConnections, setLoadingConnections] = useState(false);
  const [loadingChats, setLoadingChats] = useState(false);
  const [connectionsLoaded, setConnectionsLoaded] = useState(false);
  const [syncByConnection, setSyncByConnection] = useState<Record<string, InboxSyncStateDto>>({});
  const activeConnection = useMemo(() => connections.find((c) => c.id === activeConnectionId) ?? null, [connections, activeConnectionId]);
  const chatsInFlightRef = useRef(false);
  // AbortController da busca de chats em voo — abortado sempre que uma nova
  // busca começa (troca de canal/filtro, paginação, busca textual), para que
  // respostas antigas nunca sobrescrevam a mais recente.
  const chatsControllerRef = useRef<AbortController | null>(null);
  // Guarda de sequência: polling/load-more/busca concorrem; resposta antiga
  // nunca sobrescreve a mais nova (era fonte de lista/contadores oscilando).
  const chatsFetchSeqRef = useRef(0);

  const fetchConnections = useCallback(async () => {
    setLoadingConnections(true);
    setPageError(null);
    try {
      const data = await apiRequest<ChannelConnectionDto[]>('/api/conexoes');
      setConnections(data);
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setLoadingConnections(false);
      setConnectionsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void fetchConnections();
  }, [fetchConnections]);

  // A lista é buscada SEM `q`: o gate/Baileygate não casa o `displayName`
  // resolvido no CRM (contato salvo > nome WhatsApp), então "Fabiano" voltava
  // vazio do servidor. A busca textual filtra client-side sobre os dados já
  // carregados (InboxPage.filteredChats), paginando até completar (abaixo).
  const fetchChatsPage = useCallback(async (append = false) => {
    const connectionId = activeConnRef.current;
    const seq = ++chatsFetchSeqRef.current;
    const isCurrent = () => seq === chatsFetchSeqRef.current;
    // Abort a busca anterior (troca de canal/filtro/paginação/busca): respostas
    // antigas nunca escrevem sobre a mais recente.
    chatsControllerRef.current?.abort();
    const controller = new AbortController();
    chatsControllerRef.current = controller;
    if (connectionId === null) {
      setLoadingChats(true);
      try {
        const qs = new URLSearchParams({
          limit: String(CHAT_LIMIT),
          offset: String(append ? chatsLenRef.current : 0),
        });
        const data = await apiRequest<UnifiedConversationsPageDto>(`/api/inbox/conversations?${qs}`, { signal: controller.signal });
        if (!isCurrent()) return;
        if (data.syncByConnection) setSyncByConnection(data.syncByConnection);
        setChats((prev) => {
          const next = mergeConversationPages(prev, data.conversations);
          chatsLenRef.current = next.length;
          return next;
        });
        setChatsTotal(data.pagination.total);
      } catch (error) {
        if (!append && isCurrent() && !(error instanceof DOMException && error.name === 'AbortError')) setPageError(errorMessage(error));
      } finally {
        if (isCurrent()) setLoadingChats(false);
      }
      return;
    }
    if (!connectionId) return;
    setLoadingChats(true);
    try {
      const qs = new URLSearchParams({
        limit: String(CHAT_LIMIT),
        offset: String(append ? chatsLenRef.current : 0),
      });
      const data = await apiRequest<{ chats: InboxChatSummaryDto[]; pagination: { limit: number; offset: number; total: number }; sync?: InboxSyncStateDto }>(
        `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats?${qs}`,
        { signal: controller.signal },
      );
      if (!isCurrent()) return;
      if (data.sync) setSyncByConnection((prev) => ({ ...prev, [connectionId]: data.sync! }));
      const enriched: UnifiedConversationDto[] = data.chats.map((chat) => ({
        ...chat,
        connectionId,
        instanceColor: activeConnection?.color ?? 'var(--conn-fallback)',
        instancePhone: activeConnection?.phone ?? null,
        instanceName: activeConnection?.name ?? 'WhatsApp',
        icon: 'whatsapp' as const,
      }));
      setChats((prev) => {
        const next = mergeConversationPages(prev, enriched);
        chatsLenRef.current = next.length;
        return next;
      });
      setChatsTotal(data.pagination.total);
    } catch (error) {
      if (!append && isCurrent() && !(error instanceof DOMException && error.name === 'AbortError')) setPageError(errorMessage(error));
    } finally {
      if (isCurrent()) setLoadingChats(false);
    }
  }, [activeConnection]);

  useEffect(() => {
    void fetchChatsPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchChatsPage lê refs de valor atuais; busca é client-side, não refetch
  }, [activeConnectionId]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    // Digitar/limpar busca reseta a lista carregada e re-fetch a página 1
    // para que o filtro client-side nunca veja resíduo de outra página/
    // conexão. O guard de sequência descarta respostas antigas.
    setSearchQuery(event.target.value);
    setChats([]);
    chatsLenRef.current = 0;
    setChatsTotal(0);
    void fetchChatsPage();
    if (event.target.value === '') {
      searchInputRef.current?.focus();
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setChats([]);
    chatsLenRef.current = 0;
    setChatsTotal(0);
    void fetchChatsPage();
    searchInputRef.current?.focus();
  };

  const handleLoadMoreChats = useCallback(() => {
    if (chatsInFlightRef.current || chatsLenRef.current >= chatsTotal || chatsLenRef.current === 0) return;
    chatsInFlightRef.current = true;
    void fetchChatsPage(true).finally(() => {
      chatsInFlightRef.current = false;
    });
  }, [fetchChatsPage, chatsTotal]);

  // Com busca ativa, pagina até cobrir o total para o filtro client-side poder
  // encontrar conversa fora da primeira página (endpoint/paginação existentes).
  useEffect(() => {
    if (!searchQuery.trim()) return;
    if (chats.length === 0 || chats.length >= chatsTotal) return;
    handleLoadMoreChats();
  }, [searchQuery, chats.length, chatsTotal, handleLoadMoreChats]);

  return { connections, setConnections, chats, setChats, chatsTotal, setChatsTotal, loadingConnections, loadingChats, connectionsLoaded, syncByConnection, fetchConnections, fetchChatsPage, handleSearchChange, handleClearSearch, handleLoadMoreChats };
}
