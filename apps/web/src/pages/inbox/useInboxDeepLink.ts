import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import type {
  ChannelConnectionDto,
  InboxChatSummaryDto,
  InboxMessageDto,
  UnifiedConversationDto,
  UnifiedConversationsPageDto,
} from '@avantcrm/contracts';

/**
 * URL ↔ estado do inbox + deep-link ?chat= (extraído do InboxPage na rodada 4).
 *
 * Contrato: a URL é fonte da verdade para canal/conversa/busca. Este hook
 * sincroniza estado→URL, resolve deep-links fora da 1ª página via fetch
 * dedicado e publica banner quando o alvo não existe (harden, rodada 2).
 * Ordem dos efeitos importa: estado→URL NÃO pode apagar o chat= antes da
 * tentativa do deep-link (corrida no flip de connectionsLoaded).
 */

export interface UseInboxDeepLinkDeps {
  connectionsLoaded: boolean;
  connections: ChannelConnectionDto[];
  activeConnectionId: string | null;
  setActiveConnectionId: (id: string | null) => void;
  searchQuery: string;
  chats: UnifiedConversationDto[];
  setChats: React.Dispatch<React.SetStateAction<UnifiedConversationDto[]>>;
  selectedChat: UnifiedConversationDto | null;
  setSelectedChat: (chat: UnifiedConversationDto | null) => void;
  setSendError: (error: string | null) => void;
  setMessages: React.Dispatch<React.SetStateAction<InboxMessageDto[]>>;
  msgCacheRef: RefObject<Map<string, InboxMessageDto[]>>;
  stickToBottomRef: MutableRefObject<boolean>;
}

