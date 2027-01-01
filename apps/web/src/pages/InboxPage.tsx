import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChannelSwitcher } from '../components/ChannelSwitcher';
import { UnifiedConversationList } from '../components/UnifiedConversationList';
import { Icon } from '../components/Icon';
import { InboxAvatar } from '../components/InboxAvatar';
import { InboxSyncBanner } from '../components/InboxSyncBanner';
import { InboxContactPanel } from '../components/InboxContactPanel';
import { InboxComposer, type ComposerQuotedReply } from '../components/InboxComposer';
import { AiChatControl, aiStateLabel } from '../components/ai/AiChatControl';
import { AiTestChat } from '../components/ai/AiTestChat';
import { FollowUpForm } from '../components/ai/FollowUpForm';
import { fetchEquipeAgents, fetchAiAgents, fetchChatStatesBatch, fetchPendingFollowUps, setChatMode } from '../components/ai/aiApi';
import { ChatEventCard } from '../components/ai/ChatEventCard';
import { MessageBubble } from '../components/MessageBubble';
import { Sheet } from '../components/Sheet';
import { formatPhone } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import { useInboxDeepLink } from './inbox/useInboxDeepLink';
import { useInboxPolling } from './inbox/useInboxPolling';
import { useInboxSend } from './inbox/useInboxSend';
import { useInboxSelection } from './inbox/useInboxSelection';
import { useInboxMessages } from './inbox/useInboxMessages';
import { useInboxMessageActions } from './inbox/useInboxMessageActions';
import { useInboxChatList } from './inbox/useInboxChatList';
import { useInboxComposer } from './inbox/useInboxComposer';
import {
  THREAD_RENDER_CAP, SCROLL_TOP_LOAD_PX,
  SCROLL_NEAR_BOTTOM_PX, CONNECTIONS_KEY,
  mediaUrl, dayLabel, mediaLabel,
} from './inbox/inboxUtils';
import '../styles/inbox.css';
import type { AiAgentDto, AiChatStateDto, ChatTimelineEventDto, InboxMessageDto, InboxSyncStateDto, UnifiedConversationDto } from '@avantcrm/contracts';


