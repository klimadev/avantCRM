import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type {
  ChannelConnectionDto, InboxChatSummaryDto, InboxSyncStateDto,
  UnifiedConversationDto, UnifiedConversationsPageDto,
} from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { CHAT_LIMIT, SEARCH_DEBOUNCE_MS } from './inboxUtils';

/**
 * Conexões + lista de conversas do inbox (extraído do InboxPage na rodada 12):
 * carrega conexões, pagina/busca a lista (omnichannel ou por canal) e mantém
 * o estado de sincronização por conexão. A restauração do canal inicial
 * (URL/localStorage) permanece na página/deep-link.
 */

export interface UseInboxChatListDeps {
  activeConnectionId: string | null;
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  setPageError: (error: string | null) => void;
  activeConnRef: RefObject<string | null>;
  searchQueryRef: RefObject<string>;
  chatsLenRef: RefObject<number>;
  searchInputRef: RefObject<HTMLInputElement | null>;
}

export function useInboxChatList(deps: UseInboxChatListDeps) {
  const {
    activeConnectionId, searchQuery, setSearchQuery, setPageError,
    activeConnRef, searchQueryRef, chatsLenRef, searchInputRef,
  } = deps;


  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [chats, setChats] = useState<UnifiedConversationDto[]>([]);
  const [chatsTotal, setChatsTotal] = useState(0);
  const [loadingConnections, setLoadingConnections] = useState(false);
  const [loadingChats, setLoadingChats] = useState(false);
  const [connectionsLoaded, setConnectionsLoaded] = useState(false);
  const [syncByConnection, setSyncByConnection] = useState<Record<string, InboxSyncStateDto>>({});
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeConnection = useMemo(() => connections.find((c) => c.id === activeConnectionId) ?? null, [connections, activeConnectionId]);
  const chatsInFlightRef = useRef(false);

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

  const fetchChatsPage = useCallback(async (append = false) => {
    const connectionId = activeConnRef.current;
    const q = searchQueryRef.current;
    if (connectionId === null) {
      setLoadingChats(true);
      try {
        const qs = new URLSearchParams({
          limit: String(CHAT_LIMIT),
          offset: String(append ? chatsLenRef.current : 0),
          q,
        });
        const data = await apiRequest<UnifiedConversationsPageDto>(`/api/inbox/conversations?${qs}`);
        if (data.syncByConnection) setSyncByConnection(data.syncByConnection);
        if (append) {
          setChats((prev) => [...prev, ...data.conversations]);
        } else {
          setChats((prev) => {
            const merged = new Map(prev.map((chat) => [`${chat.connectionId ?? ''}|${chat.chatId}`, chat]));
            for (const item of data.conversations) merged.set(`${item.connectionId ?? ''}|${item.chatId}`, item);
            return [...merged.values()].sort(
              (a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0),
            );
          });
        }
        setChatsTotal(data.pagination.total);
      } catch (error) {
        if (!append) setPageError(errorMessage(error));
      } finally {
        setLoadingChats(false);
      }
      return;
    }
    if (!connectionId) return;
    setLoadingChats(true);
    try {
      const qs = new URLSearchParams({
        limit: String(CHAT_LIMIT),
        offset: String(append ? chatsLenRef.current : 0),
        q,
      });
      const data = await apiRequest<{ chats: InboxChatSummaryDto[]; pagination: { limit: number; offset: number; total: number }; sync?: InboxSyncStateDto }>(
        `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats?${qs}`,
      );
      if (data.sync) setSyncByConnection((prev) => ({ ...prev, [connectionId]: data.sync! }));
        const enriched: UnifiedConversationDto[] = data.chats.map((chat) => ({
        ...chat,
        connectionId,
        instanceColor: activeConnection?.color ?? 'var(--conn-fallback)',
        instancePhone: activeConnection?.phone ?? null,
        instanceName: activeConnection?.name ?? 'WhatsApp',
        icon: 'whatsapp' as const,
      }));
      if (append) {
        setChats((prev) => [...prev, ...enriched]);
        } else {
          setChats((prev) => {
            const merged = new Map(prev.map((chat) => [`${chat.connectionId ?? ''}|${chat.chatId}`, chat]));
            for (const item of enriched) merged.set(`${item.connectionId ?? ''}|${item.chatId}`, item);
            return [...merged.values()].sort(
              (a, b) => (b.lastMessage?.timestamp ?? 0) - (a.lastMessage?.timestamp ?? 0),
            );
          });
        }
      setChatsTotal(data.pagination.total);
    } catch (error) {
      if (!append) setPageError(errorMessage(error));
    } finally {
      setLoadingChats(false);
    }
  }, [activeConnection]);

  useEffect(() => {
    void fetchChatsPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetchChatsPage lê refs de valor atuais
  }, [activeConnectionId, searchQuery]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setChats([]);
      setChatsTotal(0);
      void fetchChatsPage();
    }, SEARCH_DEBOUNCE_MS);
    if (event.target.value === '') {
      searchInputRef.current?.focus();
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setChats([]);
    setChatsTotal(0);
    clearTimeout(searchDebounceRef.current ?? undefined);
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

  return { connections, setConnections, chats, setChats, chatsTotal, setChatsTotal, loadingConnections, loadingChats, connectionsLoaded, syncByConnection, fetchConnections, fetchChatsPage, handleSearchChange, handleClearSearch, handleLoadMoreChats };
}
