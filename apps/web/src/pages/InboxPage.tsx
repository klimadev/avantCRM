import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChannelSwitcher } from '../components/ChannelSwitcher';
import { UnifiedConversationList } from '../components/UnifiedConversationList';
import { Icon } from '../components/Icon';
import { InboxAvatar } from '../components/InboxAvatar';
import { InboxSyncBanner } from '../components/InboxSyncBanner';
import { InboxContactPanel } from '../components/InboxContactPanel';
import { apiRequest, errorMessage, apiUrl } from '../lib/api';
import { fetchMediaCached, getCachedMessages, putCachedMessages } from '../lib/inbox-cache';
import { InboxComposer, type ComposerQuotedReply } from '../components/InboxComposer';
import { Sheet } from '../components/Sheet';
import { formatDateTime, formatFileSize, formatPhone, formatTime } from '../lib/format';
import { useAuth } from '../auth/auth-context';
import '../styles/inbox.css';
import type { ChannelConnectionDto, InboxChatSummaryDto, InboxMessageDto, InboxSyncStateDto, UnifiedConversationDto, UnifiedConversationsPageDto } from '@avantcrm/contracts';

const CHAT_LIMIT = 25;
const MSG_LIMIT = 50;
const THREAD_RENDER_CAP = 300;
const SCROLL_TOP_LOAD_PX = 120;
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

function mediaLabel(kind?: string): string {
  const labels: Record<string, string> = { image: 'Imagem', video: 'Vídeo', audio: 'Áudio', sticker: 'Figurinha', document: 'Documento' };
  return labels[kind ?? 'document'] ?? 'Documento';
}

/** Mídia local (cache do dispositivo): baixa uma vez, guarda no IndexedDB e
 *  troca a URL da rede por blob: — recarregar a conversa não rebaixa do servidor. */