export function InboxPage() {
  const { user } = useAuth();
  const canMessage = user?.role.permissions.includes('campaigns.view') ?? false;
  const canUseAi = user?.role.permissions.includes('ia.use') ?? false;
  const canManageAi = user?.role.permissions.includes('ia.manage') ?? false;
  const [aiAgents, setAiAgents] = useState<AiAgentDto[]>([]);
  useEffect(() => {
    if (!canUseAi) return;
    let cancelled = false;
    const loadAgents = canManageAi
      ? fetchAiAgents()
      : fetchEquipeAgents();
    loadAgents.then((list) => { if (!cancelled && user) setAiAgents(list.filter((a) => canManageAi || a.ownerId === user.id)); }).catch(() => { if (!cancelled) setAiAgents([]); });
    return () => { cancelled = true; };
  }, [canUseAi, canManageAi, user?.id, user?.role.permissions]);
  const [testMode, setTestMode] = useState(false);
  // Agente da conversa de teste clicada na lista (null = agente padrão do botão Criar contato de teste).
  const [testAgentOverride, setTestAgentOverride] = useState<string | null>(null);
  const [followUpComposerOpen, setFollowUpComposerOpen] = useState(false);
  const openFollowUpComposer = useCallback(() => setFollowUpComposerOpen(true), []);
  const [searchParams] = useSearchParams();
  const urlBusca = searchParams.get('busca') ?? searchParams.get('q');

  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [listFilter, setListFilter] = useState<'todas' | 'naoLidas' | 'comIA' | 'humano' | 'comCRM' | 'semCRM'>('todas');
  const [isOnline, setIsOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine);

  // Ctrl/Cmd+K é global do shell (AppLayout abre a paleta) — handler único lá.

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => {
      setIsOnline(false);
      setLiveAnnouncement('Sem conexão. As mensagens serão enviadas quando a rede voltar.');
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  // Rodada 14 (harden): status de rede visível — polling já pausa offline em
  // silêncio; agora o usuário vê por quê e quando volta.
  const [pollSummary, setPollSummary] = useState('');
  const [isNewIds, setIsNewIds] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<InboxMessageDto[]>([]);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [quotedReply, setQuotedReply] = useState<ComposerQuotedReply | null>(null);
  const [visibleFrom, setVisibleFrom] = useState(0);
  // INBOX-174/187: arquivos não vivem no estado da página quando a conversa não
  // é a aberta — composer-ready deriva a lista visível da conversa atual.
  const filesByChatRef = useRef<Map<string, File[]>>(new Map());
  // INBOX-197: cache de mensagens por conversa na sessão (sem refazer skeleton ao voltar)
  const msgCacheRef = useRef<Map<string, InboxMessageDto[]>>(new Map());
  const [pageError, setPageError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [contactPanelOpen, setContactPanelOpen] = useState(false);

  const selectedChatRef = useRef<UnifiedConversationDto | null>(null);


  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevChatsRef = useRef<Map<string, number>>(new Map());
  const prevMsgIdsRef = useRef<Set<string>>(new Set());
  const stickToBottomRef = useRef(true);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const readMarkedRef = useRef<Set<string>>(new Set());
  const composerEmptyRef = useRef(false);
  // INBOX-184: sem paramsRef espelhado — handlers leem o estado atual via refs de valor,
  // sincronizados em efeito apenas quando o valor muda (nunca leitura em render).
  const chatIdRef = useRef<string | null>(null);
  const activeConnRef = useRef<string | null>(null);
  const chatKeyRef = useRef<string | null>(null);
  const chatsLenRef = useRef(0);

  // Rodada 12: conexões + lista extraídos p/ useInboxChatList (antes dos memos
  // de conexão e do deep-link, que leem connections/connectionsLoaded).
  const { connections, chats, setChats, chatsTotal, setChatsTotal, loadingConnections, loadingChats, connectionsLoaded, syncByConnection, fetchConnections, fetchChatsPage, handleSearchChange, handleClearSearch, handleLoadMoreChats   } = useInboxChatList({
    activeConnectionId, searchQuery, setSearchQuery, setPageError,
    activeConnRef, chatsLenRef, searchInputRef,
  });

  const activeConnection = useMemo(() => connections.find((c) => c.id === activeConnectionId) ?? null, [connections, activeConnectionId]);

  const [aiStates, setAiStates] = useState<Map<string, AiChatStateDto>>(new Map());
  // Timeline harness do chat real: eventos do agente (tool/handoff/follow-up/troca de agente)
  // intercalados às bolhas — derivados das transições observáveis em `chatEvents` abaixo.
  const [chatEvents, setChatEvents] = useState<ChatTimelineEventDto[]>([]);
  const chatEventIdsRef = useRef<Set<string>>(new Set());
  const pushChatEvent = useCallback((event: ChatTimelineEventDto) => {
    if (chatEventIdsRef.current.has(event.id)) return;
    chatEventIdsRef.current.add(event.id);
    setChatEvents((prev) => (prev.some((e) => e.id === event.id) ? prev : [...prev, event].sort((a, b) => a.timestamp - b.timestamp)));
  }, []);
  // Busca textual client-side sobre a lista já carregada: o `q` do gate não
  // casa o displayName resolvido no CRM. Casa nome exibido, nome WhatsApp,
  // contato CRM e telefone (com/sem acentos, sem depender da página).
  const searchedChats = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    if (!term) return chats;
    const stripAccents = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const needle = stripAccents(term);
    const digits = term.replace(/\D/g, '');
    return chats.filter((c) =>
      [c.displayName, c.whatsappName, c.contact?.name, c.resolvedPhone, c.chatId]
        .some((field) => field && stripAccents(field).includes(needle))
      || (digits.length > 0 && (c.resolvedPhone ?? c.chatId).replace(/\D/g, '').includes(digits)));
  }, [chats, searchQuery]);
  // Contadores das pílulas descrevem a lista carregada, nunca a busca: uma
  // busca válida não zera "Todas/Não lidas/Com IA/Sem CRM".
  const filteredChats = useMemo(() => {
    switch (listFilter) {
      case 'naoLidas': return searchedChats.filter((c) => (c.unreadCount ?? 0) > 0);
      case 'comIA': return searchedChats.filter((c) => aiStates.get(`${c.connectionId ?? ''}|${c.chatId}`)?.mode === 'ai');
      case 'humano': return searchedChats.filter((c) => { const m = aiStates.get(`${c.connectionId ?? ''}|${c.chatId}`); return m && (m.mode === 'human' || m.mode === 'handoff'); });
      case 'comCRM': return searchedChats.filter((c) => !!c.contact);
      case 'semCRM': return searchedChats.filter((c) => !c.contact);
      default: return searchedChats;
    }
  }, [searchedChats, listFilter, aiStates]);
  const baseForCounts = listFilter === 'todas' ? chats : filteredChats;
  const naoLidasCount = baseForCounts.filter((c) => (c.unreadCount ?? 0) > 0).length;
  const comIACount = baseForCounts.filter((c) => aiStates.get(`${c.connectionId ?? ''}|${c.chatId}`)?.mode === 'ai').length;
  const humanoCount = baseForCounts.filter((c) => { const m = aiStates.get(`${c.connectionId ?? ''}|${c.chatId}`); return m && (m.mode === 'human' || m.mode === 'handoff'); }).length;
  const semCRMCount = baseForCounts.filter((c) => !c.contact).length;
  const comCRMCount = baseForCounts.filter((c) => !!c.contact).length;

  const selectedChatConnection = useMemo(
    () => (selectedChatRef.current ? connections.find((c) => c.id === selectedChatRef.current!.connectionId) ?? null : null),
    [connections],
  );

  const threadRingColor = selectedChatConnection?.color ?? selectedChatRef.current?.instanceColor ?? null;




  const [loadingMessages, setLoadingMessages] = useState(false);

  // Rodada 10: fetch/merge de mensagens extraído p/ useInboxMessages.
  const { loadingOlder, hasOlder, fetchMessages, handleLoadOlder } = useInboxMessages({
    setMessages, setPageError, setIsNewIds, setPollSummary, setLoadingMessages,
    msgCacheRef, chatIdRef, chatKeyRef, activeConnRef, selectedChatRef,
    readMarkedRef, stickToBottomRef, messagesContainerRef,
  });

  // Rodada 7: loops de polling (backoff/pausa + burst de entrega) extraídos p/ useInboxPolling.
  const { startMessageBurst } = useInboxPolling({ fetchChatsPage, fetchMessages, chatIdRef });

  // Rodada 8: envio otimista + outbox extraídos p/ useInboxSend.
  const { sending, retryingId, setOutbox, handleSend, handleRetry } = useInboxSend({
    draft, setDraft, attachments, setAttachments, quotedReply, setQuotedReply,
    user, setMessages, setVisibleFrom, setSendError, setLiveAnnouncement,
    msgCacheRef, chatIdRef, activeConnRef, selectedChatRef,
    stickToBottomRef, filesByChatRef, composerEmptyRef, textareaRef,
    onMessageSent: startMessageBurst,
  });
  // Um lote por conexão presente na página (nunca um request por conversa).
  // No modo "Todos" os grupos mantêm seus estados; resposta antiga não sobrescreve nova.
  useEffect(() => {
    if (!canUseAi) return;
    let cancelled = false;
    const groups = new Map<string, string[]>();
    for (const chat of chats) {
      if (!chat.connectionId || (activeConnectionId && chat.connectionId !== activeConnectionId)) continue;
      const ids = groups.get(chat.connectionId) ?? [];
      ids.push(chat.chatId);
      groups.set(chat.connectionId, ids);
    }
    const timer = window.setTimeout(() => {
      const requests = [...groups].flatMap(([connectionId, chatIds]) => {
        const pages: Promise<AiChatStateDto[]>[] = [];
        for (let offset = 0; offset < chatIds.length; offset += 200) {
          pages.push(fetchChatStatesBatch(connectionId, chatIds.slice(offset, offset + 200))
            .then((result) => result.states)
            .catch(() => []));
        }
        return pages;
      });
      void Promise.all(requests).then((pages) => {
        if (cancelled) return;
        setAiStates(new Map(pages.flat().map((state) => [`${state.connectionId}|${state.chatId}`, state])));
      });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [chats, activeConnectionId, canUseAi]);

  // Rodada 11: ações de mensagem (editar/apagar/responder) — antes da seleção
  // porque ela consome setEditingId/setEditText/setConfirmDeleteId.
  const sortedMessagesForActions = useMemo(() => [...messages].sort((a, b) => a.timestamp - b.timestamp), [messages]);
  const { editingId, setEditingId, editText, setEditText, deletingId, confirmDeleteId, setConfirmDeleteId, handleStartEdit, handleCancelEdit, handleSaveEdit, handleDeleteMessage, handleReplyTo } = useInboxMessageActions({
    sortedMessages: sortedMessagesForActions, setMessages, setSendError, setLiveAnnouncement, setQuotedReply,
    msgCacheRef, chatKeyRef, selectedChatRef, activeConnRef, textareaRef,
  });

  // Rodada 9: seleção de conversa (cache/draft/outbox) dono de selectedChat.
  const { selectedChat, setSelectedChat, selectChat, handleConnectionChange: clearSelectionForConnectionChange } = useInboxSelection({
    user, activeConnectionId, searchQuery, setChats, setMessages, setLoadingMessages,
    setDraft, setAttachments, setQuotedReply, setVisibleFrom, setEditingId, setEditText,
    setConfirmDeleteId, setSendError, setIsNewIds, setContactPanelOpen, setOutbox,
    msgCacheRef, chatKeyRef, filesByChatRef, readMarkedRef, stickToBottomRef,
    prevMsgIdsRef, textareaRef, selectedChatRef,
  });
  useEffect(() => {
    composerEmptyRef.current = draft === '' && attachments.length === 0 && quotedReply === null;
    chatIdRef.current = selectedChat?.chatId ?? null;
    activeConnRef.current = activeConnectionId;
    chatKeyRef.current = selectedChat ? `${selectedChat.connectionId ?? ''}|${selectedChat.chatId}` : null;
    chatsLenRef.current = chats.length;
  }, [draft, attachments, quotedReply, activeConnectionId, chats.length, selectedChat]);



  const handleConnectionChange = useCallback((connectionId: string | null) => {
    // Sincroniza o ref ANTES de setar o estado: fetchChatsPage (disparado pelo
    // efeito de activeConnectionId definido em useInboxChatList e pelo polling)
    // lê activeConnRef.current e não pode buscar conversas do canal anterior sob
    // o canal novo. O efeito de render em InboxPage.tsx:217 mantém o ref em sincronia
    // para fontes externas (deep-link/restauração).
    activeConnRef.current = connectionId;
    setActiveConnectionId(connectionId);
    setChats([]);
    setChatsTotal(0);
    clearSelectionForConnectionChange();
  }, [clearSelectionForConnectionChange]);

  const restoredRef = useRef(false);
  useEffect(() => {
    if (!connectionsLoaded) return;
    if (restoredRef.current) return;
    restoredRef.current = true;
    let target: string | null | undefined;
    // URL vence localStorage (INBOX-185/195)
    if (urlBusca) setSearchQuery(urlBusca);
    if (urlCanal === 'all') target = null;
    else if (urlCanal && connections.some((c) => c.id === urlCanal)) target = urlCanal;
    if (target === undefined) {
      try {
        const stored = localStorage.getItem(CONNECTIONS_KEY);
        if (stored && stored !== 'null' && stored !== '' && connections.some((c) => c.id === stored)) {
          target = stored;
        } else {
          const canOmnichannel = user?.role.dataScope === 'ALL' || user?.role.dataScope === 'TEAM';
          target = canOmnichannel ? null : (connections[0]?.id ?? null);
        }
      } catch {
        const canOmnichannel = user?.role.dataScope === 'ALL' || user?.role.dataScope === 'TEAM';
        target = canOmnichannel ? null : (connections[0]?.id ?? null);
      }
    }
    setActiveConnectionId(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionsLoaded, connections]);

  // matchMedia com listener (INBOX-183/196) — breakpoint único 900px
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 900px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Sincroniza estado → URL com replace (sem loop): canal, busca, conversa

  // Rodada 4: URL ↔ estado + deep-link extraídos p/ useInboxDeepLink (ordem dos
  // efeitos preservada — ver contrato no arquivo do hook).
  const { deepLinkErrorKey, dismissDeepLinkError, urlCanal, resetDeepLinkProcessed } = useInboxDeepLink({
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
    selectChat,
  });

  // Rodada 9: troca de ?canal= libera o deep-link p/ resolver o mesmo
  // chatId na nova conexão (antes o fetchedRef travava a chave antiga).
  useEffect(() => { resetDeepLinkProcessed(); }, [urlCanal, resetDeepLinkProcessed]);

  const handleBack = useCallback(() => {
    setSelectedChat(null);
    setMessages([]);
    setVisibleFrom(0);
    setEditingId(null);
    setEditText('');
    setConfirmDeleteId(null);
    searchInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!chatIdRef.current) return;
    void fetchMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChat?.chatId, selectedChat?.connectionId]);


  // Rodada 13: composer/anexos/lightbox extraídos p/ useInboxComposer.
  const { attachWarning, lightbox, lightboxError, setLightboxError, retryLightbox, lightboxKey, lightboxCloseRef, handleTextChange, handleComposerKeyDown, handleFiles, removeAttachment, restoreAttachment, clearQuotedReply, dismissAttachWarning, handleSendStable, handleZoom, closeLightbox } = useInboxComposer({
    draft, setDraft, attachments, setAttachments, quotedReply, setQuotedReply,
    handleSend, setLiveAnnouncement, chatKeyRef, filesByChatRef,
  });

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    stickToBottomRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < SCROLL_NEAR_BOTTOM_PX;
    if (container.scrollTop <= SCROLL_TOP_LOAD_PX && messages.length > 0) {
      const sliceHasEarlier = sortedMessages.length > visibleMessages.length;
      if (sliceHasEarlier) {
        setVisibleFrom((from) => Math.max(0, from - THREAD_RENDER_CAP));
      } else if (hasOlder) {
        handleLoadOlder();
      }
    }
  };

  useEffect(() => {
    const top = topSentinelRef.current;
    const bottom = bottomSentinelRef.current;
    if (!top && !bottom) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const root = messagesContainerRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === top) {
            if (loadingMessages || loadingOlder || messages.length === 0) continue;
            // A janela só recua (mostra mais antigas) quando há fatia oculta;
            // sem fatia, busca a próxima página de 50 no servidor.
            if (sortedMessages.length > visibleMessages.length && headerVisibleFrom > 0) setVisibleFrom((from) => Math.max(0, from - THREAD_RENDER_CAP));
            else if (hasOlder) handleLoadOlder();
          }
          if (entry.target === bottom) handleLoadMoreChats();
        }
      },
      { root, rootMargin: '240px 0px' },
    );
    if (top) observer.observe(top);
    if (bottom) observer.observe(bottom);
    return () => observer.disconnect();
  });

  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => a.timestamp - b.timestamp),
    [messages],
  );

  // INBOX-177: pré-compute dia/bubbleColor O(n) — sem find por item
  const chatConnection = useMemo(
    () => (selectedChat?.connectionId ? connections.find((c) => c.id === selectedChat.connectionId) : activeConnection),
    [selectedChat, connections, activeConnection],
  );
  const bubbleColor = chatConnection?.color ?? selectedChat?.instanceColor ?? 'var(--conn-fallback)';

  const dayLabels = useMemo(() => {
    const map = new Map<string, string | null>();
    let prevDay: string | null = null;
    for (const m of sortedMessages) {
      const day = dayLabel(m.timestamp);
      map.set(m.id, day !== prevDay ? day : null);
      prevDay = day;
    }
    return map;
  }, [sortedMessages]);

  // Resumo de polling da lista (INBOX-134): debounce simples via ref de timer
  const chatsPollSummaryRef = useRef<number | null>(null);
  useEffect(() => {
    const next = new Map(chats.map((c) => [c.chatId, c.lastMessage?.timestamp ?? 0]));
    let changed = 0;
    for (const [id, ts] of next) {
      const prevTs = prevChatsRef.current.get(id);
      if (prevTs !== undefined && prevTs !== ts) changed++;
    }
    if (changed > 0) {
      clearTimeout(chatsPollSummaryRef.current ?? undefined);
      chatsPollSummaryRef.current = window.setTimeout(() => {
        setPollSummary(`${changed} ${changed === 1 ? 'conversa atualizada' : 'conversas atualizadas'}`);
      }, 600);
    }
    prevChatsRef.current = next;
  }, [chats]);

  // Scroll stick-to-bottom após render (INBOX-125). Depende da IDENTIDADE da
  // última mensagem (não só do tamanho): trocar a otimista pela real mantém o
  // length, mas a bolha precisa continuar no fim visível.
  const lastMessage = sortedMessages[sortedMessages.length - 1];
  const lastMessageId = lastMessage?.id ?? '';
  const lastMessageTs = lastMessage?.timestamp ?? 0;
  useEffect(() => {
    if (stickToBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [sortedMessages.length, lastMessageId, lastMessageTs, chatEvents.length]);

  const headerVisibleFrom = Math.min(visibleFrom, Math.max(0, sortedMessages.length - THREAD_RENDER_CAP));
  const visibleMessages = sortedMessages.slice(headerVisibleFrom);
  const hiddenOlderCount = sortedMessages.length - visibleMessages.length;

  const bannerSync = useMemo<InboxSyncStateDto | null>(() => {
    if (selectedChat) return syncByConnection[selectedChat.connectionId] ?? null;
    if (activeConnectionId) return syncByConnection[activeConnectionId] ?? null;
    const states = Object.values(syncByConnection);
    return states.find((s) => s.state === 'syncing') ?? states.find((s) => s.state === 'error') ?? states[0] ?? null;
  }, [selectedChat, activeConnectionId, syncByConnection]);

  const bannerSyncConnectionName = useMemo(() => {
    if (!bannerSync) return undefined;
    const connId = selectedChat?.connectionId ?? activeConnectionId;
    return connId ? connections.find((c) => c.id === connId)?.name : undefined;
  }, [bannerSync, selectedChat, activeConnectionId, connections]);

  const selectedAiState = selectedChat ? aiStates.get(`${selectedChat.connectionId ?? ''}|${selectedChat.chatId}`) : undefined;
  const handleAiStateChange = useCallback((state: AiChatStateDto) => {
    setAiStates((prev) => new Map(prev).set(`${state.connectionId}|${state.chatId}`, state));
  }, []);

  const aiMode = selectedAiState?.mode;
  const aiProcessing = selectedAiState?.processing ?? false;
  const aiActive = aiMode === 'ai';
  const handleAiTakeOver = useCallback(() => {
    if (!selectedChat) return;
    void setChatMode(selectedChat.connectionId, selectedChat.chatId, 'human')
      .then((state) => handleAiStateChange(state))
      .catch(() => undefined);
  }, [selectedChat, handleAiStateChange]);

  // --- Timeline harness (chat real) + reatividade do contato ---
  // A lista de conversas atualiza por polling, mas selectedChat era o snapshot
  // do clique: tool da IA que cria/renomeia o contato não aparecia no cabeçalho.
  // Sincroniza o snapshot com a lista a cada mudança observável (nome/avatar/contato).
  useEffect(() => {
    if (!selectedChat) return;
    const fresh = chats.find((c) => c.connectionId === selectedChat.connectionId && c.chatId === selectedChat.chatId);
    if (!fresh || fresh === selectedChat) return;
    if (
      fresh.displayName !== selectedChat.displayName
      || fresh.contact?.id !== selectedChat.contact?.id
      || fresh.contact?.name !== selectedChat.contact?.name
      || fresh.avatarUrl !== selectedChat.avatarUrl
      || fresh.whatsappName !== selectedChat.whatsappName
    ) {
      setSelectedChat(fresh);
    }
  }, [chats, selectedChat, setSelectedChat]);

  const selectedChatKey = selectedChat ? `${selectedChat.connectionId}|${selectedChat.chatId}` : null;
  const prevAiStateRef = useRef<AiChatStateDto | null>(null);
  const prevContactIdRef = useRef<string | null>(null);
  const eventsChatKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (eventsChatKeyRef.current !== selectedChatKey) {
      eventsChatKeyRef.current = selectedChatKey;
      chatEventIdsRef.current = new Set();
      setChatEvents([]);
      prevAiStateRef.current = null;
      prevContactIdRef.current = selectedChat?.contact?.id ?? null;
    }
    if (!selectedChatKey || !selectedAiState) return;
    const prev = prevAiStateRef.current;
    const parsed = Date.parse(selectedAiState.updatedAt);
    const at = Number.isNaN(parsed) ? Date.now() : parsed;
    if (selectedAiState.mode === 'handoff' && prev?.mode !== 'handoff') {
      pushChatEvent({
        id: `handoff:${selectedChatKey}:${selectedAiState.updatedAt}`,
        kind: 'HANDOFF',
        timestamp: at,
        reason: selectedAiState.handoffReason ?? undefined,
      });
    }
    if (selectedAiState.mode === 'ai' && selectedAiState.agentId && prev?.agentId !== selectedAiState.agentId) {
      pushChatEvent({
        id: `agent:${selectedChatKey}:${selectedAiState.agentId}:${selectedAiState.updatedAt}`,
        kind: 'AGENT_SWITCH',
        timestamp: at,
        agentName: selectedAiState.agentName ?? aiAgents.find((a) => a.id === selectedAiState.agentId)?.name,
      });
    }
    prevAiStateRef.current = selectedAiState;
    // Contato vinculado com a IA ativa = tool create_contact do agente nesta conversa.
    const contactId = selectedChat?.contact?.id ?? null;
    if (prevContactIdRef.current !== contactId) {
      if (!prevContactIdRef.current && contactId && selectedAiState.mode === 'ai') {
        pushChatEvent({
          id: `contact:${selectedChatKey}:${contactId}`,
          kind: 'TOOL_CALL',
          timestamp: at,
          tool: 'create_contact',
          status: 'ok',
          summary: `Na conversa real: contato vinculado “${selectedChat?.contact?.name ?? contactId}”`,
        });
      }
      prevContactIdRef.current = contactId;
    }
  }, [selectedChatKey, selectedAiState, selectedChat?.contact?.id, selectedChat?.contact?.name, aiAgents, pushChatEvent]);

  // Follow-ups pendentes desta conversa (tool schedule_follow_up ou agendamento manual):
  // eventos com createdAt real, posicionados cronologicamente na timeline.
  const selectedConnId = selectedChat?.connectionId;
  const selectedChatIdOnly = selectedChat?.chatId;
  useEffect(() => {
    if (!selectedConnId || !selectedChatIdOnly || !canUseAi) return;
    let cancelled = false;
    const load = () => {
      void fetchPendingFollowUps((f) => f.connectionId === selectedConnId && f.chatId === selectedChatIdOnly)
        .then((list) => {
          if (cancelled) return;
          for (const followUp of list) {
            const created = Date.parse(followUp.createdAt);
            pushChatEvent({
              id: `followup:${followUp.id}`,
              kind: 'FOLLOW_UP',
              timestamp: Number.isNaN(created) ? Date.now() : created,
              runAt: followUp.runAt,
              summary: followUp.message,
            });
          }
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 10_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [selectedConnId, selectedChatIdOnly, canUseAi, pushChatEvent]);

  const timelineItems = useMemo(() => {
    const firstVisibleTs = visibleMessages[0]?.timestamp ?? null;
    const events = firstVisibleTs === null ? chatEvents : chatEvents.filter((e) => e.timestamp >= firstVisibleTs);
    return [
      ...visibleMessages.map((message) => ({ type: 'msg' as const, timestamp: message.timestamp, message })),
      ...events.map((event) => ({ type: 'event' as const, timestamp: event.timestamp, event })),
    ].sort((a, b) => a.timestamp - b.timestamp || (a.type === 'event' ? 1 : 0) - (b.type === 'event' ? 1 : 0));
  }, [visibleMessages, chatEvents]);

  // Abrir uma conversa real encerra o chat de teste (a thread volta ao WhatsApp).
  // Clicar na conversa de teste reabre o chat de teste no agente dela (sem thread real).
  const handleSelectChat = useCallback((chat: UnifiedConversationDto) => {
    if (chat.isTest) {
      setTestAgentOverride(chat.testAgentId ?? null);
      setTestMode(true);
      return;
    }
    setTestMode(false);
    setTestAgentOverride(null);
    selectChat(chat);
  }, [selectChat]);

  const handleUseSuggestion = handleTextChange;

  const recentMedia = useMemo(() => {
    if (!selectedChat) return [];
    return sortedMessages
      .filter((m) => m.type === 'media' && m.media?.path)
      .slice(-6)
      .map((m) => ({ id: m.id, src: mediaUrl(selectedChat.connectionId, m.media!.path), kind: m.media!.kind }));
  }, [sortedMessages, selectedChat]);

  const charCount = draft.length;
  const MAX_TEXT_LENGTH = 4096;
  const exceedsMax = charCount > MAX_TEXT_LENGTH;
  const canSend = (draft.trim() !== '' || attachments.length > 0) && !sending && !exceedsMax && canMessage;
  const sendDisabledReason = !canMessage
    ? 'Sem permissão para enviar'
    : sending
      ? 'Enviando…'
      : exceedsMax
        ? 'Mensagem excede 4096 caracteres'
        : draft.trim() === '' && attachments.length === 0
          ? 'Escreva uma mensagem ou anexe um arquivo'
          : '';

  const quotedLabel = quotedReply ? (quotedReply.text ?? mediaLabel(quotedReply.mediaKind)) : null;
  // Rodada 6 (harden memo): wrappers estáveis p/ a bolha — arrows inline no
  // call-site quebravam o memo a cada render de polling da página.
  const handleRetryStable = useCallback((id: string) => { void handleRetry(id); }, [handleRetry]);
  const handleSaveEditStable = useCallback((id: string) => { void handleSaveEdit(id); }, [handleSaveEdit]);

  /* Lightbox = Sheet full (exceção documentada do contrato): mídia ampliada
     sem perder a conversa. O Sheet já é o dialog (role/aria-modal/trap/foco);
     aria-label de ampliação vai no <figure>, nunca um segundo dialog aninhado. */
  const lightboxNode = lightbox ? (
    <Sheet open={lightbox && !lightboxError} onClose={closeLightbox} title={lightbox.caption} width="full" key={String(lightboxKey ? lightboxKey : 0)}>
      <figure className="inbox-lightbox" aria-label={`Ampliar ${lightbox.kind === 'image' ? 'imagem' : 'vídeo'}: ${lightbox.caption}`}>
        {lightboxError ? (
          <div className="inbox-lightbox-error" role="alert" aria-live="polite">
            <strong>Não foi possível carregar a mídia</strong>
            <span>Verifique se o arquivo ainda está disponível no servidor.</span>
            <button type="button" className="button button-primary button-compact" onClick={() => void retryLightbox()}>Tentar novamente</button>
          </div>
        ) : lightbox.kind === 'image' ? (
          <img src={lightbox.src} alt={`Imagem enviada por ${lightbox.caption}`} className="inbox-lightbox-media" onError={() => void setLightboxError(true)} />
        ) : (
          <video src={lightbox.src} controls autoPlay className="inbox-lightbox-media" aria-label={`Vídeo: ${lightbox.caption}`} onError={() => void setLightboxError(true)} />
        )}
        <button ref={lightboxCloseRef} type="button" className="button-quiet inbox-lightbox-close" onClick={closeLightbox} aria-label="Fechar">
          <Icon name="close" size={16} aria-hidden="true" />
          <span>Fechar</span>
        </button>
      </figure>
    </Sheet>
  ) : null;

  if (!canMessage) {
    return (
      <section className="inbox-page" aria-label="Caixa de entrada">
        <h2 className="sr-only">Caixa de entrada</h2>
        <div className="state-panel empty-state" role="alert">
          <Icon name="warning" size={22} />
          <h2>Sem acesso ao WhatsApp</h2>
          <p>Seu perfil não tem permissão para ler ou enviar mensagens.</p>
        </div>
        {lightboxNode}
      </section>
    );
  }

  return (
    <section className={`inbox-page${isMobile && (selectedChat || testMode) ? ' sidebar-hidden' : ''}`} aria-label="Caixa de entrada">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="false">
        {pollSummary}
      </div>
      {pageError && (
        <div className="inbox-error-banner inbox-page-error" role="alert">
          <Icon name="warning" size={14} />
          <strong>Não foi possível carregar os dados</strong>
          <span>{pageError}</span>
          <button className="button-quiet" type="button" onClick={() => void fetchConnections()}>
            Tentar novamente
          </button>
        </div>
      )}

      {/* Intenção: explicar o bloqueio (sem conexão não há conversa) e dar a única
          saída — o link. Sem ícone de alerta: "nada criado ainda" não é erro/aviso;
          o motivo está no texto + botão. Card compacto/centralizado (CSS). */}
      {!loadingConnections && connections.length === 0 && (
        <div className="inbox-empty">
          <strong>Nenhuma conexão WhatsApp</strong>
          <p>Crie uma conexão em Conexões para começar a usar a caixa de entrada.</p>
          <Link to="/conexoes" className="button button-primary button-compact">
            Criar conexão
          </Link>
        </div>
      )}

      {!loadingConnections && connections.length > 0 && (
        <div className="inbox-columns">
            <aside className="inbox-sidebar" aria-label="Conexões e conversas">
              <header className="inbox-list-header">
                <div className="inbox-list-title">
                  <h2>Conversas</h2>
                  <span className="inbox-list-count">{chatsTotal}</span>
                </div>
                <div className="inbox-search search-field">
                  <Icon name="search" size={14} />
                  <label htmlFor="inbox-search" className="sr-only">Buscar conversas (Ctrl+K)</label>
                  <input
                    id="inbox-search"
                    ref={searchInputRef}
                    type="search"
                    inputMode="search"
                    autoComplete="off"
                    className="text-input"
                    aria-label="Buscar conversas"
                    value={searchQuery}
                    onChange={(event) => {
                      handleSearchChange(event);
                      if (event.target.value === '') handleClearSearch();
                    }}
                  />
                </div>
                <div role="tablist" aria-label="Filtrar conversas" className="inbox-pills">
                  {([
                    { key: 'todas', label: 'Todas', count: chatsTotal },
                    { key: 'naoLidas', label: 'Não lidas', count: naoLidasCount },
                    { key: 'comIA', label: 'Com IA', count: comIACount },
                    { key: 'humano', label: 'Humano', count: humanoCount },
                    { key: 'comCRM', label: 'Com CRM', count: comCRMCount },
                    { key: 'semCRM', label: 'Sem CRM', count: semCRMCount },
                  ] as const).map((pill) => {
                    // Cada pilha só existe porque o DTO real sustenta o predicado:
                    // unreadCount (Não lidas), aiStates em lote (Com IA/Humano), contact (Com CRM/Sem CRM).
                    return (
                      <button
                        key={pill.key}
                        role="tab"
                        aria-selected={listFilter === pill.key}
                        type="button"
                        className="inbox-pill"
                        onClick={() => setListFilter(pill.key)}
                      >
                        {pill.label}
                        <span className="inbox-pill-count">{pill.count}</span>
                      </button>
                    );
                  })}
                </div>
                <ChannelSwitcher
                  connections={connections}
                  activeConnectionId={activeConnectionId}
                  user={user!}
                  onChange={handleConnectionChange}
                  chats={chats}
                />
                {canUseAi && (
                  <button
                    type="button"
                    className="button button-secondary button-compact ai-test-entry"
                    aria-pressed={testMode}
                    title="Cria e conversa com um contato de teste: o que a IA cadastrar (contato, negócio, nota, retorno) é real, mas marcado como TESTE — nada vai ao WhatsApp."
                    onClick={() => { setTestAgentOverride(null); setTestMode((v) => !v); }}
                  >
                    <Icon name="spark" size={14} aria-hidden="true" />
                    Criar contato de teste
                  </button>
                )}
              </header>
              {!loadingConnections && connections.length > 0 && (
                <>
                  <UnifiedConversationList
                    chats={filteredChats}
                    connections={connections}
                    activeConnectionId={activeConnectionId}
                    loading={loadingChats}
                    selectedChat={selectedChat}
                    onSelectChat={handleSelectChat}
                    onLoadMore={handleLoadMoreChats}
                    hasMore={!searchQuery.trim() && chats.length < chatsTotal}
                    containerId={activeConnectionId ? `connection-${activeConnectionId}` : 'all'}
                    searchQuery={searchQuery}
                    aiStates={aiStates}
                  />
                </>
              )}
            </aside>

            <div className="inbox-thread">
              {testMode ? (
                <AiTestChat
                  agents={aiAgents}
                  initialAgentId={testAgentOverride ?? selectedAiState?.agentId ?? null}
                  onClose={() => { setTestMode(false); setTestAgentOverride(null); }}
                  onEffectsApplied={() => void fetchChatsPage()}
                />
              ) : !selectedChat ? (
                <div className="state-panel empty-state inbox-thread-empty">
                  <span className="state-icon"><Icon name="chat" size={22} /></span>
                  <h2>Selecione uma conversa</h2>
                  <p>Escolha um contato na lista ao lado para ver o histórico e responder.</p>
  
                  {deepLinkErrorKey && (
                    <div className="inbox-error-banner" role="alert">
                      <Icon name="warning" size={14} />
                      <strong>Conversa não encontrada</strong>
                      <span>O link apontava para uma conversa que não existe neste canal.</span>
                      <button className="button-quiet" type="button" onClick={dismissDeepLinkError}>
                        Dispensar
                      </button>
                    </div>
                  )}
                  <p>Toque numa conversa da lista para abrir o histórico aqui. Sem conversa aberta, nada é enviado — você escolhe o canal antes de responder.</p>
                </div>
              ) : (
                <>
                  <header className="inbox-thread-header">
                    {isMobile && (
                      <button
                        className="inbox-back"
                        type="button"
                        aria-label="Voltar à lista de conversas"
                        onClick={handleBack}
                      >
                        <Icon name="chevron-left" size={20} aria-hidden="true" />
                      </button>
                    )}
                    <div className="inbox-thread-avatar">
                      <InboxAvatar
                        name={selectedChat.displayName}
                        avatarUrl={selectedChat.avatarUrl}
                        style={threadRingColor ? ({ '--avatar-ring': threadRingColor } as CSSProperties) : undefined}
                        size="md"
                      />
                    </div>
                    <div className="inbox-thread-info">
                      <h2 className="inbox-thread-name">{selectedChat.displayName}{(selectedChat.isTest || selectedChat.contact?.isTest) && <span className="inbox-chat-test-badge" title="Contato de teste — criado pelo Criar contato de teste, não é um lead real">TESTE</span>}</h2>
                      <div className="inbox-thread-sub">
                        {selectedChat.contact
                          ? `Contato do CRM · ${selectedChat.contact.name}${selectedChat.contact.isTest ? ' · de teste' : ''}`
                          : selectedChat.resolvedPhone
                            ? formatPhone(selectedChat.resolvedPhone)
                            : 'WhatsApp'}
                      </div>
                    </div>
                    <div className="inbox-thread-meta">
                    {canUseAi && <AiChatControl connectionId={selectedChat.connectionId} chatId={selectedChat.chatId} agents={aiAgents} onStateChange={handleAiStateChange} />}
                    {canUseAi && selectedAiState && selectedAiState.mode !== 'off' && (
                      <div
                        className={`inbox-thread-ai-state${selectedAiState.processing ? ' ai-processing' : ''}${selectedAiState.mode === 'handoff' ? ' is-handoff' : ''}`}
                        role="status"
                        aria-live="polite"
                        aria-label={aiStateLabel(selectedAiState)}
                        title={aiStateLabel(selectedAiState)}
                      />
                    )}
                      <button
                        type="button"
                        className="inbox-contact-toggle"
                        onClick={() => setContactPanelOpen((open) => !open)}
                        aria-expanded={contactPanelOpen}
                        aria-label="Ver dados do contato"
                      >
                        <Icon name="user" size={14} />
                        <span className="inbox-contact-toggle-label">Contato</span>
                      </button>
                    </div>
                  </header>
  
                  <InboxSyncBanner
                    sync={bannerSync}
                    connectionName={bannerSyncConnectionName}
                    listVisible={!isMobile || !selectedChat}
                  />
  
                  <div className="inbox-banner-slot" aria-hidden={!(sendError || deepLinkErrorKey || !isOnline) || undefined}>
                    {!isOnline && (
                      <div className="inbox-error-banner" role="status">
                        <Icon name="warning" size={14} />
                        <strong>Sem conexão</strong>
                        <span>Polling pausado — o envio fica na fila e sai quando a rede voltar.</span>
                      </div>
                    )}
                    {sendError && (
                      <div className="inbox-error-banner" role="alert">
                        <Icon name="warning" size={14} />
                        <strong>Não foi possível enviar</strong>
                        <span>{sendError}</span>
                        <button className="button-quiet" type="button" onClick={() => setSendError(null)}>
                          Dispensar
                        </button>
                      </div>
                    )}
                    {!sendError && deepLinkErrorKey && (
                      <div className="inbox-error-banner" role="alert">
                        <Icon name="warning" size={14} />
                        <strong>Conversa não encontrada</strong>
                        <span>O link apontava para uma conversa que não existe neste canal.</span>
                        <button className="button-quiet" type="button" onClick={dismissDeepLinkError}>
                          Dispensar
                        </button>
                      </div>
                    )}
                  </div>
  
                  <div
                    className="inbox-messages"
                    ref={messagesContainerRef}
                    role="log"
                    aria-label="Mensagens da conversa"
                    aria-live="polite"
                    aria-atomic="false"
                    onScroll={handleMessagesScroll}
                  >
                    <div ref={topSentinelRef} className="inbox-scroll-sentinel" aria-hidden="true" />
                    {(hasOlder || hiddenOlderCount > 0) && messages.length > 0 && (
                      <div className="inbox-older-hint" role="status" aria-live="polite">
                        {loadingOlder ? 'Carregando mensagens mais antigas…' : 'Suba para carregar mensagens mais antigas'}
                      </div>
                    )}
                    {confirmDeleteId && (
                      <div className="inbox-confirm-delete" role="alertdialog" aria-label="Confirmar apagar mensagem" aria-describedby="inbox-confirm-delete-text">
                        <p id="inbox-confirm-delete-text">Apagar esta mensagem para todos? Ela some da conversa no WhatsApp também.</p>
                        <div className="inbox-confirm-delete-buttons">
                          <button type="button" className="button button-secondary button-compact" onClick={() => setConfirmDeleteId(null)}>Cancelar</button>
                          <button type="button" className="button button-danger button-compact" disabled={deletingId === confirmDeleteId} onClick={() => void handleDeleteMessage(confirmDeleteId)}>
                            {deletingId === confirmDeleteId ? 'Apagando…' : 'Apagar para todos'}
                          </button>
                        </div>
                      </div>
                    )}
                    {loadingMessages && messages.length === 0 && (
                      <div className="state-panel" role="status" style={{ padding: '32px 12px' }}>
                        <div className="inbox-skeleton-row" aria-hidden="true" />
                        <div className="inbox-skeleton-row" aria-hidden="true" />
                        <p>Carregando mensagens…</p>
                      </div>
                    )}
                    {!loadingMessages && messages.length === 0 && (
                      <div className="state-panel empty-state" style={{ padding: '24px 0', textAlign: 'center', margin: '0 14px' }}>
                        <span className="state-icon"><Icon name="chat" size={20} /></span>
                        <strong>Nenhuma mensagem ainda</strong>
                        <p>Seja o primeiro a enviar uma mensagem nesta conversa.</p>
                      </div>
                    )}
                    {timelineItems.map((item, itemIndex) => {
                      if (item.type === 'event') {
                        return <ChatEventCard key={`evt-${item.event.id}`} event={item.event} />;
                      }
                      const message = item.message;
                      const dayLabelText = dayLabels.get(message.id) ?? null;
                      const showAvatar = !message.fromMe && (!message.sender?.name || message.type === 'system');
                      return (
                        <div key={`msg-${message.id}`} className="message-wrapper">
                          {dayLabelText ? (
                            <div className="inbox-day">
                              <div className="inbox-day-line" />
                              <span className="inbox-day-label">{dayLabelText}</span>
                              <div className="inbox-day-line" />
                            </div>
                          ) : null}
                          <MessageBubble
                            message={message}
                            isOwn={message.fromMe}
                            bubbleColor={bubbleColor}
                            connectionId={selectedChat?.connectionId}
                            showAvatar={showAvatar}
                            isNew={isNewIds.has(message.id)}
                            onRetry={handleRetryStable}
                            retryingId={retryingId}
                            onZoom={handleZoom}
                            onEdit={handleStartEdit}
                            onDelete={setConfirmDeleteId}
                            onReply={handleReplyTo}
                            editingId={editingId}
                            editText={editText}
                            onEditTextChange={setEditText}
                            onEditSave={handleSaveEditStable}
                            onEditCancel={handleCancelEdit}
                            deleting={deletingId === message.id}
                            eager={itemIndex >= timelineItems.length - 5}
                          />
                        </div>
                      );
                    })}
                    <div ref={bottomSentinelRef} className="inbox-scroll-sentinel" aria-hidden="true" />
                    <div ref={messagesEndRef} />
                  </div>
  
                  <InboxComposer
                    aiPresence={canUseAi && (aiActive || aiMode === 'handoff') && selectedAiState ? { processing: aiProcessing, onTakeOver: handleAiTakeOver } : undefined}
                    copilot={canUseAi ? { connectionId: selectedChat.connectionId, chatId: selectedChat.chatId, onUseSuggestion: handleUseSuggestion } : undefined}
                    draft={draft}
                    attachments={attachments}
                    quotedReply={quotedReply}
                    quotedLabel={quotedLabel}
                    sending={sending}
                    canSend={canSend}
                    canMessage={canMessage}
                    sendDisabledReason={sendDisabledReason}
                    attachWarning={attachWarning}
                    onTextChange={handleTextChange}
                    onKeyDown={handleComposerKeyDown}
                    onFiles={handleFiles}
                    onRemoveAttachment={removeAttachment}
                    onRestoreAttachment={restoreAttachment}
                    onClearQuotedReply={clearQuotedReply}
                    onSend={handleSendStable}
                    onDismissAttachWarning={dismissAttachWarning}
                    textareaRef={textareaRef}
                    onScheduleFollowUp={canUseAi ? openFollowUpComposer : undefined}
                  />
                </>
              )}
            </div>

            {selectedChat && !testMode && contactPanelOpen && !isMobile && (
              <div className="inbox-panel">
                <InboxContactPanel
                  chat={selectedChat}
                  connection={selectedChatConnection}
                  recentMedia={recentMedia}
                  onZoomMedia={(item) => handleZoom({ src: item.src, kind: item.kind === 'video' ? 'video' : 'image', caption: selectedChat.displayName }, document.activeElement as HTMLElement)}
                  onClose={() => setContactPanelOpen(false)}
                  onContactCreated={() => void fetchChatsPage()}
                />
              </div>
            )}
        </div>
      )}
      {selectedChat && !testMode && contactPanelOpen && isMobile && (
        <Sheet open onClose={() => setContactPanelOpen(false)} title="Dados do contato">
          <InboxContactPanel
            chat={selectedChat}
            connection={selectedChatConnection}
            recentMedia={recentMedia}

            onZoomMedia={(item) => handleZoom({ src: item.src, kind: item.kind === 'video' ? 'video' : 'image', caption: selectedChat.displayName }, document.activeElement as HTMLElement)}
            onClose={() => setContactPanelOpen(false)}
            onContactCreated={() => void fetchChatsPage()}
          />
        </Sheet>
      )}
      {selectedChat && followUpComposerOpen && (
        <Sheet open onClose={() => setFollowUpComposerOpen(false)} title="Agendar follow-up" subtitle={`Para ${selectedChat.displayName}`}>
          <FollowUpForm
            connectionId={selectedChat.connectionId}
            chatId={selectedChat.chatId}
            contactId={selectedChat.contact?.id ?? undefined}
            onSaved={() => setFollowUpComposerOpen(false)}
            onCancel={() => setFollowUpComposerOpen(false)}
          />
        </Sheet>
      )}
      {lightboxNode}
    </section>
  );
}