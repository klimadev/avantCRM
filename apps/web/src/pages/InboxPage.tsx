import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  ChannelConnectionDto,
  InboxChatSummaryDto,
  InboxMessageDto,
  InboxMediaKind,
} from '@avantcrm/contracts';
import { useAuth } from '../auth/auth-context';
import { Icon } from '../components/Icon';
import { apiRequest, apiUrl, errorMessage } from '../lib/api';
import '../styles/inbox.css';

const CONNECTIONS_KEY = 'avantcrm.inbox.connectionId';
const CHAT_LIMIT = 30;
const MSG_LIMIT = 50;
const CHATS_POLL_MS = 5000;
const MESSAGES_POLL_MS = 4000;
const SEARCH_DEBOUNCE_MS = 300;
const MAX_TEXT_LENGTH = 4096;
const SCROLL_NEAR_BOTTOM_PX = 80;

type OutboxItem = {
  text?: string | undefined;
  file?: File | undefined;
  caption?: string | undefined;
  replyToId?: string | undefined;
  connectionId: string;
  chatId: string;
};

type QuotedReply = {
  id: string;
  text?: string;
  senderName?: string;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';
}

function avatarHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash << 5) - hash + name.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 360;
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function dayLabel(timestamp: number): string {
  const day = new Date(timestamp);
  day.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const value = day.getTime();
  if (value === today.getTime()) return 'Hoje';
  if (value === yesterday.getTime()) return 'Ontem';
  return day.toLocaleDateString('pt-BR');
}

function mediaLabel(kind: InboxMediaKind): string {
  const labels: Record<InboxMediaKind, string> = {
    image: 'Imagem',
    video: 'Vídeo',
    audio: 'Áudio',
    sticker: 'Figurinha',
    document: 'Documento',
  };
  return labels[kind];
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  const kib = bytes / 1024;
  if (kib < 1024) return `${Math.round(kib)} KB`;
  return `${(kib / 1024).toFixed(1)} MB`;
}