function useCachedMediaUrl(src: string): string {
  const [url, setUrl] = useState(src);
  useEffect(() => {
    if (!src || src.startsWith('blob:') || src.startsWith('data:')) {
      setUrl(src);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void fetchMediaCached(src)
      .then((local) => {
        if (cancelled) {
          URL.revokeObjectURL(local);
          return;
        }
        objectUrl = local;
        setUrl(local);
      })
      .catch(() => {
        if (!cancelled) setUrl(src);
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);
  return url;
}

// INBOX-066/182: estilos de avatar/bubble hoisted em cache por nome+anel —
// objeto estável por cor, sem boxShadow inline novo por render.
const avatarStyleCache = new Map<string, CSSProperties>();
function avatarStyleFor(name: string, ringColor?: string): CSSProperties {
  const key = `${name}|${ringColor ?? ''}`;
  const cached = avatarStyleCache.get(key);
  if (cached) return cached;
  const style: CSSProperties = {
    backgroundColor: `hsl(${avatarHue(name)}, 65%, 60%)`,
    ...(ringColor ? ({ '--avatar-ring': ringColor } as CSSProperties) : {}),
  };
  avatarStyleCache.set(key, style);
  return style;
}

// INBOX-187: rascunho por conversa em sessionStorage (texto + citação).
// Arquivos não persistem (File não é serializável): anexos ficam em memória por conversa.
const DRAFT_PREFIX = 'avantcrm.inbox.draft.';
const OUTBOX_PREFIX = 'avantcrm.inbox.outbox.';
const POLL_MAX_MS = 30000;

interface StoredDraft {
  text: string;
  quoted: ComposerQuotedReply | null;
  attachmentNames?: string[];
}

function readStoredDraft(cacheKey: string): StoredDraft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_PREFIX + cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDraft;
    return typeof parsed?.text === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredDraft(cacheKey: string, value: StoredDraft): void {
  try {
    if (!value.text && !value.quoted && !(value.attachmentNames && value.attachmentNames.length > 0)) {
      sessionStorage.removeItem(DRAFT_PREFIX + cacheKey);
      return;
    }
    sessionStorage.setItem(DRAFT_PREFIX + cacheKey, JSON.stringify(value));
  } catch {
    // sessionStorage indisponível (modo privado): rascunho fica só em memória
  }
}

// INBOX-207: metadados do outbox por conversa (sem bytes do arquivo).
interface StoredOutboxItem {
  tempId: string;
  text: string;
  kind: 'text' | 'media';
  fileName?: string;
  quotedReply: ComposerQuotedReply | null;
  timestamp: number;
  chatId: string;
  connectionId: string;
  chatName: string;
}

function readStoredOutbox(chatId: string): StoredOutboxItem[] {
  try {
    const raw = sessionStorage.getItem(OUTBOX_PREFIX + chatId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredOutboxItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface OutboxItem {
  tempId: string;
  text: string;
  attachments: File[];
  quotedReply: ComposerQuotedReply | null;
  chatId?: string;
  connectionId?: string;
  chatName?: string;
}

interface LightboxMedia {
  src: string;
  kind: 'image' | 'video';
  caption: string;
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
  onZoom: (media: LightboxMedia, trigger: HTMLElement) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onReply: (message: InboxMessageDto) => void;
  editingId: string | null;
  editText: string;
  onEditTextChange: (value: string) => void;
  onEditSave: (id: string) => void;
  onEditCancel: () => void;
  deleting: boolean;
  eager: boolean;
}

function BubbleMedia({ message, connectionId, senderName, when, onZoom, eager }: { message: InboxMessageDto; connectionId: string | undefined; senderName: string; when: string; onZoom: MessageBubbleProps['onZoom']; eager: boolean }) {
  const remoteSrc = mediaUrl(connectionId, message.media!.path);
  const src = useCachedMediaUrl(remoteSrc);
  const kind = message.media!.kind;
  if (kind === 'image') {
    return (
      <button type="button" className="inbox-media-zoom" aria-label={`Ampliar imagem de ${senderName}, ${when}`} onClick={(event) => onZoom({ src, kind: 'image', caption: `${senderName}, ${when}` }, event.currentTarget)}>
        <img src={src} alt={message.text ?? `Imagem enviada por ${senderName}`} loading={eager ? 'eager' : 'lazy'} decoding="async" width={640} height={480} />
      </button>
    );
  }
  if (kind === 'sticker') {
    return <img className="inbox-sticker" src={src} alt={message.text ?? 'Figurinha'} loading={eager ? 'eager' : 'lazy'} decoding="async" width={180} height={180} />;
  }
  if (kind === 'video') {
    return (
      <div className="inbox-video">
        <video src={src} controls preload="metadata" width={640} height={360} aria-label={`Vídeo de ${senderName}, ${when}`} />
        <button type="button" className="inbox-media-zoom" aria-label={`Ampliar vídeo de ${senderName}, ${when}`} onClick={(event) => onZoom({ src, kind: 'video', caption: `${senderName}, ${when}` }, event.currentTarget)}>
          <Icon name="external" size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }
  if (kind === 'audio') {
    return (
      <span className="inbox-audio">
        <span className="inbox-audio-label"><Icon name="play" size={14} /> Áudio{message.text ? ` · ${message.text}` : ''}</span>
        <audio src={src} controls preload="metadata" />
      </span>
    );
  }
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="inbox-document" aria-label={`Abrir ${mediaLabel(kind)}${message.media!.size ? ` (${formatFileSize(message.media!.size)})` : ''}`}>
      <Icon name="download" size={14} />
      <div><strong>{message.text ?? mediaLabel(kind)}</strong>{message.media!.size ? <span>{formatFileSize(message.media!.size)}</span> : null}</div>
    </a>
  );
}

const MessageBubble = memo(
  function MessageBubble({ message, isOwn, bubbleColor, connectionId, showAvatar, isNew, onRetry, retryingId, onZoom, onEdit, onDelete, onReply, editingId, editText, onEditTextChange, onEditSave, onEditCancel, deleting, eager }: MessageBubbleProps) {
    const senderName = message.fromMe ? 'Você' : message.sender?.name ?? 'Contato';
    const when = formatDateTime(message.timestamp);
    const statusLabel =
      message.status === 'pending'
        ? 'Enviando…'
        : message.status === 'sent'
          ? 'Enviado'
          : message.status === 'delivered'
            ? 'Entregue'
            : message.status === 'read'
              ? 'Lido'
              : message.status === 'failed'
                ? 'Falha ao enviar'
                : message.status;
    const accessibleName = `${senderName}, ${when}, ${statusLabel}: ${message.revoked ? 'Mensagem removida' : message.text ?? mediaLabel(message.media?.kind)}`;
    const isEditing = editingId === message.id;
    const isTemp = message.id.startsWith('temp-');
    const showActions = !message.revoked && !isTemp && !isEditing;
    return (
      <div className={`inbox-message${isOwn ? ' outgoing' : ' incoming'}${isNew ? ' new' : ''}`} aria-label={accessibleName}>
        {showAvatar && (
          <div className="inbox-message-avatar">
            <span className="avatar" style={avatarStyleFor(message.sender?.name ?? 'Unknown')} aria-hidden="true">
              {initials(message.sender?.name ?? 'Unknown')}
            </span>
          </div>
        )}
        {showActions && (
          <div className="inbox-bubble-actions" role="group" aria-label="Ações da mensagem">
            <button type="button" className="inbox-bubble-action" aria-label="Responder" title="Responder" onClick={() => onReply(message)}>
              <Icon name="reply" size={14} aria-hidden="true" />
            </button>
            {isOwn && message.type === 'text' && (
              <button type="button" className="inbox-bubble-action" aria-label="Editar mensagem" title="Editar" onClick={() => onEdit(message.id)}>
                <Icon name="edit" size={14} aria-hidden="true" />
              </button>
            )}
            {isOwn && (
              <button type="button" className="inbox-bubble-action" aria-label="Apagar mensagem" title="Apagar para todos" disabled={deleting} onClick={() => onDelete(message.id)}>
                <Icon name="trash" size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className="inbox-message-bubble-wrap">
          <div
            className={`inbox-bubble${isOwn ? ' outgoing' : ' incoming'}`}
            style={isOwn ? ({ '--bubble': bubbleColor } as CSSProperties) : {}}
            title={when}
          >
            {message.revoked ? (
              <p style={{ margin: 0, fontStyle: 'italic', color: 'var(--bubble-meta)' }}>Mensagem apagada</p>
            ) : isEditing ? (
              <div className="inbox-edit-box">
                <label className="sr-only" htmlFor={`inbox-edit-${message.id}`}>Editar mensagem</label>
                <textarea
                  id={`inbox-edit-${message.id}`}
                  className="inbox-edit-input"
                  value={editText}
                  rows={2}
                  autoFocus
                  onChange={(event) => onEditTextChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      onEditSave(message.id);
                    }
                    if (event.key === 'Escape') onEditCancel();
                  }}
                />
                <div className="inbox-edit-buttons">
                  <button type="button" className="button button-secondary button-compact" onClick={onEditCancel}>Cancelar</button>
                  <button type="button" className="button button-primary button-compact" disabled={!editText.trim()} onClick={() => onEditSave(message.id)}>Salvar</button>
                </div>
              </div>
            ) : message.type === 'media' && message.media ? (
              <div className="inbox-media">
                {!message.media.path && (
                  <span className="inbox-media-missing">
                    <Icon name={message.media.kind === 'video' ? 'play' : message.media.kind === 'audio' ? 'play' : 'download'} size={14} />
                    <span>{message.text ?? mediaLabel(message.media.kind)}</span>
                    <span className="inbox-media-missing-hint">Mídia ainda não baixada no servidor</span>
                  </span>
                )}
                {message.media.path && <BubbleMedia message={message} connectionId={connectionId} senderName={senderName} when={when} onZoom={onZoom} eager={eager} />}
                {message.text && message.media.kind !== 'audio' && <p style={{ margin: '8px 0 0' }}>{message.text}</p>}
              </div>
            ) : message.text ? (
              <p className="inbox-message-text">{message.text}{message.editedAt ? <span className="inbox-edited-mark"> (editada)</span> : null}</p>
            ) : (
              <span className="inbox-media-missing">
                <Icon name="chat" size={14} />
                <span>
                  {message.type === 'reaction'
                    ? 'Reação'
                    : message.type === 'poll'
                      ? 'Enquete'
                      : message.type === 'contact'
                        ? 'Contato'
                        : message.type === 'system'
                          ? 'Atualização da conversa'
                          : 'Mensagem'}
                </span>
              </span>
            )}
            <span className="inbox-message-meta">
              <span className="inbox-message-time">{formatTime(message.timestamp)}{isOwn && message.status === 'pending' ? ' · Enviando' : isOwn && message.status === 'sent' ? ' · Enviado' : isOwn && message.status === 'delivered' ? ' · Entregue' : isOwn && message.status === 'read' ? ' · Lido' : ''}</span>
              {isOwn && (
                <span className="inbox-message-status" aria-hidden="true">
                  {message.status !== 'failed' && (
                    message.status === 'pending' ? (
                      <span className="status-pending" title="Enviando…" aria-label="Enviando"><Icon name="clock" size={12} /></span>
                    ) : message.status === 'sent' ? (
                      <span className="status-sent" title="Enviado" aria-label="Enviado"><Icon name="check" size={12} /></span>
                    ) : message.status === 'delivered' ? (
                      <span className="status-delivered" title="Entregue" aria-label="Entregue"><Icon name="check-check" size={12} /></span>
                    ) : (
                      <span className="status-read" title="Lido" aria-label="Lido"><Icon name="check-check" size={12} /></span>
                    )
                  )}
                </span>
              )}
            </span>
          </div>
          {isOwn && message.status === 'failed' && (
            <div className="inbox-message-status-failed">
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
            </div>
          )}
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.message.id === next.message.id &&
    prev.message.text === next.message.text &&
    prev.message.editedAt === next.message.editedAt &&
    prev.message.status === next.message.status &&
    prev.message.type === next.message.type &&
    prev.message.revoked === next.message.revoked &&
    prev.message.media?.path === next.message.media?.path &&
    prev.isOwn === next.isOwn &&
    prev.bubbleColor === next.bubbleColor &&
    prev.connectionId === next.connectionId &&
    prev.showAvatar === next.showAvatar &&
    prev.isNew === next.isNew &&
    prev.retryingId === next.retryingId &&
    prev.onZoom === next.onZoom &&
    prev.onEdit === next.onEdit &&
    prev.onDelete === next.onDelete &&
    prev.onReply === next.onReply &&
    prev.editingId === next.editingId &&
    (!prev.editingId || prev.editText === next.editText) &&
    prev.onEditTextChange === next.onEditTextChange &&
    prev.onEditSave === next.onEditSave &&
    prev.onEditCancel === next.onEditCancel &&
    prev.deleting === next.deleting &&
    prev.eager === next.eager,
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
  // Harden (rodada 2): deep-link ?chat= que não resolve — chave do alvo falho,
  // pra mostrar aviso visível em vez de silêncio.
  const [deepLinkErrorKey, setDeepLinkErrorKey] = useState<string | null>(null);
  const [outbox, setOutbox] = useState<Map<string, OutboxItem>>(new Map());
  const [quotedReply, setQuotedReply] = useState<ComposerQuotedReply | null>(null);
  const [lightbox, setLightbox] = useState<LightboxMedia | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [visibleFrom, setVisibleFrom] = useState(0);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const lightboxTriggerRef = useRef<HTMLElement | null>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);
  // INBOX-174/187: arquivos não vivem no estado da página quando a conversa não
  // é a aberta — composer-ready deriva a lista visível da conversa atual.
  const filesByChatRef = useRef<Map<string, File[]>>(new Map());
  // INBOX-197: cache de mensagens por conversa na sessão (sem refazer skeleton ao voltar)
  const msgCacheRef = useRef<Map<string, InboxMessageDto[]>>(new Map());
  const [pageError, setPageError] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [connectionsLoaded, setConnectionsLoaded] = useState(false);
  const [syncByConnection, setSyncByConnection] = useState<Record<string, InboxSyncStateDto>>({});
  const [contactPanelOpen, setContactPanelOpen] = useState(false);

  const activeConnection = useMemo(() => connections.find((c) => c.id === activeConnectionId) ?? null, [connections, activeConnectionId]);

  const selectedChatConnection = useMemo(
    () => (selectedChat ? connections.find((c) => c.id === selectedChat.connectionId) ?? null : null),
    [connections, selectedChat]
  );

  const threadRingColor = selectedChatConnection?.color ?? selectedChat?.instanceColor ?? null;

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const prevChatsRef = useRef<Map<string, number>>(new Map());
  const prevMsgIdsRef = useRef<Set<string>>(new Set());
  const urlSyncRef = useRef(true);
  const stickToBottomRef = useRef(true);
  const olderInFlightRef = useRef(false);
  const chatsInFlightRef = useRef(false);
  const topSentinelRef = useRef<HTMLDivElement>(null);
  const bottomSentinelRef = useRef<HTMLDivElement>(null);
  const readMarkedRef = useRef<Set<string>>(new Set());
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const composerEmptyRef = useRef(false);
  // INBOX-184: sem paramsRef espelhado — handlers leem o estado atual via refs de valor,
  // sincronizados em efeito apenas quando o valor muda (nunca leitura em render).
  const chatIdRef = useRef<string | null>(null);
  const activeConnRef = useRef<string | null>(null);
  const chatKeyRef = useRef<string | null>(null);
  const searchQueryRef = useRef('');
  const sendingRef = useRef<boolean>(false);
  const pollBackoffRef = useRef<{ chats: number; messages: number }>({ chats: CHATS_POLL_MS, messages: MESSAGES_POLL_MS });
  const chatsLenRef = useRef(0);
  const selectedChatRef = useRef<UnifiedConversationDto | null>(null);
  const outboxRef = useRef<Map<string, OutboxItem>>(new Map());
  const selectedChatIdValue = selectedChat?.chatId ?? null;
  useEffect(() => {
    composerEmptyRef.current = draft === '' && attachments.length === 0 && quotedReply === null;
    chatIdRef.current = selectedChatIdValue;
    activeConnRef.current = activeConnectionId;
    chatKeyRef.current = selectedChat ? `${selectedChat.connectionId ?? ''}|${selectedChat.chatId}` : null;
    searchQueryRef.current = searchQuery;
    sendingRef.current = sending;
    chatsLenRef.current = chats.length;
    selectedChatRef.current = selectedChat;
    outboxRef.current = outbox;
  }, [draft, attachments, quotedReply, selectedChatIdValue, activeConnectionId, searchQuery, sending, chats.length, selectedChat, outbox]);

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
    } else if (next.has('chat') && urlSyncRef.current && deepLinkFetchedRef.current && !processingDeepLinkRef.current && !deepLinkErrorRef.current) {
      // só limpa quando sincronização permitida (não durante popstate inicial)
      // Harden (rodada 2): o chat= só sai da URL depois que o deep-link já foi
      // tentado e encerrado sem erro. Antes disso (corrida no flip de
      // connectionsLoaded) apagar aqui cancelaria o fetch e sumiria o erro.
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
      const cached = msgCacheRef.current.get(`${found.connectionId ?? ''}|${found.chatId}`);
      setMessages(cached ?? []);
      stickToBottomRef.current = true;
      deepLinkFetchedRef.current = deepLinkKey;
      processingDeepLinkRef.current = false;
      return;
    }
    if (deepLinkFetchedRef.current === deepLinkKey) { if (deepLinkErrorRef.current === deepLinkKey) setDeepLinkErrorKey(deepLinkKey); return; }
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
          const cached = msgCacheRef.current.get(`${conversation.connectionId ?? ''}|${conversation.chatId}`);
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
  }, [urlChatId, urlCanal, chats, selectedChat?.chatId, selectedChat?.connectionId, connectionsLoaded]);

  // Deep-link sai da URL (popstate limpa chat=) ou resolve: libera a trava.
  useEffect(() => {
    if (!urlChatId) processingDeepLinkRef.current = false;
  }, [urlChatId]);

  // INBOX-195: mudanças de canal na URL (sem mudar conversa) sincronizam a conexão ativa,
  // incluindo popstate entre ?chat=X&canal=conn-1/conn-2 com mesmo chatId.
  // Não escreve de volta para a URL (evita loop com o efeito state→URL).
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

  // INBOX-207: persiste metadados do outbox por conversa (sem bytes do File).
  const persistOutbox = useCallback((cacheKey: string, items: OutboxItem[]) => {
  try {
    const stored: StoredOutboxItem[] = items.map((item) => ({
      tempId: item.tempId,
      text: item.text,
      kind: item.attachments.length > 0 ? 'media' : 'text',
      ...(item.attachments[0] ? { fileName: item.attachments[0].name } : {}),
      quotedReply: item.quotedReply,
      timestamp: Date.now(),
      chatId: cacheKey,
      connectionId: item.connectionId ?? '',
      chatName: item.chatName ?? '',
    }));
    if (stored.length === 0) sessionStorage.removeItem(OUTBOX_PREFIX + cacheKey);
    else sessionStorage.setItem(OUTBOX_PREFIX + cacheKey, JSON.stringify(stored));
    } catch {
      // sessionStorage indisponível: outbox fica em memória
    }
  }, []);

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

  const fetchMessages = useCallback(
    async (older = false, before?: number, beforeId?: string) => {
      const selectedChatId = chatIdRef.current;
      if (!selectedChatId) return;
      const chat = selectedChatRef.current;
      const connectionId = chat?.connectionId ?? activeConnRef.current;
      if (!connectionId) return;
      // Chave composta: mesmo chatId em conexões diferentes não cruza cache.
      const cacheKey = `${connectionId}|${selectedChatId}`;
      if (chatKeyRef.current !== cacheKey) return;
      const container = messagesContainerRef.current;
      const prevScrollHeight = container?.scrollHeight ?? 0;
      const prevScrollTop = container?.scrollTop ?? 0;
      const isFirstLoad = !older && !msgCacheRef.current.has(cacheKey);
      if (older && olderInFlightRef.current) return;
      if (older) olderInFlightRef.current = true;
      if (isFirstLoad) setLoadingMessages(true);
      if (older) setLoadingOlder(true);
      try {
        const qs = new URLSearchParams({ limit: String(MSG_LIMIT) });
        if (before !== undefined) qs.set('before', String(before));
        if (beforeId) qs.set('beforeId', beforeId);
        const url = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/messages?${qs}`;
        const data = await apiRequest<{ messages: InboxMessageDto[] }>(url);
        // Descarte resposta que não corresponde mais à conversa ativa após o await.
        if (chatKeyRef.current !== cacheKey || chatIdRef.current !== selectedChatId) return;
        const next = data.messages;
        setHasOlder(next.length >= MSG_LIMIT);
        if (older) {
          setMessages((prev) => {
            const merged = [...next, ...prev.filter((m) => !next.some((n) => n.id === m.id))];
            msgCacheRef.current.set(cacheKey, merged);
            putCachedMessages(cacheKey, merged);
            return merged;
          });
          requestAnimationFrame(() => {
            const el = messagesContainerRef.current;
            if (el) el.scrollTop = prevScrollTop + (el.scrollHeight - prevScrollHeight);
          });
        } else {
          // INBOX-170/124: merge por id preservando otimistas; novas destacadas
          setMessages((prev) => {
            if (prev.length === 0) {
              msgCacheRef.current.set(cacheKey, next);
              return next;
            }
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
              setPollSummary(`${newIds.length} ${newIds.length === 1 ? 'nova mensagem' : 'novas mensagens'} em ${chat?.displayName ?? 'conversa'}`);
            }
            const serverIds = new Set(next.map((m) => m.id));
            const optimistic = prev.filter((m) => !serverIds.has(m.id) && (m.status === 'pending' || m.status === 'failed'));
            const merged = new Map<string, InboxMessageDto>();
            for (const m of next) merged.set(m.id, m);
            for (const m of optimistic) merged.set(m.id, m);
            const sorted = [...merged.values()].sort((a, b) => a.timestamp - b.timestamp);
            msgCacheRef.current.set(cacheKey, sorted);
            putCachedMessages(cacheKey, sorted);
            return sorted;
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
        if (older) {
          setLoadingOlder(false);
          olderInFlightRef.current = false;
        }
      }
    },
    [],
  );

  const handleLoadOlder = useCallback(() => {
    const current = msgCacheRef.current.get(chatKeyRef.current ?? '') ?? [];
    const oldest = [...current].sort((a, b) => a.timestamp - b.timestamp)[0];
    if (!oldest) return;
    void fetchMessages(true, oldest.timestamp, oldest.id);
  }, [fetchMessages]);

  const selectChat = useCallback((chat: UnifiedConversationDto) => {
    setSelectedChat(chat);
    setContactPanelOpen(false);
    // Foto preguiçosa: se o gate ainda não tem portrait, busca uma vez e
    // atualiza a conversa selecionada (a lista pega na próxima sincronização).
    if (!chat.avatarUrl && !chat.isGroup) {
      void apiRequest<{ avatarUrl: string | null }>(
        `/api/inbox/connections/${encodeURIComponent(chat.connectionId)}/chats/${encodeURIComponent(chat.chatId)}/picture`,
      )
        .then((data) => {
          if (data.avatarUrl) {
            setSelectedChat((prev) => (prev && prev.chatId === chat.chatId ? { ...prev, avatarUrl: data.avatarUrl! } : prev));
            setChats((prev) => prev.map((c) => (c.chatId === chat.chatId ? { ...c, avatarUrl: data.avatarUrl! } : c)));
          }
        })
        .catch(() => undefined);
    }
    // INBOX-197: volta à conversa cacheada sem skeleton; o fetch reconcilia em segundo plano
    const chatCacheKey = `${chat.connectionId ?? ''}|${chat.chatId}`;
    chatKeyRef.current = chatCacheKey;
    const cached = msgCacheRef.current.get(chatCacheKey);
    setVisibleFrom(0);
    setEditingId(null);
    setEditText('');
    setConfirmDeleteId(null);
    if (cached && cached.length > 0) {
      setMessages(cached);
      setLoadingMessages(false);
    } else {
      setMessages([]);
      setLoadingMessages(true);
      void getCachedMessages(chatCacheKey)
        .then((local) => {
          if (!local || chatKeyRef.current !== chatCacheKey) return;
          msgCacheRef.current.set(chatCacheKey, local);
          setMessages((prev) => (prev.length > 0 ? prev : local));
          setLoadingMessages(false);
          stickToBottomRef.current = true;
        })
        .catch(() => undefined);
    }
    setSendError(null);
    readMarkedRef.current.clear();
    stickToBottomRef.current = true;
    prevMsgIdsRef.current = new Set();
    setIsNewIds(new Set());
    // INBOX-187: restaura rascunho (texto+citação) e anexos em memória da conversa
    const stored = readStoredDraft(chatCacheKey);
    setDraft(stored?.text ?? '');
    setQuotedReply(stored?.quoted ?? null);
    setAttachments(filesByChatRef.current.get(chatCacheKey) ?? []);
    // INBOX-207: reabre outbox persistido como bolhas failed com retry
    const storedOutbox = readStoredOutbox(chatCacheKey);
    if (storedOutbox.length > 0) {
      // Itens de texto restaurados voltam ao Map em memória (retry real);
      // mídia restaurada não tem bytes (File não persiste) — fica failed (limite).
      setOutbox((prev) => {
        const next = new Map(prev);
        for (const s of storedOutbox) {
          if (s.kind === 'text' && !next.has(s.tempId)) {
            next.set(s.tempId, {
              tempId: s.tempId,
              text: s.text,
              attachments: [],
              quotedReply: s.quotedReply,
              chatId: chat.chatId,
              connectionId: chat.connectionId,
              chatName: chat.displayName,
            });
          }
        }
        return next;
      });
      const restored: InboxMessageDto[] = storedOutbox.map((s) => ({
        id: s.tempId,
        instance: chat.instanceName,
        chatId: chat.chatId,
        sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
        fromMe: true,
        type: s.kind === 'media' ? 'media' : 'text',
        text: s.text || s.fileName || '',
        timestamp: s.timestamp,
        status: 'failed',
        ...(s.quotedReply
          ? { replyTo: { id: s.quotedReply.messageId, ...(s.quotedReply.text ? { text: s.quotedReply.text } : {}) } }
          : {}),
      }));
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        const merged = [...prev, ...restored.filter((m) => !ids.has(m.id))];
        return [...merged].sort((a, b) => a.timestamp - b.timestamp);
      });
    }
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
  }, [activeConnectionId, searchQuery, user]);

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

  // INBOX-173: backoff exponencial (5s/4s → teto 30s) + pausa offline/oculta.
  useEffect(() => {
    let chatsTimer: number | undefined;
    let messagesTimer: number | undefined;
    let cancelled = false;
    const scheduleChats = () => {
      if (cancelled) return;
      chatsTimer = window.setTimeout(() => {
        void (async () => {
          if (document.visibilityState === 'visible' && navigator.onLine) {
            try {
              await fetchChatsPage();
              pollBackoffRef.current.chats = CHATS_POLL_MS;
            } catch {
              pollBackoffRef.current.chats = Math.min(POLL_MAX_MS, pollBackoffRef.current.chats * 2);
            }
          }
          scheduleChats();
        })();
      }, pollBackoffRef.current.chats);
    };
    const scheduleMessages = () => {
      if (cancelled) return;
      messagesTimer = window.setTimeout(() => {
        void (async () => {
          if (chatIdRef.current && document.visibilityState === 'visible' && navigator.onLine) {
            try {
              await fetchMessages();
              pollBackoffRef.current.messages = MESSAGES_POLL_MS;
            } catch {
              pollBackoffRef.current.messages = Math.min(POLL_MAX_MS, pollBackoffRef.current.messages * 2);
            }
          }
          scheduleMessages();
        })();
      }, pollBackoffRef.current.messages);
    };
    scheduleChats();
    scheduleMessages();
    const onOnline = () => {
      pollBackoffRef.current.chats = CHATS_POLL_MS;
      pollBackoffRef.current.messages = MESSAGES_POLL_MS;
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      clearTimeout(chatsTimer);
      clearTimeout(messagesTimer);
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchChatsPage]);

  // INBOX-210: destino fixo no item — concluir marca a thread de origem mesmo
  // com outra conversa aberta; aria-live anuncia início/resultado.
  const deliverOutboxItem = useCallback(async (item: OutboxItem) => {
    const chatId = item.chatId ?? chatIdRef.current ?? undefined;
    const connectionId = item.connectionId ?? selectedChatRef.current?.connectionId ?? activeConnRef.current ?? undefined;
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
    const itemKey = `${connectionId ?? ''}|${chatId}`;
    persistOutbox(itemKey, [...outboxRef.current.values()].filter((i) => i.chatId === chatId && i.tempId !== item.tempId));
    // INBOX-210/197: atualiza a conversa de origem (cache + tela se for a aberta)
    const applyCreated = (list: InboxMessageDto[]) => list.map((m) => (m.id === item.tempId ? created : m));
    const cached = msgCacheRef.current.get(itemKey);
    if (cached) msgCacheRef.current.set(itemKey, applyCreated(cached));
    const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
    const isActive = chatIdRef.current === chatId && effectiveConn === connectionId;
    if (isActive) {
      setMessages((prev) => applyCreated(prev));
    }
    if (!isActive) {
      setLiveAnnouncement(`Mensagem enviada para ${item.chatName ?? 'conversa'}`);
    }
  }, [persistOutbox]);

  const handleRetry = useCallback(async (messageId: string) => {
    const item = outboxRef.current.get(messageId);
    if (!item || retryingId === messageId) return;
    setRetryingId(messageId);
    setSendError(null);
    const markStatus = (list: InboxMessageDto[], status: NonNullable<InboxMessageDto['status']>) =>
      list.map((m) => (m.id === messageId ? { ...m, status } : m));
    const targetConnectionId = item.connectionId ?? activeConnRef.current ?? null;
    const targetChatKey = `${targetConnectionId ?? ''}|${item.chatId ?? chatIdRef.current ?? ''}`;
    const applyStatus = (status: NonNullable<InboxMessageDto['status']>) => {
      const isActive = chatIdRef.current === item.chatId && (activeConnRef.current ?? selectedChatRef.current?.connectionId) === targetConnectionId;
      if (isActive) setMessages((prev) => markStatus(prev, status));
      const cached = msgCacheRef.current.get(targetChatKey);
      if (cached) msgCacheRef.current.set(targetChatKey, markStatus(cached, status));
    };
    applyStatus('pending');
    try {
      await deliverOutboxItem(item);
      setLiveAnnouncement('Mensagem enviada');
      textareaRef.current?.focus();
    } catch (error) {
      applyStatus('failed');
      setSendError(errorMessage(error));
    } finally {
      setRetryingId(null);
    }
  }, [deliverOutboxItem, retryingId]);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if ((!text && attachments.length === 0) || !selectedChat) return;
    const origin = selectedChat;
    const originKey = `${origin.connectionId ?? ''}|${origin.chatId}`;
    const now = Date.now();
    // Anti-topo: a otimista recebe timestamp DEPOIS da última mensagem já
    // carregada (o relógio do servidor pode estar à frente/atrás do local —
    // sem isso ela ordenava no meio da thread ou no topo).
    const lastTs = msgCacheRef.current.get(originKey)?.reduce((max, m) => Math.max(max, m.timestamp), 0) ?? 0;
    const baseTs = Math.max(now, lastTs + 1);
    const items: OutboxItem[] = [
      ...(text
        ? [{ tempId: `temp-${now}-text`, text, attachments: [], quotedReply, chatId: origin.chatId, connectionId: origin.connectionId, chatName: origin.displayName }]
        : []),
      ...attachments.map((file, index) => ({
        tempId: `temp-${now}-${index}`,
        text,
        attachments: [file],
        quotedReply,
        chatId: origin.chatId,
        connectionId: origin.connectionId,
        chatName: origin.displayName,
      })),
    ];
    const optimistic: InboxMessageDto[] = items.map((item, index) => ({
      id: item.tempId,
      instance: origin.instanceName,
      chatId: origin.chatId,
      sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
      fromMe: true,
      type: item.attachments.length > 0 ? 'media' : 'text',
      text: item.text || item.attachments[0]?.name || '',
      timestamp: baseTs + index,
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
    persistOutbox(originKey, items);
    const withOptimistic = (list: InboxMessageDto[]) => [...list, ...optimistic].sort((a, b) => a.timestamp - b.timestamp);
    // Force a janela pro fim: sem isto, thread >300 rendia a fatia antiga e
    // a otimista (no fim) ficava invisível/atrasada no topo da lista renderizada.
    setVisibleFrom(Number.MAX_SAFE_INTEGER);
    setMessages(withOptimistic);
    stickToBottomRef.current = true;
    msgCacheRef.current.set(originKey, withOptimistic(msgCacheRef.current.get(originKey) ?? []));
    stickToBottomRef.current = true;
    // INBOX-199: guarda o rascunho antes de limpar; se todas as tentativas falharem e o
    // compositor ficou vazio, restaura rascunho/anexos/citação sem sobrescrever texto novo do usuário.
    const sendSnapshot = { draft, attachments: [...attachments], quotedReply };
    setDraft('');
    setAttachments([]);
    filesByChatRef.current.delete(originKey);
    setQuotedReply(null);
    writeStoredDraft(originKey, { text: '', quoted: null });
    setSendError(null);
    setSending(true);
    sendingRef.current = true;
    // INBOX-210: anuncia o voo para a conversa de origem
    setLiveAnnouncement(`Enviando para ${origin.displayName}…`);
    let allFailed = true;
    for (const item of items) {
      try {
        await deliverOutboxItem(item);
        allFailed = false;
      } catch (error) {
        const markFailed = (list: InboxMessageDto[]) =>
          list.map((m) => (m.id === item.tempId ? { ...m, status: 'failed' as const } : m));
        const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
        const isActive = chatIdRef.current === origin.chatId && effectiveConn === origin.connectionId;
        if (isActive) setMessages(markFailed);
        const cachedNow = msgCacheRef.current.get(originKey);
        if (cachedNow) msgCacheRef.current.set(originKey, markFailed(cachedNow));
        if (isActive) setSendError(errorMessage(error));
      }
    }
    setSending(false);
    sendingRef.current = false;
    if (!allFailed) {
      const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
      if (chatIdRef.current === origin.chatId && effectiveConn === origin.connectionId) setLiveAnnouncement('Mensagem enviada');
    }
    textareaRef.current?.focus();
    const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
    const isActive = chatIdRef.current === origin.chatId && effectiveConn === origin.connectionId;
    if (allFailed && composerEmptyRef.current && isActive) {
      setDraft(sendSnapshot.draft);
      setAttachments(sendSnapshot.attachments);
      filesByChatRef.current.set(originKey, sendSnapshot.attachments);
      setQuotedReply(sendSnapshot.quotedReply);
    }
  }, [draft, attachments, quotedReply, selectedChat, user, deliverOutboxItem, persistOutbox]);

  // INBOX-174: handlers estáveis (useCallback) para o memo do composer/dialogo.
  const handleTextChange = useCallback((value: string) => {
    setDraft(value);
    const id = chatKeyRef.current;
    if (id) writeStoredDraft(id, { text: value, quoted: quotedReply, attachmentNames: attachments.map((f) => f.name) });
  }, [quotedReply, attachments]);

  const handleComposerKeyDown = useCallback((event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  }, [handleSend]);

  const handleFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;
    // INBOX-114/208: valida tipo/tamanho antes da bolha otimista
    const valid: File[] = [];
    let warning: string | null = null;
    const MAX_BYTES = 16 * 1024 * 1024;
    for (const f of files) {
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
    if (warning) setAttachWarning(warning);
    setAttachments((prev) => {
      const room = Math.max(0, 5 - prev.length);
      if (valid.length > room) setAttachWarning('Máximo de 5 anexos por mensagem');
      const accepted = valid.slice(0, room);
      const next = [...prev, ...accepted];
      const id = chatKeyRef.current;
      if (id) {
        filesByChatRef.current.set(id, next);
        writeStoredDraft(id, { text: draft, quoted: quotedReply, attachmentNames: next.map((f) => f.name) });
      }
      if (accepted.length > 0) setLiveAnnouncement(accepted.map((f) => `Anexo ${f.name} adicionado`).join('. '));
      return next;
    });
  }, [draft, quotedReply]);

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => {
      const removed = prev[index];
      const next = prev.filter((_, i) => i !== index);
      const id = chatKeyRef.current;
      if (id) {
        filesByChatRef.current.set(id, next);
        writeStoredDraft(id, { text: draft, quoted: quotedReply, attachmentNames: next.map((f) => f.name) });
      }
      if (removed) setLiveAnnouncement(`Anexo removido`);
      return next;
    });
  }, [draft, quotedReply]);

  const restoreAttachment = useCallback((file: File, index: number) => {
    setAttachments((prev) => {
      if (prev.length >= 5) return prev;
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, file);
      const id = chatKeyRef.current;
      if (id) {
        filesByChatRef.current.set(id, next);
        writeStoredDraft(id, { text: draft, quoted: quotedReply, attachmentNames: next.map((f) => f.name) });
      }
      setLiveAnnouncement(`Anexo restaurado: ${file.name}`);
      return next;
    });
  }, [draft, quotedReply]);

  const clearQuotedReply = useCallback(() => {
    setQuotedReply(null);
    const id = chatKeyRef.current;
    if (id) writeStoredDraft(id, { text: draft, quoted: null, attachmentNames: attachments.map((f) => f.name) });
    setLiveAnnouncement('Citação removida');
  }, [draft, attachments]);

  const dismissAttachWarning = useCallback(() => setAttachWarning(null), []);
  const handleSendStable = useCallback(() => {
    void handleSend();
  }, [handleSend]);

  // INBOX-154/168: lightbox simples com restauração de foco à bolha de origem.
  const handleZoom = useCallback((media: LightboxMedia, trigger: HTMLElement) => {
    lightboxTriggerRef.current = trigger;
    setLightbox(media);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightbox(null);
    lightboxTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    lightboxCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox, closeLightbox]);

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

  // Scroll stick-to-bottom após render (INBOX-125)
  useEffect(() => {
    if (stickToBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, [sortedMessages.length]);

  const headerVisibleFrom = Math.min(visibleFrom, Math.max(0, sortedMessages.length - THREAD_RENDER_CAP));
  const visibleMessages = sortedMessages.slice(headerVisibleFrom);
  const hiddenOlderCount = sortedMessages.length - visibleMessages.length;

  const handleStartEdit = useCallback((id: string) => {
    const current = msgCacheRef.current.get(chatKeyRef.current ?? '') ?? [];
    const found = current.find((m) => m.id === id) ?? sortedMessages.find((m) => m.id === id);
    if (!found) return;
    setEditingId(id);
    setEditText(found.text ?? '');
  }, [sortedMessages]);

  const handleCancelEdit = useCallback(() => {
    setEditingId(null);
    setEditText('');
  }, []);

  const handleSaveEdit = useCallback(async (id: string) => {
    const text = editText.trim();
    const chat = selectedChatRef.current;
    const connectionId = chat?.connectionId ?? activeConnRef.current;
    if (!text || !connectionId) return;
    const previous = msgCacheRef.current.get(chatKeyRef.current ?? '');
    const applyLocal = (list: InboxMessageDto[]) => list.map((m) => (m.id === id ? { ...m, text } : m));
    if (previous) msgCacheRef.current.set(chatKeyRef.current ?? '', applyLocal(previous));
    setMessages((prev) => applyLocal(prev));
    setEditingId(null);
    try {
      const updated = await apiRequest<InboxMessageDto>(`/api/inbox/connections/${encodeURIComponent(connectionId)}/messages/${encodeURIComponent(id)}/edit`, { method: 'POST', body: { text } });
      const applyUpdated = (list: InboxMessageDto[]) => list.map((m) => (m.id === id ? updated : m));
      const key = chatKeyRef.current ?? '';
      const cachedNow = msgCacheRef.current.get(key);
      if (cachedNow) {
        msgCacheRef.current.set(key, applyUpdated(cachedNow));
        putCachedMessages(key, applyUpdated(cachedNow));
      }
      setMessages((prev) => applyUpdated(prev));
      setLiveAnnouncement('Mensagem editada');
      textareaRef.current?.focus();
    } catch (error) {
      setSendError(errorMessage(error));
      setLiveAnnouncement('Não foi possível editar a mensagem');
    }
  }, [editText]);

  const handleDeleteMessage = useCallback(async (id: string) => {
    const chat = selectedChatRef.current;
    const connectionId = chat?.connectionId ?? activeConnRef.current;
    if (!connectionId) return;
    setDeletingId(id);
    try {
      const updated = await apiRequest<InboxMessageDto>(`/api/inbox/connections/${encodeURIComponent(connectionId)}/messages/${encodeURIComponent(id)}/delete`, { method: 'POST' });
      const applyRevoked = (list: InboxMessageDto[]): InboxMessageDto[] =>
        list.map((m) => (m.id === id ? { ...m, revoked: true, ...(updated.text !== undefined ? { text: updated.text } : {}) } : m));
      const key = chatKeyRef.current ?? '';
      const cachedNow = msgCacheRef.current.get(key);
      if (cachedNow) {
        msgCacheRef.current.set(key, applyRevoked(cachedNow));
        putCachedMessages(key, applyRevoked(cachedNow));
      }
      setMessages((prev) => applyRevoked(prev));
      setConfirmDeleteId(null);
      setLiveAnnouncement('Mensagem apagada para todos');
    } catch (error) {
      setSendError(errorMessage(error));
      setLiveAnnouncement('Não foi possível apagar a mensagem');
    } finally {
      setDeletingId(null);
    }
  }, []);

  const handleReplyTo = useCallback((message: InboxMessageDto) => {
    setQuotedReply({
      messageId: message.id,
      senderName: message.fromMe ? 'Você' : message.sender?.name ?? null,
      text: message.text ?? null,
      ...(message.media?.kind ? { mediaKind: message.media.kind } : {}),
    });
    textareaRef.current?.focus();
  }, []);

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

  /* Lightbox = Sheet full (exceção documentada do contrato): mídia ampliada
     sem perder a conversa. O Sheet já é o dialog (role/aria-modal/trap/foco);
     aria-label de ampliação vai no <figure>, nunca um segundo dialog aninhado. */
  const lightboxNode = lightbox ? (
    <Sheet open onClose={closeLightbox} title={lightbox.caption} width="full">
      <figure className="inbox-lightbox" aria-label={`Ampliar ${lightbox.kind === 'image' ? 'imagem' : 'vídeo'}: ${lightbox.caption}`}>
        {lightbox.kind === 'image' ? (
          <img src={lightbox.src} alt={`Imagem enviada por ${lightbox.caption}`} className="inbox-lightbox-media" />
        ) : (
          <video src={lightbox.src} controls autoPlay className="inbox-lightbox-media" aria-label={`Vídeo: ${lightbox.caption}`} />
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
    <section className={`inbox-page${isMobile && selectedChat ? ' sidebar-hidden' : ''}`} aria-label="Caixa de entrada">
      <h1 className="sr-only">Caixa de entrada</h1>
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
        <>
          <div className="inbox-topbar">
            <div className="inbox-search search-field">
              <Icon name="search" size={14} />
              <label htmlFor="inbox-search" className="sr-only">Buscar conversas</label>
              {/* Intenção: filtrar a lista de conversas. type=search já traz o × nativo
                  (limpa o texto e dispara onChange) — botão manual duplicava essa função
                  (cortado, limpeza 12/12); placeholder removido: repetia o label. */}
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
                {deepLinkErrorKey && (
                  <div className="inbox-error-banner" role="alert">
                    <Icon name="warning" size={14} />
                    <strong>Conversa não encontrada</strong>
                    <span>O link apontava para uma conversa que não existe neste canal.</span>
                    <button className="button-quiet" type="button" onClick={() => { deepLinkErrorRef.current = null; deepLinkFetchedRef.current = null; processingDeepLinkRef.current = false; setDeepLinkErrorKey(null); }}>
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
                    <h2 className="inbox-thread-name">{selectedChat.displayName}</h2>
                    <div className="inbox-thread-sub">
                      {selectedChat.contact
                        ? `Contato do CRM · ${selectedChat.contact.name}`
                        : selectedChat.resolvedPhone
                          ? formatPhone(selectedChat.resolvedPhone)
                          : 'WhatsApp'}
                    </div>
                  </div>
                  <div className="inbox-thread-meta">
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

                <div className="inbox-banner-slot" aria-hidden={!(sendError || deepLinkErrorKey) || undefined}>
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
                      <button className="button-quiet" type="button" onClick={() => { deepLinkErrorRef.current = null; deepLinkFetchedRef.current = null; processingDeepLinkRef.current = false; setDeepLinkErrorKey(null); }}>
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
                  tabIndex={0}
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
                  {visibleMessages.map((message, messageIndex) => {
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
                          onRetry={(id) => { void handleRetry(id); }}
                          retryingId={retryingId}
                          onZoom={handleZoom}
                          onEdit={handleStartEdit}
                          onDelete={setConfirmDeleteId}
                          onReply={handleReplyTo}
                          editingId={editingId}
                          editText={editText}
                          onEditTextChange={setEditText}
                          onEditSave={(id) => { void handleSaveEdit(id); }}
                          onEditCancel={handleCancelEdit}
                          deleting={deletingId === message.id}
                          eager={messageIndex >= visibleMessages.length - 5}
                        />
                      </div>
                    );
                  })}
                  <div ref={bottomSentinelRef} className="inbox-scroll-sentinel" aria-hidden="true" />
                  <div ref={messagesEndRef} />
                </div>

                <InboxComposer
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
                />
              </>
            )}
          </div>
          {selectedChat && contactPanelOpen && !isMobile && (
            <InboxContactPanel
              chat={selectedChat}
              connection={selectedChatConnection}
              recentMedia={recentMedia}
              onZoomMedia={(item) => handleZoom({ src: item.src, kind: item.kind === 'video' ? 'video' : 'image', caption: selectedChat.displayName }, document.activeElement as HTMLElement)}
              onClose={() => setContactPanelOpen(false)}
            />
          )}
        </>
      )}
      {selectedChat && contactPanelOpen && isMobile && (
        <Sheet open onClose={() => setContactPanelOpen(false)} title="Dados do contato">
          <InboxContactPanel
            chat={selectedChat}
            connection={selectedChatConnection}
            recentMedia={recentMedia}
            onZoomMedia={(item) => handleZoom({ src: item.src, kind: item.kind === 'video' ? 'video' : 'image', caption: selectedChat.displayName }, document.activeElement as HTMLElement)}
            onClose={() => setContactPanelOpen(false)}
          />
        </Sheet>
      )}
      {lightboxNode}
    </section>
  );
}