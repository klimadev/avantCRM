import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ChannelSwitcher } from '../components/ChannelSwitcher';
import { UnifiedConversationList } from '../components/UnifiedConversationList';
import { Icon } from '../components/Icon';
import { apiRequest, errorMessage, apiUrl } from '../lib/api';
import { formatPhone } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import '../styles/inbox.css';
import type { ChannelConnectionDto, InboxChatSummaryDto, InboxMessageDto, UnifiedConversationDto, UnifiedConversationsPageDto } from '@avantcrm/contracts';

const CHAT_LIMIT = 25;
const MSG_LIMIT = 50;
const SEARCH_DEBOUNCE_MS = 300;
const CHATS_POLL_MS = 5000;
const MESSAGES_POLL_MS = 4000;
const SCROLL_NEAR_BOTTOM_PX = 100;
const CONNECTIONS_KEY = 'avantcrm.inbox.connectionId';

// Resolve o campo media.path do Baileygate para uma URL tocável pelo navegador.
// Aceita URLs absolutas, caminhos que já apontam para a API (/api/...) e chaves
// brutas do Baileygate (ex: "instancia/arquivo.ogg" ou "/v1/media/<key>"),
// que são proxied por /api/inbox/connections/:id/media.
function mediaUrl(connectionId: string | undefined, path?: string): string {
  if (!path) return '';
  if (/^https?:\/\//.test(path)) return path;
  const cleaned = path.replace(/^\/+/, '');
  if (cleaned.startsWith('api/')) return apiUrl(`/${cleaned}`);
  const key = cleaned.replace(/^v1\/media\//, '');
  if (!connectionId) return '#';
  return apiUrl(`/api/inbox/connections/${encodeURIComponent(connectionId)}/media?path=${encodeURIComponent(key)}`);
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

function avatarHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
}

function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Hoje';
  if (d.toDateString() === yesterday.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function mediaLabel(kind?: string): string {
  const labels: Record<string, string> = { image: 'Imagem', video: 'Vídeo', audio: 'Áudio', sticker: 'Sticker', document: 'Documento' };
  return labels[kind ?? 'document'] ?? 'Documento';
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface OutboxItem {
  tempId: string;
  text: string;
  attachments: File[];
  quotedReply: QuotedReply | null;
}

interface QuotedReply {
  messageId: string;
  senderName: string | null;
  text: string | null;
  mediaKind?: string;
}

export function InboxPage() {
  const { user } = useAuth();
  const canMessage = user?.role.permissions.includes('campaigns.view') ?? false;

  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);
  const [chats, setChats] = useState<UnifiedConversationDto[]>([]);
  const [chatsTotal, setChatsTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChat, setSelectedChat] = useState<UnifiedConversationDto | null>(null);
  const [messages, setMessages] = useState<InboxMessageDto[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(false);
  const [loadingChats, setLoadingChats] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [attachments, setAttachments] = useState<File[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [outbox, setOutbox] = useState<Map<string, OutboxItem>>(new Map());
  const [quotedReply, setQuotedReply] = useState<QuotedReply | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [connectionsLoaded, setConnectionsLoaded] = useState(false);

  const activeConnection = useMemo(() => connections.find((c) => c.id === activeConnectionId) ?? null, [connections, activeConnectionId]);

  const selectedChatConnection = useMemo(
    () => (selectedChat ? connections.find((c) => c.id === selectedChat.connectionId) ?? null : null),
    [connections, selectedChat]
  );

  const threadRingColor = selectedChatConnection?.color ?? selectedChat?.instanceColor ?? null;

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const stickToBottomRef = useRef(true);
  const readMarkedRef = useRef<Set<string>>(new Set());
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerEmptyRef = useRef(false);
  composerEmptyRef.current = draft === '' && attachments.length === 0 && quotedReply === null;
  const paramsRef = useRef({
    connectionId: activeConnectionId,
    searchQuery,
    selectedChatId: selectedChat?.chatId ?? null,
  });

  useEffect(() => {
    paramsRef.current = {
      connectionId: activeConnectionId,
      searchQuery,
      selectedChatId: selectedChat?.chatId ?? null,
    };
  }, [activeConnectionId, searchQuery, selectedChat?.chatId]);

  const restoredRef = useRef(false);
  useEffect(() => {
    if (!connectionsLoaded) return;
    if (restoredRef.current) return;
    try {
      const stored = localStorage.getItem(CONNECTIONS_KEY);
      if (stored && stored !== 'null' && stored !== '' && connections.some((c) => c.id === stored)) {
        setTimeout(() => setActiveConnectionId(stored), 0);
      } else if (stored === 'null' || stored === '' || !connections.some((c) => c.id === stored)) {
        const canOmnichannel = user?.role.dataScope === 'ALL' || user?.role.dataScope === 'TEAM';
        if (canOmnichannel) {
          setActiveConnectionId(null);
        } else if (connections[0]) {
          setActiveConnectionId(connections[0].id);
        }
      }
    } catch {
      // ignore
    }
    restoredRef.current = true;
  }, [connectionsLoaded, connections, user]);

  useEffect(() => {
    const update = () => setIsMobile(window.innerWidth <= 900);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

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

  const handleConnectionChange = useCallback((connectionId: string | null) => {
    setActiveConnectionId(connectionId);
    setChats([]);
    setChatsTotal(0);
    setSelectedChat(null);
    setMessages([]);

    readMarkedRef.current.clear();
  }, []);

  const fetchChatsPage = useCallback(async (append = false) => {
    const { connectionId, searchQuery: q } = paramsRef.current;
    if (connectionId === null) {
      setLoadingChats(true);
      try {
        const qs = new URLSearchParams({
          limit: String(CHAT_LIMIT),
          offset: String(append ? chats.length : 0),
          q,
        });
        const data = await apiRequest<UnifiedConversationsPageDto>(`/api/inbox/conversations?${qs}`);
        if (append) {
          setChats((prev) => [...prev, ...data.conversations]);
        } else {
          setChats((prev) => {
            const merged = new Map(prev.map((chat) => [chat.chatId, chat]));
            for (const item of data.conversations) merged.set(item.chatId, item);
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
        offset: String(append ? chats.length : 0),
        q,
      });
      const data = await apiRequest<{ chats: InboxChatSummaryDto[]; pagination: { limit: number; offset: number; total: number } }>(
        `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats?${qs}`,
      );
      const enriched: UnifiedConversationDto[] = data.chats.map((chat) => ({
        ...chat,
        connectionId,
        instanceColor: activeConnection?.color ?? '#2563EB',
        instancePhone: activeConnection?.phone ?? null,
        instanceName: activeConnection?.name ?? 'WhatsApp',
        icon: 'whatsapp' as const,
      }));
      if (append) {
        setChats((prev) => [...prev, ...enriched]);
        } else {
          setChats((prev) => {
            const merged = new Map(prev.map((chat) => [chat.chatId, chat]));
            for (const item of enriched) merged.set(item.chatId, item);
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
  }, [chats.length, selectedChat, activeConnection]);

  useEffect(() => {
    void fetchChatsPage();
  }, [fetchChatsPage]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setChats([]);
      setChatsTotal(0);
      void fetchChatsPage();
    }, SEARCH_DEBOUNCE_MS);
  };

  const handleLoadMoreChats = () => {
    if (loadingChats || chats.length >= chatsTotal || chats.length === 0) return;
    void fetchChatsPage(true);
  };

  const fetchMessages = useCallback(
    async (older = false, before?: number, beforeId?: string) => {
      const { selectedChatId } = paramsRef.current;
      if (!selectedChatId) return;
      const chat = selectedChat;
      const connectionId = chat?.connectionId ?? activeConnectionId;
      if (!connectionId) return;
      setLoadingMessages(true);
      try {
        const qs = new URLSearchParams({ limit: String(MSG_LIMIT) });
        if (before !== undefined) qs.set('before', String(before));
        if (beforeId) qs.set('beforeId', beforeId);
        const url = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/messages?${qs}`;
        const data = await apiRequest<{ messages: InboxMessageDto[] }>(url);
        const next = data.messages;
        if (older) {
          setMessages((prev) => [...next, ...prev]);
        } else {
          setMessages(next);
          stickToBottomRef.current = true;
        }
        const incoming = next.filter((m) => !m.fromMe && m.status !== 'read');
        const ids = incoming.filter((m) => !readMarkedRef.current.has(m.id)).map((m) => m.id);
        ids.forEach((id) => readMarkedRef.current.add(id));
        if (ids.length > 0) {
          const readUrl = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/read`;
          void apiRequest(readUrl, { method: 'POST', body: { ids } }).catch(() => {
            // fire-and-forget: read receipts never block the UI
          });
        }
      } catch (error) {
        if (!older) setPageError(errorMessage(error));
      } finally {
        setLoadingMessages(false);
      }
    },
    [activeConnectionId, selectedChat],
  );

  const selectChat = useCallback((chat: UnifiedConversationDto) => {
    setSelectedChat(chat);
    setMessages([]);

    setSendError(null);
    readMarkedRef.current.clear();
    stickToBottomRef.current = true;
  }, []);

  useEffect(() => {
    const { selectedChatId } = paramsRef.current;
    if (!selectedChatId) return;
    void fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    const chatsTimer = setInterval(() => {
      if (document.visibilityState === 'visible') void fetchChatsPage();
    }, CHATS_POLL_MS);
    const messagesTimer = setInterval(() => {
      if (paramsRef.current.selectedChatId && document.visibilityState === 'visible') void fetchMessages();
    }, MESSAGES_POLL_MS);
    return () => {
      clearInterval(chatsTimer);
      clearInterval(messagesTimer);
    };
  }, [fetchChatsPage, fetchMessages]);

  const deliverOutboxItem = useCallback(async (item: OutboxItem) => {
    const chatId = selectedChat?.chatId;
    const connectionId = selectedChat?.connectionId ?? activeConnectionId;
    if (!chatId || !connectionId) throw new Error('Conexão da conversa não encontrada.');
    const file = item.attachments[0];
    const baseUrl = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(chatId)}`;
    let created: InboxMessageDto;
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      if (item.text) formData.append('caption', item.text);
      if (item.quotedReply) formData.append('replyToId', item.quotedReply.messageId);
      created = await apiRequest<InboxMessageDto>(`${baseUrl}/media`, { method: 'POST', body: formData });
    } else {
      created = await apiRequest<InboxMessageDto>(`${baseUrl}/messages`, {
        method: 'POST',
        body: { text: item.text, replyToId: item.quotedReply?.messageId },
      });
    }
    setOutbox((prev) => {
      const next = new Map(prev);
      next.delete(item.tempId);
      return next;
    });
    setMessages((prev) => prev.map((message) => message.id === item.tempId ? created : message));
  }, [selectedChat, activeConnectionId]);

  const handleRetry = useCallback(async (messageId: string) => {
    const item = outbox.get(messageId);
    if (!item) return;
    setSending(true);
    setSendError(null);
    setMessages((prev) => prev.map((message) => message.id === messageId ? { ...message, status: 'pending' } : message));
    try {
      await deliverOutboxItem(item);
    } catch (error) {
      setMessages((prev) => prev.map((message) => message.id === messageId ? { ...message, status: 'failed' } : message));
      setSendError(errorMessage(error));
    } finally {
      setSending(false);
    }
  }, [outbox, deliverOutboxItem]);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if ((!text && attachments.length === 0) || !selectedChat) return;
    const now = Date.now();
    const items: OutboxItem[] = [
      ...(text ? [{ tempId: `temp-${now}-text`, text, attachments: [], quotedReply }] : []),
      ...attachments.map((file, index) => ({ tempId: `temp-${now}-${index}`, text, attachments: [file], quotedReply })),
    ];
    const optimistic: InboxMessageDto[] = items.map((item, index) => ({
      id: item.tempId,
      instance: selectedChat.instanceName,
      chatId: selectedChat.chatId,
      sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
      fromMe: true,
      type: item.attachments.length > 0 ? 'media' : 'text',
      text: item.text || item.attachments[0]?.name || '',
      timestamp: now + index,
      status: 'pending',
      ...(item.quotedReply ? {
        replyTo: {
          id: item.quotedReply.messageId,
          ...(item.quotedReply.text ? { text: item.quotedReply.text } : {}),
        },
      } : {}),
    }));
    setOutbox((prev) => {
      const next = new Map(prev);
      items.forEach((item) => next.set(item.tempId, item));
      return next;
    });
    setMessages((prev) => [...prev, ...optimistic].sort((a, b) => a.timestamp - b.timestamp));
    stickToBottomRef.current = true;
    // INBOX-199: guarda o rascunho antes de limpar; se todas as tentativas falharem e o
    // compositor ficou vazio, restaura rascunho/anexos/citação sem sobrescrever texto novo do usuário.
    const sendSnapshot = { draft, attachments: [...attachments], quotedReply };
    setDraft('');
    setAttachments([]);
    setQuotedReply(null);
    setSendError(null);
    setSending(true);
    let allFailed = true;
    for (const item of items) {
      try {
        await deliverOutboxItem(item);
        allFailed = false;
      } catch (error) {
        setMessages((prev) => prev.map((message) => message.id === item.tempId ? { ...message, status: 'failed' } : message));
        setSendError(errorMessage(error));
      }
    }
    setSending(false);
    if (allFailed && composerEmptyRef.current) {
      setDraft(sendSnapshot.draft);
      setAttachments(sendSnapshot.attachments);
      setQuotedReply(sendSnapshot.quotedReply);
    }
  }, [draft, attachments, quotedReply, selectedChat, user, deliverOutboxItem]);

  const handleTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;
    const newFiles = Array.from(files).slice(0, 5 - attachments.length);
    setAttachments((prev) => [...prev, ...newFiles]);
    event.target.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const clearQuotedReply = () => setQuotedReply(null);

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    stickToBottomRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < SCROLL_NEAR_BOTTOM_PX;
  };

  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => a.timestamp - b.timestamp),
    [messages],
  );

  const charCount = draft.length;
  const MAX_TEXT_LENGTH = 4096;
  const charCountWarn = charCount > MAX_TEXT_LENGTH * 0.9;
  const canSend = (draft.trim() !== '' || attachments.length > 0) && !sending && canMessage;

  if (!canMessage) {
    return (
      <section className="inbox-page" aria-label="Caixa de entrada">
        <div className="state-panel empty-state" role="alert">
          <Icon name="warning" size={22} />
          <h2>Sem permissão</h2>
          <p>Seu perfil não tem permissão para ler ou enviar mensagens (campanhas.view).</p>
        </div>
      </section>
    );
  }

  return (
    <section className={`inbox-page${isMobile && selectedChat ? ' sidebar-hidden' : ''}`} aria-label="Caixa de entrada">
      {pageError && (
        <div className="inbox-error-banner" role="alert">
          <Icon name="warning" size={14} />
          <strong>Não foi possível carregar os dados</strong>
          <span>{pageError}</span>
          <button className="button-quiet" type="button" onClick={fetchConnections}>
            Tentar novamente
          </button>
        </div>
      )}

      {!loadingConnections && connections.length === 0 && (
        <div className="inbox-empty">
          <span className="state-icon" style={{ background: 'var(--orange-100)', color: 'var(--orange-600)' }}>
            <Icon name="warning" size={20} />
          </span>
          <strong>Nenhuma conexão WhatsApp</strong>
          <p>Crie uma conexão em Conexões para começar a usar a caixa de entrada.</p>
          <Link to="/conexoes" className="button button-secondary button-compact" type="button">
            Ir para Conexões
          </Link>
        </div>
      )}

      {!loadingConnections && connections.length > 0 && (
        <>
          <div className="inbox-topbar">
            <div className="inbox-search search-field">
              <Icon name="search" size={14} />
              <input
                className="text-input"
                aria-label="Buscar conversas"
                placeholder="Buscar conversas"
                value={searchQuery}
                onChange={handleSearchChange}
              />
            </div>

            <ChannelSwitcher
              connections={connections}
              activeConnectionId={activeConnectionId}
              user={user!}
              onChange={handleConnectionChange}
              chats={chats}
            />
          </div>

          <aside className="inbox-sidebar" aria-label="Conexões e conversas">
            {!loadingConnections && connections.length > 0 && (
              <>
                <UnifiedConversationList
                  chats={chats}
                  connections={connections}
                  activeConnectionId={activeConnectionId}
                  loading={loadingChats}
                  selectedChat={selectedChat}
                  onSelectChat={selectChat}
                  onLoadMore={handleLoadMoreChats}
                  hasMore={chats.length < chatsTotal}
                  searchQuery={searchQuery}
                />
              </>
            )}
          </aside>

          <div className="inbox-thread">
            {!selectedChat ? (
              <div className="state-panel empty-state">
                <span className="state-icon"><Icon name="chat" size={22} /></span>
                <h2>Selecione uma conversa</h2>
                <p>Escolha um contato na lista ao lado para enviar e receber mensagens pelo WhatsApp.</p>
              </div>
            ) : (
              <>
                <header className="inbox-thread-header">
                  {isMobile && (
                    <button
                      className="inbox-back"
                      type="button"
                      aria-label="Voltar à lista de conversas"
                      onClick={() => {
                        setSelectedChat(null);
                        setMessages([]);

                      }}
                    >
                      Voltar
                    </button>
                  )}
                  <div className="inbox-thread-avatar">
                    <span
                      className="avatar"
                      style={{
                        backgroundColor: `hsl(${avatarHue(selectedChat.displayName)}, 65%, 60%)`,
                        ...(threadRingColor ? { boxShadow: `0 0 0 3px ${threadRingColor}` } : {}),
                      }}
                      aria-hidden="true"
                    >
                      {initials(selectedChat.displayName)}
                    </span>
                  </div>
                  <div className="inbox-thread-info">
                    <div className="inbox-thread-name">{selectedChat.displayName}</div>
                    <div className="inbox-thread-sub">
                      {selectedChat.isGroup ? 'Grupo' : selectedChat.contact ? 'Contato do CRM' : 'WhatsApp'}
                      {selectedChat.contact && ` · ${selectedChat.contact.name}`}
                      <span className="inbox-channel-chip" aria-hidden="true">
                        <span className="inbox-chip-dot" style={{ backgroundColor: selectedChat.instanceColor }} aria-hidden="true" />
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
                        </svg>
                        <span className="inbox-chip-name">{selectedChat.instanceName}</span>
                        {selectedChat.instancePhone && (
                          <span className="inbox-chip-phone">{formatPhone(selectedChat.instancePhone)}</span>
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="inbox-thread-meta">
                    {selectedChat.contact && (
                      <span className="inbox-chip contact" aria-hidden="true">
                        <Icon name="user" size={11} /> {selectedChat.contact.name}
                      </span>
                    )}
                    {selectedChat.isGroup && (
                      <span className="inbox-chip group" aria-hidden="true">
                        <Icon name="users" size={11} /> Grupo
                      </span>
                    )}
                    {selectedChatConnection && (
                      <span className="inbox-thread-status" aria-label={`Status do canal: ${selectedChatConnection.status === 'connected' ? 'online' : 'offline'}`}>
                        <span
                          className="w-2.5 h-2.5 rounded-full inbox-status-dot"
                          style={{
                            backgroundColor:
                              selectedChatConnection.status === 'connected' ? 'var(--success)' : 'var(--ink-400)',
                          }}
                          aria-hidden="true"
                        />
                        <span className="sr-only">
                          {selectedChatConnection.status === 'connected' ? 'online' : 'offline'}
                        </span>
                      </span>
                    )}
                  </div>
                </header>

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

                <div className="inbox-messages" ref={messagesContainerRef} role="log" aria-label="Mensagens da conversa" onScroll={handleMessagesScroll}>
                  {loadingMessages && messages.length === 0 && (
                    <div className="state-panel" role="status" style={{ padding: '32px 12px' }}>
                      <span className="button-spinner dark" aria-hidden="true" />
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
                  {sortedMessages.map((message) => {
                    const isOwn = message.fromMe;
                    const chatConnection = selectedChat?.connectionId ? connections.find((c) => c.id === selectedChat.connectionId) : activeConnection;
                    const bubbleColor = chatConnection?.color ?? selectedChat?.instanceColor ?? 'var(--ink-950)';
                    const showAvatar = !isOwn && (!message.sender?.name || message.type === 'system');
                    return (
                      <div key={`msg-${message.id}`} className="message-wrapper">
                        {(() => {
                          const day = dayLabel(message.timestamp);
                          const prevMsg = sortedMessages.find((m) => m.timestamp < message.timestamp);
                          const prevDay = prevMsg ? dayLabel(prevMsg.timestamp) : null;
                          const showDay = day !== prevDay;
                          return showDay ? (
                            <div className="inbox-day" key={`day-${message.id}`}>
                              <div className="inbox-day-line" />
                              <span className="inbox-day-label">{day}</span>
                              <div className="inbox-day-line" />
                            </div>
                          ) : null;
                        })()}
                        <div className={`inbox-message${isOwn ? ' outgoing' : ' incoming'}`}>
                          {showAvatar && (
                            <div className="inbox-message-avatar">
                              <span
                                className="avatar"
                                style={{ backgroundColor: `hsl(${avatarHue(message.sender?.name ?? 'Unknown')}, 65%, 60%)` }}
                                aria-hidden="true"
                              >
                                {initials(message.sender?.name ?? 'Unknown')}
                              </span>
                            </div>
                          )}
                          <div style={{ flex: '0 0 auto', maxWidth: '72%', position: 'relative' }}>
                            <div className={`inbox-bubble${isOwn ? ' outgoing' : ' incoming'}`} style={isOwn ? ({ '--bubble': bubbleColor } as CSSProperties) : {}}>
                              {message.revoked ? (
                                <p style={{ margin: 0, fontStyle: 'italic', color: 'var(--ink-500)' }}>Mensagem removida</p>
                              ) : message.type === 'media' && message.media ? (
                                <div className="inbox-media">
                                  {message.media.kind === 'image' && (
                                    <img src={mediaUrl(selectedChat?.connectionId, message.media.path)} alt={message.text ?? 'Imagem'} style={{ maxWidth: '100%', borderRadius: '8px' }} />
                                  )}
                                  {message.media.kind === 'video' && (
                                    <video src={mediaUrl(selectedChat?.connectionId, message.media.path)} controls preload="metadata" style={{ maxWidth: '100%', borderRadius: '8px' }} />
                                  )}
                                  {message.media.kind === 'audio' && (
                                    <audio src={mediaUrl(selectedChat?.connectionId, message.media.path)} controls preload="metadata" style={{ width: '260px', maxWidth: '100%' }} />
                                  )}
                                  {(message.media.kind === 'document' || message.media.kind === 'sticker') && (
                                    <a
                                      href={mediaUrl(selectedChat?.connectionId, message.media.path)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inbox-document"
                                      aria-label={`Abrir ${mediaLabel(message.media.kind)}${message.media.kind === 'document' ? ` (${formatFileSize(message.media.size)})` : ''}`}
                                    >
                                      <Icon name="download" size={14} />
                                      <div>
                                        <strong>{message.text ?? mediaLabel(message.media.kind)}</strong>
                                        <span>{formatFileSize(message.media.size)}</span>
                                      </div>
                                    </a>
                                  )}
                                  {message.text && <p style={{ margin: '8px 0 0' }}>{message.text}</p>}
                                </div>
                              ) : (
                                <p style={{ margin: 0 }}>{message.text}</p>
                              )}
                              <span className="inbox-message-time">{formatTime(message.timestamp)}</span>
                            </div>
                            {isOwn && (
                              <div className="inbox-message-status">
                                {message.status === 'pending' && (
                                  <span title="Enviando…" aria-label="Enviando">
                                    <Icon name="clock" size={12} />
                                  </span>
                                )}
                                {message.status === 'sent' && (
                                  <span className="status-sent" title="Enviado" aria-label="Enviado">
                                    <Icon name="check" size={12} />
                                  </span>
                                )}
                                {message.status === 'delivered' && (
                                  <span className="status-delivered" title="Entregue" aria-label="Entregue">
                                    <Icon name="check-check" size={12} />
                                  </span>
                                )}
                                {message.status === 'read' && (
                                  <span className="status-read" title="Lido" aria-label="Lido">
                                    <Icon name="check-check" size={12} />
                                  </span>
                                )}
                                {message.status === 'failed' && (
                                  <>
                                    <span className="status-failed" title="Falha ao enviar" aria-label="Falha ao enviar">
                                      <Icon name="warning" size={12} />
                                    </span>
                                    <button
                                      className="inbox-retry"
                                      type="button"
                                      onClick={() => handleRetry(message.id)}
                                      aria-label="Tentar enviar novamente"
                                    >
                                      Tentar novamente
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                <div className="inbox-composer">
                  {quotedReply && (
                    <div className="inbox-quoted-bar">
                      <strong>{quotedReply.senderName ?? 'Mensagem'}</strong>
                      <span>{quotedReply.text ?? '[Mídia]'}</span>
                      <button className="button-quiet" type="button" onClick={clearQuotedReply} aria-label="Remover citação">
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  )}
                  <div className="inbox-composer-wrap">
                    <div className="inbox-textarea-wrap">
                      <label htmlFor="inbox-textarea" className="sr-only">Mensagem</label>
                      <textarea
                        id="inbox-textarea"
                        className="inbox-textarea"
                        placeholder="Digite uma mensagem…"
                        value={draft}
                        onChange={handleTextChange}
                        onKeyDown={handleKeyDown}
                        rows={1}
                        style={{ height: 'auto', minHeight: '44px' }}
                      />
                    </div>
                    <div className="inbox-composer-actions">
                      <label
                        className="inbox-attach"
                        tabIndex={0}
                        aria-label="Anexar arquivo"
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            attachInputRef.current?.click();
                          }
                        }}
                      >
                        <Icon name="copy" size={16} aria-hidden="true" />
                        <span>Anexar</span>
                        <input
                          ref={attachInputRef}
                          type="file"
                          accept="image/*,video/*,audio/*,application/pdf"
                          onChange={handleFileChange}
                          hidden
                        />
                      </label>
                      {attachments.map((file, idx) => (
                        <div key={idx} className="inbox-attach-preview">
                          <span>{file.name}</span>
                          <button type="button" className="button-quiet" onClick={() => removeAttachment(idx)} aria-label="Remover anexo">
                            <Icon name="close" size={14} />
                          </button>
                        </div>
                      ))}
                      <div className={`inbox-char-count${charCountWarn ? ' warn' : ''}`}>
                        {charCount} / {MAX_TEXT_LENGTH}
                      </div>
                      <button
                        className="button button-primary inbox-send"
                        type="button"
                        onClick={handleSend}
                        disabled={!canSend}
                        aria-label="Enviar mensagem"
                      >
                        <Icon name="arrow-right" size={16} aria-hidden="true" />
                        <span className="inbox-send-text">Enviar</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}