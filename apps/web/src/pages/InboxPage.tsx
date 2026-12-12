import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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

const timeFormatter = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
function formatTime(timestamp: number): string {
  return timeFormatter.format(new Date(timestamp));
}

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
function formatDateTime(timestamp: number): string {
  return dateTimeFormatter.format(new Date(timestamp));
}

function mediaLabel(kind?: string): string {
  const labels: Record<string, string> = { image: 'Imagem', video: 'Vídeo', audio: 'Áudio', sticker: 'Sticker', document: 'Documento' };
  return labels[kind ?? 'document'] ?? 'Documento';
}

const kbFormatter = new Intl.NumberFormat('pt-BR', { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 1 });
const mbFormatter = new Intl.NumberFormat('pt-BR', { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 });
const intFormatter = new Intl.NumberFormat('pt-BR');

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return kbFormatter.format(bytes / 1024);
  return mbFormatter.format(bytes / (1024 * 1024));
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

interface MessageBubbleProps {
  message: InboxMessageDto;
  isOwn: boolean;
  bubbleColor: string;
  connectionId: string | undefined;
  showAvatar: boolean;
  isNew: boolean;
  onRetry: (id: string) => void;
  retryingId: string | null;
}

const MessageBubble = memo(
  function MessageBubble({ message, isOwn, bubbleColor, connectionId, showAvatar, isNew, onRetry, retryingId }: MessageBubbleProps) {
    return (
      <div className={`inbox-message${isOwn ? ' outgoing' : ' incoming'}${isNew ? ' new' : ''}`}>
        {showAvatar && (
          <div className="inbox-message-avatar">
            <span className="avatar" style={{ backgroundColor: `hsl(${avatarHue(message.sender?.name ?? 'Unknown')}, 65%, 60%)` }} aria-hidden="true">
              {initials(message.sender?.name ?? 'Unknown')}
            </span>
          </div>
        )}
        <div className="inbox-message-bubble-wrap">
          <div
            className={`inbox-bubble${isOwn ? ' outgoing' : ' incoming'}`}
            style={isOwn ? ({ '--bubble': bubbleColor } as CSSProperties) : {}}
            title={formatDateTime(message.timestamp)}
          >
            {message.revoked ? (
              <p style={{ margin: 0, fontStyle: 'italic', color: 'var(--ink-500)' }}>Mensagem removida</p>
            ) : message.type === 'media' && message.media ? (
              <div className="inbox-media">
                {message.media.kind === 'image' && (
                  <img
                    src={mediaUrl(connectionId, message.media.path)}
                    alt={message.text ?? (message.sender?.name ? `Imagem enviada por ${message.sender.name}` : 'Imagem')}
                    loading="lazy"
                    decoding="async"
                    width={640}
                    height={480}
                    style={{ aspectRatio: '4 / 3' }}
                  />
                )}
                {message.media.kind === 'video' && (
                  <video src={mediaUrl(connectionId, message.media.path)} controls preload="metadata" width={640} height={360} />
                )}
                {message.media.kind === 'audio' && (
                  <audio src={mediaUrl(connectionId, message.media.path)} controls preload="metadata" />
                )}
                {(message.media.kind === 'document' || message.media.kind === 'sticker') && (
                  <a
                    href={mediaUrl(connectionId, message.media.path)}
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
                <span className="status-pending" title="Enviando…" aria-label="Enviando">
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
                    onClick={() => onRetry(message.id)}
                    disabled={retryingId === message.id}
                    aria-label={`Tentar enviar novamente: ${message.text ?? mediaLabel(message.media?.kind)}`}
                  >
                    Tentar novamente
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.message.id === next.message.id &&
    prev.message.text === next.message.text &&
    prev.message.status === next.message.status &&
    prev.message.type === next.message.type &&
    prev.message.revoked === next.message.revoked &&
    prev.message.media?.path === next.message.media?.path &&
    prev.isOwn === next.isOwn &&
    prev.bubbleColor === next.bubbleColor &&
    prev.connectionId === next.connectionId &&
    prev.showAvatar === next.showAvatar &&
    prev.isNew === next.isNew &&
    prev.retryingId === next.retryingId,
);

export function InboxPage() {
  const { user } = useAuth();
  const canMessage = user?.role.permissions.includes('campaigns.view') ?? false;
  const [searchParams, setSearchParams] = useSearchParams();
  const urlChatId = searchParams.get('chat');
  const urlCanal = searchParams.get('canal');
  const urlBusca = searchParams.get('busca') ?? searchParams.get('q');

  const [connections, setConnections] = useState<ChannelConnectionDto[]>([]);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>(null);
  const [chats, setChats] = useState<UnifiedConversationDto[]>([]);
  const [chatsTotal, setChatsTotal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChat, setSelectedChat] = useState<UnifiedConversationDto | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [attachWarning, setAttachWarning] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [pollSummary, setPollSummary] = useState('');
  const [isNewIds, setIsNewIds] = useState<Set<string>>(new Set());
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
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
  const searchInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevChatsRef = useRef<Map<string, number>>(new Map());
  const prevMsgIdsRef = useRef<Set<string>>(new Set());
  const urlSyncRef = useRef(true);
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
    } else if (next.has('chat') && urlSyncRef.current) {
      // só limpa quando sincronização permitida (não durante popstate inicial)
      next.delete('chat');
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnectionId, searchQuery, selectedChat?.chatId, connectionsLoaded]);

  // Deep-link ?chat= : seleciona quando a conversa está na lista ou por fetch direto
  useEffect(() => {
    if (!urlChatId || selectedChat?.chatId === urlChatId) return;
    const found = chats.find((c) => c.chatId === urlChatId);
    if (found) {
      setSelectedChat(found);
      setMessages([]);
      setSendError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlChatId, chats]);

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
        instanceColor: activeConnection?.color ?? 'var(--conn-fallback)',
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
      const container = messagesContainerRef.current;
      const prevScrollHeight = container?.scrollHeight ?? 0;
      const prevScrollTop = container?.scrollTop ?? 0;
      const isFirstLoad = messages.length === 0 && !older;
      if (isFirstLoad) setLoadingMessages(true);
      if (older) setLoadingOlder(true);
      try {
        const qs = new URLSearchParams({ limit: String(MSG_LIMIT) });
        if (before !== undefined) qs.set('before', String(before));
        if (beforeId) qs.set('beforeId', beforeId);
        const url = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/messages?${qs}`;
        const data = await apiRequest<{ messages: InboxMessageDto[] }>(url);
        const next = data.messages;
        setHasOlder(next.length >= MSG_LIMIT);
        if (older) {
          setMessages((prev) => [...next, ...prev]);
          requestAnimationFrame(() => {
            const el = messagesContainerRef.current;
            if (el) el.scrollTop = prevScrollTop + (el.scrollHeight - prevScrollHeight);
          });
        } else {
          // INBOX-170/124: merge por id preservando otimistas; novas destacadas
          setMessages((prev) => {
            if (prev.length === 0) return next;
            const prevIds = new Set(prev.map((m) => m.id));
            const newIds = next.filter((m) => !prevIds.has(m.id)).map((m) => m.id);
            if (newIds.length > 0) {
              setIsNewIds((s) => {
                const merged = new Set(s);
                newIds.forEach((id) => merged.add(id));
                return merged;
              });
              setTimeout(() => setIsNewIds((s) => {
                const copy = new Set(s);
                newIds.forEach((id) => copy.delete(id));
                return copy;
              }), 650);
              setPollSummary(`${newIds.length} ${newIds.length === 1 ? 'nova mensagem' : 'novas mensagens'} em ${selectedChat?.displayName ?? 'conversa'}`);
            }
            const serverIds = new Set(next.map((m) => m.id));
            const optimistic = prev.filter((m) => !serverIds.has(m.id) && (m.status === 'pending' || m.status === 'failed'));
            const merged = new Map<string, InboxMessageDto>();
            for (const m of next) merged.set(m.id, m);
            for (const m of optimistic) merged.set(m.id, m);
            return [...merged.values()].sort((a, b) => a.timestamp - b.timestamp);
          });
          if (isFirstLoad) stickToBottomRef.current = true;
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
        if (isFirstLoad) setLoadingMessages(false);
        if (older) setLoadingOlder(false);
      }
    },
    [activeConnectionId, selectedChat, messages.length],
  );

  const handleLoadOlder = useCallback(() => {
    const oldest = [...messages].sort((a, b) => a.timestamp - b.timestamp)[0];
    if (!oldest) return;
    void fetchMessages(true, oldest.timestamp, oldest.id);
  }, [fetchMessages, messages]);

  const selectChat = useCallback((chat: UnifiedConversationDto) => {
    setSelectedChat(chat);
    setMessages([]);
    setSendError(null);
    readMarkedRef.current.clear();
    stickToBottomRef.current = true;
    prevMsgIdsRef.current = new Set();
    setIsNewIds(new Set());
    // INBOX-190: mobile push p/ Back voltar à lista; desktop replace via efeito URL
    if (window.innerWidth <= 900) {
      const next = new URLSearchParams(searchParams);
      next.set('chat', chat.chatId);
      next.set('canal', activeConnectionId === null ? 'all' : activeConnectionId);
      if (searchQuery) next.set('busca', searchQuery);
      setSearchParams(next, { replace: false });
    }
    setTimeout(() => textareaRef.current?.focus(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnectionId, searchQuery]);

  const handleBack = useCallback(() => {
    setSelectedChat(null);
    setMessages([]);
    searchInputRef.current?.focus();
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
    if (!item || retryingId === messageId) return;
    setRetryingId(messageId);
    setSendError(null);
    setMessages((prev) => prev.map((message) => message.id === messageId ? { ...message, status: 'pending' } : message));
    try {
      await deliverOutboxItem(item);
      setLiveAnnouncement('Mensagem enviada');
      textareaRef.current?.focus();
    } catch (error) {
      setMessages((prev) => prev.map((message) => message.id === messageId ? { ...message, status: 'failed' } : message));
      setSendError(errorMessage(error));
    } finally {
      setRetryingId(null);
    }
  }, [outbox, deliverOutboxItem, retryingId]);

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
    if (!allFailed) setLiveAnnouncement('Mensagem enviada');
    textareaRef.current?.focus();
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
    const all = Array.from(files);
    // INBOX-114/208: valida tipo/tamanho antes da bolha otimista
    const valid: File[] = [];
    let warning: string | null = null;
    const MAX_BYTES = 16 * 1024 * 1024;
    for (const f of all) {
      if (f.size > MAX_BYTES) {
        warning = `Arquivo maior que ${formatFileSize(MAX_BYTES)}: ${f.name}`;
        continue;
      }
      const okType = f.type.startsWith('image/') || f.type.startsWith('video/') || f.type.startsWith('audio/') || f.type === 'application/pdf';
      if (!okType) {
        warning = `Tipo não suportado: ${f.name}`;
        continue;
      }
      valid.push(f);
    }
    const room = Math.max(0, 5 - attachments.length);
    if (valid.length > room) {
      warning = 'Máximo de 5 anexos por mensagem';
      valid.length = room;
    }
    if (warning) setAttachWarning(warning);
    if (valid.length > 0) {
      setAttachments((prev) => [...prev, ...valid]);
      setLiveAnnouncement(valid.map((f) => `Anexo ${f.name} adicionado`).join('. '));
    }
    event.target.value = '';
  };

  const removeAttachment = (index: number) => {
    const removed = attachments[index];
    setAttachments((prev) => prev.filter((_, i) => i !== index));
    if (removed) setLiveAnnouncement(`Anexo removido: ${removed.name}`);
  };

  const clearQuotedReply = () => {
    setQuotedReply(null);
    setLiveAnnouncement('Citação removida');
  };

  const handleMessagesScroll = () => {
    const container = messagesContainerRef.current;
    if (!container) return;
    stickToBottomRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < SCROLL_NEAR_BOTTOM_PX;
  };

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

  // Scroll stick-to-bottom após render (INBOX-125)
  useEffect(() => {
    if (stickToBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [sortedMessages.length]);

  const charCount = draft.length;
  const MAX_TEXT_LENGTH = 4096;
  const charCountWarn = charCount > MAX_TEXT_LENGTH * 0.9;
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

  if (!canMessage) {
    return (
      <section className="inbox-page" aria-label="Caixa de entrada">
        <h2 className="sr-only">Caixa de entrada</h2>
        <div className="state-panel empty-state" role="alert">
          <Icon name="warning" size={22} />
          <h2>Sem acesso ao WhatsApp</h2>
          <p>Seu perfil não tem permissão para ler ou enviar mensagens.</p>
        </div>
      </section>
    );
  }

  return (
    <section className={`inbox-page${isMobile && selectedChat ? ' sidebar-hidden' : ''}`} aria-label="Caixa de entrada">
      <h1 className="sr-only">Caixa de entrada</h1>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="false">
        {pollSummary}
      </div>
      {pageError && (
        <div className="inbox-error-banner" role="alert">
          <Icon name="warning" size={14} />
          <strong>Não foi possível carregar os dados</strong>
          <span>{pageError}</span>
          <button className="button-quiet" type="button" onClick={() => void fetchConnections()}>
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
          <Link to="/conexoes" className="button button-secondary button-compact">
            Ir para Conexões
          </Link>
        </div>
      )}

      {!loadingConnections && connections.length > 0 && (
        <>
          <div className="inbox-topbar">
            <div className="inbox-search search-field">
              <Icon name="search" size={14} />
              <label htmlFor="inbox-search" className="sr-only">Buscar conversas</label>
              <input
                id="inbox-search"
                ref={searchInputRef}
                type="search"
                inputMode="search"
                autoComplete="off"
                className="text-input"
                aria-label="Buscar conversas"
                placeholder="Buscar conversas"
                value={searchQuery}
                onChange={handleSearchChange}
              />
              {searchQuery && (
                <button type="button" className="button-quiet" onClick={handleClearSearch} aria-label="Limpar busca">
                  <Icon name="close" size={14} />
                </button>
              )}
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
            <h2 className="sr-only">Conversas</h2>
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
                      onClick={handleBack}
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
                    <h2 className="inbox-thread-name">{selectedChat.displayName}</h2>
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

                <div
                  className="inbox-messages"
                  ref={messagesContainerRef}
                  role="log"
                  aria-label="Mensagens da conversa"
                  aria-live="polite"
                  aria-atomic="false"
                  tabIndex={0}
                  onScroll={handleMessagesScroll}
                >
                  {hasOlder && messages.length > 0 && (
                    <button type="button" className="button button-secondary button-compact" onClick={handleLoadOlder} disabled={loadingOlder}>
                      {loadingOlder ? 'Carregando…' : 'Carregar mensagens mais antigas'}
                    </button>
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
                  {sortedMessages.map((message) => {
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
                          onRetry={handleRetry}
                          retryingId={retryingId}
                        />
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                <div className="inbox-composer">
                  {attachWarning && (
                    <p className="inbox-attach-warning" role="alert">
                      {attachWarning}
                      <button type="button" className="button-quiet" onClick={() => setAttachWarning(null)} aria-label="Dispensar aviso de anexo">
                        Dispensar
                      </button>
                    </p>
                  )}
                  {quotedReply && (
                    <div className="inbox-quoted-bar">
                      <strong>{quotedReply.senderName ?? 'Mensagem'}</strong>
                      <span>{quotedReply.text ?? mediaLabel(quotedReply.mediaKind)}</span>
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
                        ref={textareaRef}
                        name="message"
                        lang="pt-BR"
                        spellCheck={true}
                        autoComplete="off"
                        className="inbox-textarea"
                        placeholder="Digite uma mensagem…"
                        value={draft}
                        onChange={handleTextChange}
                        onKeyDown={handleKeyDown}
                        rows={1}
                        aria-describedby={sendDisabledReason ? 'inbox-send-reason' : undefined}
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
                          <button type="button" className="button-quiet" onClick={() => removeAttachment(idx)} disabled={sending} aria-label={`Remover anexo ${file.name}`}>
                            <Icon name="close" size={14} />
                          </button>
                        </div>
                      ))}
                      <div
                        className={`inbox-char-count${charCountWarn ? ' warn' : ''}`}
                        aria-live="polite"
                        aria-label={
                          exceedsMax
                            ? `Mensagem excede ${intFormatter.format(MAX_TEXT_LENGTH)} caracteres — apague ${intFormatter.format(charCount - MAX_TEXT_LENGTH)}`
                            : `${intFormatter.format(charCount)} de ${intFormatter.format(MAX_TEXT_LENGTH)} caracteres`
                        }
                      >
                        {charCountWarn || exceedsMax ? (
                          <>
                            {intFormatter.format(charCount)} de {intFormatter.format(MAX_TEXT_LENGTH)} caracteres
                            {exceedsMax ? ` — apague ${intFormatter.format(charCount - MAX_TEXT_LENGTH)}` : ''}
                          </>
                        ) : (
                          <>
                            {intFormatter.format(charCount)} de {intFormatter.format(MAX_TEXT_LENGTH)} caracteres
                          </>
                        )}
                      </div>
                      <button
                        className="button button-primary inbox-send"
                        type="button"
                        onClick={() => void handleSend()}
                        disabled={!canSend}
                        aria-label="Enviar mensagem"
                        aria-describedby={sendDisabledReason ? 'inbox-send-reason' : undefined}
                      >
                        <Icon name="arrow-right" size={16} aria-hidden="true" />
                        <span className="inbox-send-text">Enviar</span>
                      </button>
                      {sendDisabledReason && (
                        <span id="inbox-send-reason" className="sr-only">{sendDisabledReason}</span>
                      )}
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