export function useInboxDeepLink(deps: UseInboxDeepLinkDeps) {
  const {
    connectionsLoaded,
    connections,
    activeConnectionId,
    setActiveConnectionId,
    searchQuery,
    chats,
    setChats,
    selectedChat,
    setSelectedChat,
    setSendError,
    setMessages,
    msgCacheRef,
    stickToBottomRef,
  } = deps;

  const [searchParams, setSearchParams] = useSearchParams();
  const urlChatId = searchParams.get('chat');
  const urlCanal = searchParams.get('canal');

  // Harden (rodada 2): deep-link ?chat= que não resolve — chave do alvo falho,
  // pra mostrar aviso visível em vez de silêncio.
  const [deepLinkErrorKey, setDeepLinkErrorKey] = useState<string | null>(null);
  const urlSyncRef = useRef(true);

  // Sincroniza estado → URL com replace (sem loop): canal, busca, conversa
  useEffect(() => {
    if (!connectionsLoaded) return;
    const next = new URLSearchParams(searchParams);
    const canalVal = activeConnectionId === null ? 'all' : activeConnectionId;
    if (next.get('canal') !== canalVal) next.set('canal', canalVal);
    if (searchQuery) {
      if (next.get('busca') !== searchQuery) next.set('busca', searchQuery);
    } else if (next.has('busca')) next.delete('busca');
    if (next.has('q')) next.delete('q');
    const chatVal = selectedChat?.chatId ?? null;
    if (chatVal) {
      if (next.get('chat') !== chatVal) next.set('chat', chatVal);
      // Rodada 9: a URL acompanha a CONEXÃO da conversa aberta (só canal específico;
      // omnichannel 'all' com conversa selecionada não força canal).
      const selConn = selectedChat?.connectionId ?? null;
      if (selConn && selConn !== canalVal) next.set('canal', selConn);
    } else if (next.has('chat') && urlSyncRef.current && deepLinkFetchedRef.current && !processingDeepLinkRef.current && !deepLinkErrorRef.current && urlCanal === canalVal) {
      // só limpa quando sincronização permitida (não durante popstate inicial)
      // Harden (rodada 2): o chat= só sai da URL depois que o deep-link já foi
      // tentado e encerrado sem erro. Antes disso (corrida no flip de
      // connectionsLoaded) apagar aqui cancelaria o fetch e sumiria o erro.
      // Rodada 9: clique no chip troca activeConnectionId antes da URL;
      // enquanto urlCanal ≠ canalVal o chat= fica p/ o deep-link resolver
      // a mesma conversa na nova conexão (não some na troca de canal).
      next.delete('chat');
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnectionId, searchQuery, selectedChat?.chatId, connectionsLoaded]);

  // INBOX-191: deep-link ?chat= fora da 1ª página → fetch dedicado por id e seleciona.
  // q = chatId usa a busca do Baileygate (sem endpoint dedicado por id no contrato atual);
  // alvos: lista omnichannel e, se houver canal ativo, a lista daquele canal.
  const deepLinkFetchedRef = useRef<string | null>(null);
  // Harden (rodada 2): erro do deep-link persistido em ref + state, e flag
  // "processando" para o efeito estado→URL não apagar o chat= na largada.
  const deepLinkErrorRef = useRef<string | null>(null);
  const processingDeepLinkRef = useRef(false);
  useEffect(() => {
    if (!urlChatId || !connectionsLoaded) return;
    // Honra a connectionId solicitada (canal ativo ou omnichannel) para não cruzar
    // conversas com mesmo chatId entre conexões.
    // Canal solicitado pela URL (fonte da verdade; evita race com activeConnRef).
    // 'all' significa omnichannel (sem canal específico).
    const deepLinkConnId = urlCanal && urlCanal !== 'all' ? urlCanal : null;
    const deepLinkKey = `${urlChatId}|${deepLinkConnId ?? ''}`;
    processingDeepLinkRef.current = true;
    if (deepLinkErrorRef.current !== deepLinkKey) { deepLinkErrorRef.current = null; setDeepLinkErrorKey(null); }
    if (selectedChat?.chatId === urlChatId && (!deepLinkConnId || selectedChat.connectionId === deepLinkConnId)) { processingDeepLinkRef.current = false; return; }
    const found = chats.find((c) => c.chatId === urlChatId && (!deepLinkConnId || c.connectionId === deepLinkConnId));
    if (found) {
      setSelectedChat(found);
      setSendError(null);
      const cached = msgCacheRef.current?.get(`${found.connectionId ?? ''}|${found.chatId}`);
      setMessages(cached ?? []);
      stickToBottomRef.current = true;
      deepLinkFetchedRef.current = deepLinkKey;
      processingDeepLinkRef.current = false;
      return;
    }
    // Rodada 9: fetch já feito p/ esta chave exata — não refaz (evita corrida
    // com a seleção local do clique enquanto a URL ainda sincroniza).
    if (deepLinkFetchedRef.current === deepLinkKey) {
      if (deepLinkErrorRef.current === deepLinkKey) setDeepLinkErrorKey(deepLinkKey);
      processingDeepLinkRef.current = false;
      return;
    }
    // Erro já registrado p/ este alvo: republica (o re-run pode ter zerado o state).
    if (deepLinkErrorRef.current === deepLinkKey) setDeepLinkErrorKey(deepLinkKey);
    deepLinkFetchedRef.current = deepLinkKey;
    let cancelled = false;
    void (async () => {
      const targets: Array<() => Promise<UnifiedConversationDto | null>> = [];
      if (deepLinkConnId) {
        // Canal definido: consulta primeiro apenas esse canal.
        targets.push(async () => {
          const qs = new URLSearchParams({ limit: '100', offset: '0', q: urlChatId });
          const data = await apiRequest<{ chats: InboxChatSummaryDto[] }>(`/api/inbox/connections/${encodeURIComponent(deepLinkConnId)}/chats?${qs}`);
          const base = data.chats.find((c) => c.chatId === urlChatId);
          if (!base) return null;
          const conn = connections.find((c) => c.id === deepLinkConnId);
          return {
            ...base,
            connectionId: deepLinkConnId,
            instanceColor: conn?.color ?? 'var(--conn-fallback)',
            instancePhone: conn?.phone ?? null,
            instanceName: conn?.name ?? 'WhatsApp',
            icon: 'whatsapp' as const,
          };
        });
        // Omnichannel como fallback, filtrando pela connectionId solicitada.
        targets.push(async () => {
          const qs = new URLSearchParams({ limit: '100', offset: '0', q: urlChatId });
          const data = await apiRequest<UnifiedConversationsPageDto>(`/api/inbox/conversations?${qs}`);
          return data.conversations.find((c) => c.chatId === urlChatId && c.connectionId === deepLinkConnId) ?? null;
        });
      } else {
        // Omnichannel sem canal: busca direta por id.
        targets.push(async () => {
          const qs = new URLSearchParams({ limit: '100', offset: '0', q: urlChatId });
          const data = await apiRequest<UnifiedConversationsPageDto>(`/api/inbox/conversations?${qs}`);
          return data.conversations.find((c) => c.chatId === urlChatId) ?? null;
        });
      }
      for (const fetchOne of targets) {
        try {
          const conversation = await fetchOne();
          if (cancelled || !conversation) continue;
          // Rejeita conexão divergente antes de selecionar (garante o canal solicitado).
          if (deepLinkConnId && conversation.connectionId !== deepLinkConnId) continue;
          setSelectedChat(conversation);
          setSendError(null);
          const cached = msgCacheRef.current?.get(`${conversation.connectionId ?? ''}|${conversation.chatId}`);
          setMessages(cached ?? []);
          stickToBottomRef.current = true;
          setChats((prev) => (prev.some((c) => `${c.connectionId ?? ''}|${c.chatId}` === `${conversation.connectionId ?? ''}|${conversation.chatId}`) ? prev : [conversation, ...prev]));
          return;
        } catch {
          // tenta o próximo alvo / mantém a lista
        }
      }
      // Harden: deep-link que não resolveu vira aviso visível (não some em silêncio).
      if (!cancelled) { deepLinkErrorRef.current = deepLinkKey; setDeepLinkErrorKey(deepLinkKey); processingDeepLinkRef.current = false; }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlChatId, urlCanal, chats, selectedChat?.chatId, selectedChat?.connectionId, connectionsLoaded, activeConnectionId]);

  // Deep-link sai da URL (popstate limpa chat=) ou resolve: libera a trava.
  useEffect(() => {
    if (!urlChatId) processingDeepLinkRef.current = false;
  }, [urlChatId]);

  // INBOX-195: mudanças de canal na URL (sem mudar conversa) sincronizam a conexão ativa,
  // incluindo popstate entre ?chat=X&canal=conn-1/conn-2 com mesmo chatId.
  // Não escreve de volta para a URL (evita loop com o efeito estado→URL).
  const lastSyncUrlRef = useRef<string | null>(null);
  useEffect(() => {
    if (!connectionsLoaded) return;
    const urlKey = `${urlCanal ?? ''}|${urlChatId ?? ''}`;
    if (lastSyncUrlRef.current === urlKey) return;
    lastSyncUrlRef.current = urlKey;

    // Sem conversa na URL: apenas sincroniza o canal (ou 'all' → omnichannel).
    if (!urlChatId) {
      if (urlCanal === 'all') {
        if (activeConnectionId !== null) setActiveConnectionId(null);
      } else if (urlCanal && connections.some((c) => c.id === urlCanal) && activeConnectionId !== urlCanal) {
        setActiveConnectionId(urlCanal);
      }
      return;
    }

    // Há conversa na URL: garante que o canal solicitado esteja ativo antes do deep link.
    if (urlCanal !== 'all' && urlCanal && connections.some((c) => c.id === urlCanal) && activeConnectionId !== urlCanal) {
      setActiveConnectionId(urlCanal);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlCanal, urlChatId, connectionsLoaded, connections]);

  // Back/forward do browser: URL é fonte da verdade
  useEffect(() => {
    const onPop = () => {
      if (!urlChatId && selectedChat) {
        urlSyncRef.current = false;
        setSelectedChat(null);
        setMessages([]);
        setTimeout(() => { urlSyncRef.current = true; }, 0);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlChatId, selectedChat?.chatId]);

  const dismissDeepLinkError = () => {
    deepLinkErrorRef.current = null;
    deepLinkFetchedRef.current = null;
    processingDeepLinkRef.current = false;
    setDeepLinkErrorKey(null);
  };

  const resetDeepLinkProcessed = useCallback(() => {
    deepLinkFetchedRef.current = null;
    deepLinkErrorRef.current = null;
    processingDeepLinkRef.current = false;
  }, []);

  return { deepLinkErrorKey, dismissDeepLinkError, urlChatId, urlCanal, resetDeepLinkProcessed };
}