export function InboxPage() {
  const { user } = useAuth();
  const canMessage = user?.role.permissions.includes('campaigns.view') ?? false;

  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null);
  const [chats, setChats] = useState<InboxChatSummaryDto[]>([]);
  const [chatsTotal, setChatsTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChat, setSelectedChat] = useState<InboxChatSummaryDto | null>(null);
  const [messages, setMessages] = useState<InboxMessageDto[]>([]);
  const [hasMore, setHasMore] = useState(true);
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

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const readMarkedRef = useRef<Set<string>>(new Set());
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const paramsRef = useRef({
    connectionId: selectedConnectionId,
    searchQuery,
    selectedChatId: selectedChat?.chatId ?? null,
  });

  useEffect(() => {
    paramsRef.current = {
      connectionId: selectedConnectionId,
      searchQuery,
      selectedChatId: selectedChat?.chatId ?? null,
    };
  }, [selectedConnectionId, searchQuery, selectedChat?.chatId]);

  useEffect(() => {
    if (selectedConnectionId) {
      try {
        localStorage.setItem(CONNECTIONS_KEY, selectedConnectionId);
      } catch {
        // localStorage may be unavailable in private mode; ignore.
      }
    }
  }, [selectedConnectionId]);
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current) return;
    try {
      const stored = localStorage.getItem(CONNECTIONS_KEY);
      if (stored && connections.some((c) => c.id === stored)) {
        setTimeout(() => setSelectedConnectionId(stored), 0);
      }
    } catch {
      // ignore
    }
    restoredRef.current = true;
  }, [connections]);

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
      const data = await apiRequest<ChannelConnectionDto[]>('/api/inbox/connections');
      setConnections(data);
      if (!selectedConnectionId && data.length > 0) {
        const preferred = data.find((c) => c.status === 'connected') ?? data[0]!;
        setSelectedConnectionId(preferred.id);
      }
    } catch (error) {
      setPageError(errorMessage(error));
    } finally {
      setLoadingConnections(false);
    }
  }, [selectedConnectionId]);

  useEffect(() => {
    setTimeout(() => {
      void fetchConnections();
    }, 0);
  }, [fetchConnections]);

  const handleConnectionChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setSelectedConnectionId(event.target.value);
    setChats([]);
    setChatsTotal(0);
    setSelectedChat(null);
    setMessages([]);
    setHasMore(true);
    readMarkedRef.current.clear();
  };

  const fetchChatsPage = useCallback(async (append = false) => {
    const { connectionId, searchQuery: q } = paramsRef.current;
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
      if (append) {
        setChats((prev) => [...prev, ...data.chats]);
      } else {
        setChats(data.chats);
        if (selectedChat && !data.chats.some((c) => c.chatId === selectedChat.chatId)) {
          setSelectedChat(null);
          setMessages([]);
          setHasMore(true);
        }
      }
      setChatsTotal(data.pagination.total);
    } catch (error) {
      if (!append) setPageError(errorMessage(error));
    } finally {
      setLoadingChats(false);
    }
  }, [chats.length, selectedChat]);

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
      const { connectionId, selectedChatId } = paramsRef.current;
      if (!connectionId || !selectedChatId) return;
      setLoadingMessages(true);
      try {
        const qs = new URLSearchParams({ limit: String(MSG_LIMIT) });
        if (before !== undefined) qs.set('before', String(before));
        if (beforeId) qs.set('beforeId', beforeId);
        const data = await apiRequest<{ messages: InboxMessageDto[] }>(
          `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/messages?${qs}`,
        );
        const next = data.messages;
        if (older) {
          setMessages((prev) => [...next, ...prev]);
        } else {
          setMessages(next);
          stickToBottomRef.current = true;
        }
        setHasMore(next.length === MSG_LIMIT);
        const incoming = next.filter((m) => !m.fromMe && m.status !== 'read');
        const ids = incoming.filter((m) => !readMarkedRef.current.has(m.id)).map((m) => m.id);
        ids.forEach((id) => readMarkedRef.current.add(id));
        if (ids.length > 0) {
          void apiRequest(
            `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/read`,
            { method: 'POST', body: { ids } },
          ).catch(() => {
            // fire-and-forget: read receipts never block the UI
          });
        }
      } catch (error) {
        if (!older) setPageError(errorMessage(error));
      } finally {
        setLoadingMessages(false);
      }
    },
    [],
  );

  const selectChat = useCallback((chat: InboxChatSummaryDto) => {
    setSelectedChat(chat);
    setMessages([]);
    setHasMore(true);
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
    const chatsTimer = setInterval(() => void fetchChatsPage(), CHATS_POLL_MS);
    const messagesTimer = setInterval(() => {
      if (paramsRef.current.selectedChatId && document.visibilityState === 'visible') {
        void fetchMessages();
      }
    }, MESSAGES_POLL_MS);
    return () => {
      clearInterval(chatsTimer);
      clearInterval(messagesTimer);
    };
  }, [fetchChatsPage, fetchMessages]);

  const buildOptimisticMessage = (text: string, tempId: string): InboxMessageDto => ({
    id: tempId,
    instance: selectedConnectionId ?? '',
    chatId: selectedChat?.chatId ?? '',
    sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
    fromMe: true,
    type: 'text',
    text,
    timestamp: Date.now(),
    status: 'pending',
  });

  const sendTextMessage = useCallback(
    async (text: string, tempId: string, replyToId?: string) => {
      if (!selectedConnectionId || !selectedChat) return;
      setPageError(null);
      const optimistic = buildOptimisticMessage(text, tempId);
      setOutbox((prev) => new Map(prev).set(tempId, { text, connectionId: selectedConnectionId, chatId: selectedChat.chatId, replyToId }));
      setMessages((prev) => [...prev, optimistic].sort((a, b) => a.timestamp - b.timestamp));
      stickToBottomRef.current = true;
      try {
        const created = await apiRequest<InboxMessageDto>(
          `/api/inbox/connections/${encodeURIComponent(selectedConnectionId)}/chats/${encodeURIComponent(selectedChat.chatId)}/messages`,
          { method: 'POST', body: { text, replyToId: replyToId ?? undefined } },
        );
        setOutbox((prev) => {
          const next = new Map(prev);
          next.delete(tempId);
          return next;
        });
        setMessages((prev) => prev.map((m) => (m.id === tempId ? created : m)));
      } catch (error) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m)),
        );
        setSendError(errorMessage(error));
      }
    },
    [selectedConnectionId, selectedChat],
  );

  const sendMediaMessage = useCallback(
    async (file: File, tempId: string, caption?: string, replyToId?: string) => {
      if (!selectedConnectionId || !selectedChat) return;
      setPageError(null);
      const optimistic: InboxMessageDto = {
        id: tempId,
        instance: selectedConnectionId,
        chatId: selectedChat.chatId,
        sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
        fromMe: true,
        type: 'media',
        timestamp: Date.now(),
        status: 'pending',
      };
      setOutbox((prev) => new Map(prev).set(tempId, { file, caption, connectionId: selectedConnectionId, chatId: selectedChat.chatId, replyToId }));
      setMessages((prev) => [...prev, optimistic].sort((a, b) => a.timestamp - b.timestamp));
      stickToBottomRef.current = true;
      try {
        const formData = new FormData();
        formData.append('file', file);
        if (caption !== undefined) formData.append('caption', caption);
        if (replyToId) formData.append('replyToId', replyToId);
        const created = await apiRequest<InboxMessageDto>(
          `/api/inbox/connections/${encodeURIComponent(selectedConnectionId)}/chats/${encodeURIComponent(selectedChat.chatId)}/media`,
          { method: 'POST', body: formData },
        );
        setOutbox((prev) => {
          const next = new Map(prev);
          next.delete(tempId);
          return next;
        });
        setMessages((prev) => prev.map((m) => (m.id === tempId ? created : m)));
      } catch (error) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, status: 'failed' } : m)),
        );
        setSendError(errorMessage(error));
      }
    },
    [selectedConnectionId, selectedChat],
  );

  const handleSend = useCallback(() => {
    if (!canMessage || !selectedConnectionId || !selectedChat) return;
    setPageError(null);
    if (attachments.length > 0) {
      setSending(true);
      void (async () => {
        try {
          for (const file of attachments) {
            await sendMediaMessage(file, `opt-${Date.now()}`, draft.trim() || undefined, quotedReply?.id ?? undefined);
          }
        } finally {
          setSending(false);
          setAttachments([]);
          setDraft('');
          setQuotedReply(null);
        }
      })();
      return;
    }
    const text = draft.trim();
    if (!text) return;
    const tempId = `opt-${Date.now()}`;
    void sendTextMessage(text, tempId, quotedReply?.id ?? undefined);
    setDraft('');
    setQuotedReply(null);
  }, [canMessage, attachments, draft, sending, selectedConnectionId, selectedChat, quotedReply, sendMediaMessage, sendTextMessage]);

  const handleRetry = useCallback((tempId: string) => {
    const item = outbox.get(tempId);
    if (!item) return;
    setMessages((prev) => prev.filter((m) => m.id !== tempId));
    setOutbox((prev) => {
      const next = new Map(prev);
      next.delete(tempId);
      return next;
    });
    setSendError(null);
    if (item.file) {
      void sendMediaMessage(item.file, `opt-${Date.now()}`, item.caption, item.replyToId);
    } else if (item.text !== undefined) {
      void sendTextMessage(item.text, `opt-${Date.now()}`, item.replyToId);
    }
  }, [outbox, sendMediaMessage, sendTextMessage]);


  const handleTextChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(event.target.value);
    setSendError(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    if (files.length === 0) return;
    setAttachments((prev) => [...prev, ...files]);
    event.target.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const clearQuotedReply = () => setQuotedReply(null);

  const charCount = draft.length;
  const charCountWarn = charCount > MAX_TEXT_LENGTH - 200;
  const canSend =
    (draft.trim().length > 0 || attachments.length > 0) &&
    !sending &&
    canMessage &&
    !!selectedConnectionId &&
    !!selectedChat;

  const scrollToBottom = useCallback(() => {
    const end = messagesEndRef.current;
    if (!end) return;
    end.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, []);

  useEffect(() => {
    if (!stickToBottomRef.current) return;
    const container = messagesContainerRef.current;
    if (!container) return;
    const nearBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < SCROLL_NEAR_BOTTOM_PX;
    if (nearBottom) scrollToBottom();
  }, [messages, selectedChat, scrollToBottom]);

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    stickToBottomRef.current =
      container.scrollHeight - container.scrollTop - container.clientHeight < SCROLL_NEAR_BOTTOM_PX;
  };

  const loadOlderMessages = useCallback(() => {
    if (loadingMessages || !hasMore || messages.length === 0) return;
    const container = messagesContainerRef.current;
    const heightBefore = container ? container.scrollHeight : 0;
    const oldest = messages[0];
    if (!oldest) return;
    void fetchMessages(true, oldest.timestamp, oldest.id).then(() => {
      if (container && heightBefore > 0) {
        container.scrollTop += Math.max(0, container.scrollHeight - heightBefore);
      }
    });
  }, [loadingMessages, hasMore, messages.length, fetchMessages]);

  const chatPreview = useMemo(() => {
    const map = new Map<string, string>();
    for (const chat of chats) {
      const last = chat.lastMessage;
      if (!last) {
        map.set(chat.chatId, 'Sem mensagens');
        continue;
      }
      if (last.revoked) {
        map.set(chat.chatId, 'Mensagem removida');
        continue;
      }
      let text = '';
      if (last.type === 'media') {
        text = `[${mediaLabel(last.media?.kind ?? 'document')}]`;
      } else if (last.text) {
        text = last.text;
      } else {
        text = '(sem conteúdo)';
      }
      const prefix = last.fromMe ? 'Você: ' : last.sender.name ? `${last.sender.name}: ` : '';
      map.set(chat.chatId, prefix + text);
    }
    return map;
  }, [chats]);

  const sortedMessages = useMemo(
    () => [...messages].sort((a, b) => a.timestamp - b.timestamp),
    [messages],
  );

  if (!canMessage) {
    return (
      <section className="inbox-page" aria-label="Caixa de entrada">
        <div className="state-panel empty-state" role="alert">
          <span className="state-icon"><Icon name="warning" size={22} /></span>
          <h2>Sem acesso à caixa de entrada</h2>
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
          <button className="button-quiet" type="button" onClick={() => { setPageError(null); void fetchConnections(); void fetchChatsPage(); }}>
            Tentar novamente
          </button>
        </div>
      )}
      <aside className="inbox-sidebar" aria-label="Conexões e conversas">
        <header className="inbox-sidebar-header">
          <div className="inbox-sidebar-title">Conexão</div>
          <div className="inbox-sidebar-actions">
            <select
              className="text-input"
              aria-label="Conexão WhatsApp"
              value={selectedConnectionId ?? ''}
              onChange={handleConnectionChange}
              disabled={loadingConnections || connections.length === 0}
            >
              <option value="">Selecionar conexão</option>
              {connections.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </header>

        {loadingConnections && (
          <div className="state-panel" style={{ padding: '24px 12px' }}>
            <p style={{ fontSize: '11px', color: 'var(--ink-500)' }}>Carregando conexões…</p>
          </div>
        )}

        {!loadingConnections && connections.length === 0 && (
          <div className="inbox-empty">
            <span className="state-icon" style={{ background: 'var(--orange-100)', color: 'var(--orange-600)' }}>
              <Icon name="warning" size={20} />
            </span>
            <strong>Nenhuma conexão WhatsApp</strong>
            <p>Crie uma conexão em Campanhas para começar a usar a caixa de entrada.</p>
            <Link to="/campanhas" className="button button-secondary button-compact" type="button">
              Ir para Campanhas
            </Link>
          </div>
        )}

        {!loadingConnections && connections.length > 0 && (
          <>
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
            <div className="inbox-chats" aria-label="Lista de conversas">
              {loadingChats && chats.length === 0 && (
                <div className="state-panel" style={{ padding: '24px 12px' }}>
                  <p style={{ fontSize: '11px', color: 'var(--ink-500)' }}>Carregando conversas…</p>
                </div>
              )}
              {!loadingChats && chats.length === 0 && (
                <div className="inbox-empty">
                  <span className="state-icon"><Icon name="chat" size={20} /></span>
                  <strong>Nenhuma conversa ainda</strong>
                  <p>{searchQuery ? 'Nenhuma conversa corresponde à busca.' : 'Selecione uma conversa para começar a trocar mensagens.'}</p>
                </div>
              )}
              {!loadingChats &&
                chats.map((chat) => {
                  const active = selectedChat?.chatId === chat.chatId;
                  const preview = chatPreview.get(chat.chatId) ?? '';
                  return (
                    <div
                      key={chat.chatId}
                      className={`inbox-chat${active ? ' active' : ''}`}
                      aria-selected={active}
                      role="option"
                      aria-label={`${chat.displayName}${preview ? '. ' + preview : ''}`}
                      onClick={() => selectChat(chat)}
                    >
                      <div className="inbox-chat-avatar">
                        <span
                          className="avatar"
                          style={{ backgroundColor: `hsl(${avatarHue(chat.displayName)}, 65%, 60%)` }}
                          aria-hidden="true"
                        >
                          {initials(chat.displayName)}
                        </span>
                      </div>
                      {chat.isGroup && (
                        <span className="inbox-chat-status" style={{ background: 'var(--orange-500)' }} aria-hidden="true" />
                      )}
                      <div className="inbox-chat-body">
                        <div className="inbox-chat-name">{chat.displayName}</div>
                        <div className={`inbox-chat-preview${chat.lastMessage?.fromMe ? ' outgoing' : ''}`}>{preview}</div>
                      </div>
                      <div className="inbox-chat-time">{formatTime(chat.lastMessage?.timestamp ?? 0)}</div>
                    </div>
                  );
                })}
            </div>
            <div className="inbox-load-more">
              <button
                className="button button-secondary button-compact"
                type="button"
                onClick={handleLoadMoreChats}
                disabled={loadingChats || chats.length >= chatsTotal || chats.length === 0}
                aria-label="Carregar conversas mais antigas"
              >
                Carregar mais conversas
              </button>
            </div>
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
                    setHasMore(true);
                  }}
                >
                  Voltar
                </button>
              )}
              <div className="inbox-thread-avatar">
                <span
                  className="avatar"
                  style={{ backgroundColor: `hsl(${avatarHue(selectedChat.displayName)}, 65%, 60%)` }}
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
                <div className="state-panel" style={{ padding: '24px 0', textAlign: 'center' }}>
                  <p style={{ fontSize: '11px', color: 'var(--ink-500)' }}>Carregando mensagens…</p>
                </div>
              )}
              {!loadingMessages && messages.length === 0 && (
                <div className="state-panel empty-state" style={{ padding: '24px 0', textAlign: 'center', margin: '0 14px' }}>
                  <span className="state-icon"><Icon name="chat" size={20} /></span>
                  <h2>Sem mensagens ainda</h2>
                  <p>Envie a primeira mensagem para iniciar a conversa.</p>
                </div>
              )}
              {sortedMessages.map((message) => renderMessage(message))}
              {hasMore && !loadingMessages && messages.length > 0 && (
                <button
                  className="button button-secondary button-compact"
                  type="button"
                  onClick={loadOlderMessages}
                  aria-label="Carregar mensagens mais antigas"
                >
                  Carregar mensagens mais antigas
                </button>
              )}
              <div ref={messagesEndRef} aria-hidden="true" />
            </div>

            <div className="inbox-composer">
              <div className="inbox-composer-wrap">
                {quotedReply && (
                  <div className="inbox-quoted-bar">
                    <strong>Respondendo a {quotedReply.senderName ?? 'contato'}</strong>
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }}>
                      {quotedReply.text ?? '(mídia)'}
                    </div>
                    <button className="button-quiet button-compact" type="button" onClick={clearQuotedReply} aria-label="Remover resposta">
                      <Icon name="close" size={12} />
                    </button>
                  </div>
                )}
                <div className="inbox-textarea-wrap">
                  {attachments.length > 0 && (
                    <div style={{ display: 'flex', gap: '6px', padding: '4px 8px', background: 'var(--bg-subtle)', borderRadius: '6px', fontSize: '10px', color: 'var(--ink-500)', marginBottom: '4px' }}>
                      {attachments.map((file, index) => (
                        <div key={`${file.name}-${index}`} style={{ display: 'flex', alignItems: 'center', gap: '5px', overflow: 'hidden' }}>
                          <Icon name="download" size={11} />
                          <span title={file.name} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '120px' }}>{file.name}</span>
                          <button type="button" onClick={() => removeAttachment(index)} aria-label="Remover anexo" style={{ padding: 0, background: 'none', border: 0, color: 'var(--ink-500)', cursor: 'pointer', fontSize: '11px', fontWeight: '700' }}>
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <textarea
                    className="inbox-textarea"
                    aria-label="Rascunho da mensagem"
                    placeholder="Escreva uma mensagem…"
                    value={draft}
                    onChange={handleTextChange}
                    onKeyDown={handleKeyDown}
                    maxLength={MAX_TEXT_LENGTH}
                  />
                  <input
                    type="file"
                    className="inbox-attach"
                    accept="image/*,video/*,audio/*,.pdf,.doc,.docx"
                    multiple
                    aria-label="Anexar arquivo"
                    onChange={handleFileChange}
                  />
                  <button
                    className="icon-button"
                    type="button"
                    aria-label="Anexar arquivo"
                    onClick={() => document.querySelector<HTMLInputElement>('.inbox-attach')?.click()}
                    disabled={sending}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                  <div className={`inbox-char-count${charCountWarn ? ' warn' : ''}`} role="status" aria-live="polite">
                    {charCount}/{MAX_TEXT_LENGTH}
                  </div>
                </div>
              </div>
              <div className="inbox-composer-actions">
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!canSend}
                  onClick={handleSend}
                  aria-label="Enviar mensagem"
                >
                  {sending ? (
                    <span className="button-spinner" aria-hidden="true" />
                  ) : (
                    <Icon name="arrow-right" size={14} />
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );

  function renderMessage(message: InboxMessageDto) {
    const idx = sortedMessages.indexOf(message);
    const previous = idx > 0 ? sortedMessages[idx - 1] : undefined;
    const showDivider =
      idx === 0 ||
      (previous !== undefined && dayLabel(message.timestamp) !== dayLabel(previous.timestamp));

    return (
      <div key={`msg-${message.id}`}>
        {showDivider && (
          <div className="inbox-day" aria-hidden="true">
            <span className="inbox-day-line" />
            <span className="inbox-day-label">{dayLabel(message.timestamp)}</span>
            <span className="inbox-day-line" />
          </div>
        )}
        <div className={`inbox-message${message.fromMe ? ' outgoing' : ' incoming'}`}>
          {!message.fromMe && (
            <div className="inbox-chat-avatar" style={{ marginTop: '2px' }}>
              <span
                className="avatar avatar-small"
                style={{ backgroundColor: `hsl(${avatarHue(message.sender.name ?? message.id)}, 65%, 60%)` }}
                aria-hidden="true"
              >
                {initials(message.sender.name ?? 'Contato')}
              </span>
            </div>
          )}
          <div style={{ flex: '0 0 auto', maxWidth: '72%', position: 'relative' }}>
            {message.replyTo && (
              <div className="inbox-quote">
                <strong>{message.replyTo.text ? 'Resposta a' : 'Resposta'}</strong>
                {message.replyTo.text}
              </div>
            )}
            <div className="inbox-bubble">
              {message.revoked ? (
                <p style={{ fontSize: '11px', color: 'var(--ink-500)', fontStyle: 'italic', margin: 0 }}>
                  Esta mensagem foi removida.
                </p>
              ) : message.type === 'media' && message.media ? (
                <div className="inbox-media">
                  {message.media.kind === 'image' && (
                    <img src={apiUrl(message.media.path ?? '')} alt={`Mensagem de ${mediaLabel(message.media.kind)}`} />
                  )}
                  {message.media.kind === 'video' && (
                    <video src={apiUrl(message.media.path ?? '')} controls />
                  )}
                  {message.media.kind === 'audio' && (
                    <audio src={apiUrl(message.media.path ?? '')} controls />
                  )}
                  {(message.media.kind === 'document' || message.media.kind === 'sticker') && (
                    <a
                      href={apiUrl(message.media.path ?? '')}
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
                </div>
              ) : (
                <p style={{ margin: 0 }}>{message.text}</p>
              )}
              <span className="inbox-message-time">{formatTime(message.timestamp)}</span>
            </div>
            {message.fromMe && (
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
  }
}
