import { memo, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { InboxAvatar } from './InboxAvatar';
import { formatDateTime, formatPhone, formatTime } from '../lib/format';
import type { ChannelConnectionDto, UnifiedConversationDto } from '@avantcrm/contracts';

interface EnrichedChatSummaryDto extends UnifiedConversationDto {
  unreadCount?: number;
}

function avatarHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return Math.abs(hash) % 360;
}

// INBOX-152: nome acessível trunca o trecho do preview (não concatena integral).
function truncatePreview(text: string, max = 60): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// INBOX-181: acima deste limite a lista virtualiza (windowing simples próprio).
const VIRTUALIZE_THRESHOLD = 200;
/* Altura real da linha: min-height 64px + margens 2px×2 (inbox.css .inbox-chat). */
const ROW_HEIGHT = 68;
const OVERSCAN = 8;

interface ChatPreviewProps {
  chat: EnrichedChatSummaryDto;
  connection: ChannelConnectionDto | undefined;
  showChannelPhone: boolean;
  onSelectChat: (chat: EnrichedChatSummaryDto) => void;
  isActive: boolean;
  avatarStyle: CSSProperties;
}

const ChatPreview = memo(
  function ChatPreview({ chat, connection, showChannelPhone, onSelectChat, isActive, avatarStyle }: ChatPreviewProps) {
    const last = chat.lastMessage;
    let previewText = 'Sem mensagens';
    if (last) {
      if (last.revoked) {
        previewText = 'Mensagem removida';
      } else if (last.type === 'media') {
        const kindLabels: Record<string, string> = {
          image: 'Imagem',
          video: 'Vídeo',
          audio: 'Áudio',
          sticker: 'Sticker',
          document: 'Documento',
        };
        previewText = kindLabels[last.media?.kind ?? 'document'] ?? 'Documento';
        if (last.text) previewText = last.text;
      } else if (last.type === 'reaction') {
        previewText = last.text ? `Reagiu ${last.text}` : 'Reação';
      } else if (last.type === 'poll') {
        previewText = last.text ? `Enquete: ${last.text}` : 'Enquete';
      } else if (last.type === 'contact') {
        previewText = last.text ? `Contato: ${last.text}` : 'Contato';
      } else if (last.text) {
        previewText = last.text;
      } else if (last.type === 'system') {
        previewText = 'Atualização da conversa';
      } else {
        previewText = 'Mensagem';
      }
      const prefix = last.fromMe ? 'Você: ' : last.sender?.name && last.type !== 'reaction' ? `${last.sender.name}: ` : '';
      previewText = prefix + previewText;
    }

    const chipPhone = connection?.phone ?? chat.instancePhone;
    const unread = chat.unreadCount && chat.unreadCount > 0 ? chat.unreadCount : 0;
    const accessibleName = [
      chat.displayName,
      truncatePreview(previewText),
      unread > 0 ? (unread === 1 ? '1 não lida' : `${unread} não lidas`) : null,
    ]
      .filter(Boolean)
      .join('. ');

    return (
      <button
        type="button"
        onClick={() => onSelectChat(chat)}
        className={`inbox-chat${isActive ? ' active' : ''}`}
        aria-current={isActive || undefined}
        aria-label={accessibleName}
      >
        <div className="inbox-chat-avatar">
          <InboxAvatar name={chat.displayName} avatarUrl={chat.avatarUrl} style={avatarStyle} size="md" />
          {connection && (
            <span className="inbox-chat-conn-dot" style={{ backgroundColor: connection.color }} aria-hidden="true">
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
              </svg>
            </span>
          )}
        </div>
        <div className="inbox-chat-body">
          <div className="inbox-chat-name">{chat.displayName}</div>
          <div className="inbox-chat-meta">
            {showChannelPhone && <span className="inbox-chat-phone">{formatPhone(chipPhone)}</span>}
            <div className={`inbox-chat-preview${chat.lastMessage?.fromMe ? ' outgoing' : ''}`}>{previewText}</div>
          </div>
        </div>
        <div className="inbox-chat-time" title={chat.lastMessage ? formatDateTime(chat.lastMessage.timestamp) : undefined}>
          {formatTime(chat.lastMessage?.timestamp ?? 0)}
        </div>
        {unread > 0 && (
          <div className="inbox-chat-unread" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </div>
        )}
      </button>
    );
  },
  (prev, next) => {
    if (prev.isActive !== next.isActive || prev.showChannelPhone !== next.showChannelPhone) return false;
    if (prev.onSelectChat !== next.onSelectChat) return false;
    if (prev.avatarStyle !== next.avatarStyle) return false;
    if (prev.connection?.color !== next.connection?.color || prev.connection?.phone !== next.connection?.phone) return false;
    const a = prev.chat;
    const b = next.chat;
    if (
      a.chatId !== b.chatId ||
      a.displayName !== b.displayName ||
      a.isGroup !== b.isGroup ||
      a.unreadCount !== b.unreadCount ||
      a.instanceColor !== b.instanceColor ||
      a.instancePhone !== b.instancePhone ||
      a.avatarUrl !== b.avatarUrl ||
      a.resolvedPhone !== b.resolvedPhone ||
      a.whatsappName !== b.whatsappName
    ) return false;
    const la = a.lastMessage;
    const lb = b.lastMessage;
    if (!la || !lb) return la === lb;
    return (
      la.id === lb.id &&
      la.text === lb.text &&
      la.fromMe === lb.fromMe &&
      la.revoked === lb.revoked &&
      la.type === lb.type &&
      la.media?.kind === lb.media?.kind &&
      la.sender?.name === lb.sender?.name &&
      la.timestamp === lb.timestamp
    );
  },
);

interface UnifiedConversationListProps {
  chats: EnrichedChatSummaryDto[];
  connections: ChannelConnectionDto[];
  activeConnectionId: string | null;
  loading: boolean;
  selectedChat: EnrichedChatSummaryDto | null;
  onSelectChat: (chat: EnrichedChatSummaryDto) => void;
  onLoadMore: () => void;
  hasMore: boolean;
  searchQuery: string;
}

export function UnifiedConversationList({
  chats,
  connections,
  activeConnectionId,
  loading,
  selectedChat,
  onSelectChat,
  onLoadMore,
  hasMore,
  searchQuery,
}: UnifiedConversationListProps) {
  const connectionMap = useMemo(() => new Map(connections.map((c) => [c.id, c])), [connections]);

  // Caixa de entrada é 1:1: o servidor já entrega só DMs; o filtro abaixo é
  // defesa em profundidade caso um payload antigo traga grupo/newsletter.
  const individualChats = useMemo(
    () => chats.filter((chat) => !chat.isGroup && (chat.chatId.endsWith('@s.whatsapp.net') || chat.chatId.endsWith('@lid'))),
    [chats],
  );
  const hasGroupsHidden = false;
  const showChannelPhone = activeConnectionId === null;

  const connectionForChats = useMemo(() => {
    if (activeConnectionId) return connectionMap.get(activeConnectionId);
    return undefined;
  }, [activeConnectionId, connectionMap]);

  // INBOX-066/182: estilos de avatar hoisted por cor/atividade em mapas memoizados
  // (sem boxShadow inline novo por render). O anel usa var(--avatar-ring).
  const avatarStyles = useMemo(() => {
    const map = new Map<string, CSSProperties>();
    for (const chat of individualChats) {
      const conn = chat.connectionId ? connectionMap.get(chat.connectionId) : connectionForChats;
      const chipColor = conn?.color ?? chat.instanceColor ?? 'var(--conn-fallback)';
      const isActive =
        selectedChat?.chatId === chat.chatId && selectedChat?.connectionId === chat.connectionId;
      const key = `${chat.connectionId ?? ''}|${chat.chatId}|${isActive ? chipColor : ''}`;
      if (!map.has(key)) {
        map.set(key, {
          backgroundColor: `hsl(${avatarHue(chat.displayName)}, 65%, 60%)`,
          ...(isActive ? ({ '--avatar-ring': chipColor } as CSSProperties) : {}),
        });
      }
    }
    return map;
  }, [individualChats, connectionMap, connectionForChats, selectedChat?.chatId, selectedChat?.connectionId]);

  // INBOX-181: windowing simples quando >200 conversas — janela por scrollTop.
  // Limite: altura fixa de linha (ROW_HEIGHT); linhas fora da janela não montam.
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  const virtualized = individualChats.length > VIRTUALIZE_THRESHOLD;
  const startIndex = virtualized ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN) : 0;
  const endIndex = virtualized
    ? Math.min(individualChats.length, startIndex + Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2)
    : individualChats.length;
  const visibleChats = virtualized ? individualChats.slice(startIndex, endIndex) : individualChats;

  useEffect(() => {
    const el = sentinelRef.current;
    const root = scrollRef.current;
    if (!el || !root || !hasMore || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
      },
      { root, rootMargin: '320px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, onLoadMore]);

  if (loading && individualChats.length === 0) {
    return (
      <div className="state-panel" role="status" style={{ padding: '32px 12px' }}>
        <span className="button-spinner dark" aria-hidden="true" />
        <p>Carregando conversas…</p>
      </div>
    );
  }

  if (!loading && individualChats.length === 0) {
    if (connections.length === 0) {
      return (
        <div className="inbox-empty state-panel empty-state" style={{ padding: '24px 12px' }}>
          <span className="state-icon"><Icon name="chat" size={20} /></span>
          <strong>Nenhuma conexão encontrada</strong>
          <p>Crie uma conexão em Conexões para começar a receber mensagens.</p>
          <Link to="/conexoes" className="button button-primary button-compact">
            Ir para Conexões
          </Link>
        </div>
      );
    }
    if (searchQuery) {
      return (
        <div className="inbox-empty state-panel empty-state" style={{ padding: '24px 12px' }}>
          <span className="state-icon"><Icon name="chat" size={20} /></span>
          <strong>{`Nenhum resultado para “${searchQuery}”`}</strong>
          <p>Todas as conversas deste canal aparecerão aqui.</p>
          {hasGroupsHidden && <p>Grupos não aparecem aqui.</p>}
        </div>
      );
    }
    return (
      <div className="inbox-empty state-panel empty-state" style={{ padding: '24px 12px' }}>
        <span className="state-icon"><Icon name="chat" size={20} /></span>
        <strong>Nenhuma conversa por aqui ainda</strong>
        <p>As conversas dos seus canais WhatsApp aparecerão aqui assim que houver mensagens.</p>
        {hasGroupsHidden && <p>Grupos não aparecem aqui.</p>}
      </div>
    );
  }

  return (
    <div className="inbox-chats-panel" role="tabpanel" id="inbox-tabpanel" aria-labelledby={activeConnectionId === null ? 'inbox-tab-all' : `inbox-tab-${activeConnectionId}`}>
      <h2 className="sr-only">Conversas</h2>
      <div
        ref={scrollRef}
        className="inbox-chats"
        aria-label={`Conversas do canal ${activeConnectionId === null ? 'Todas as conversas' : connectionMap.get(activeConnectionId)?.name ?? ''}`.trim()}
        onScroll={(event) => {
          setScrollTop(event.currentTarget.scrollTop);
          setViewportHeight(event.currentTarget.clientHeight || 600);
          const target = event.currentTarget;
          if (target.scrollHeight - target.scrollTop - target.clientHeight > 320) return;
          onLoadMore();
        }}
      >
        {virtualized ? (
          <div className="inbox-chats-virtual" style={{ height: individualChats.length * ROW_HEIGHT }}>
            <div style={{ transform: `translateY(${startIndex * ROW_HEIGHT}px)` }}>
              {visibleChats.map((chat) => {
                const connection = chat.connectionId ? connectionMap.get(chat.connectionId) : connectionForChats;
                const active =
                  selectedChat?.chatId === chat.chatId && selectedChat?.connectionId === chat.connectionId;
                const key = `${chat.connectionId ?? ''}|${chat.chatId}|${active ? (connection?.color ?? chat.instanceColor ?? 'var(--conn-fallback)') : ''}`;
                return (
                  <ChatPreview
                    key={key}
                    chat={chat}
                    connection={connection}
                    showChannelPhone={showChannelPhone}
                    onSelectChat={onSelectChat}
                    isActive={active}
                    avatarStyle={avatarStyles.get(key) ?? {}}
                  />
                );
              })}
            </div>
          </div>
        ) : (
            individualChats.map((chat) => {
              const connection = chat.connectionId ? connectionMap.get(chat.connectionId) : connectionForChats;
              const active =
                selectedChat?.chatId === chat.chatId && selectedChat?.connectionId === chat.connectionId;
              const key = `${chat.connectionId ?? ''}|${chat.chatId}|${active ? (connection?.color ?? chat.instanceColor ?? 'var(--conn-fallback)') : ''}`;
              return (
                <ChatPreview
                  key={key}
                  chat={chat}
                  connection={connection}
                  showChannelPhone={showChannelPhone}
                  onSelectChat={onSelectChat}
                  isActive={active}
                  avatarStyle={avatarStyles.get(key) ?? {}}
                />
            );
          })
        )}
        <div ref={sentinelRef} className="inbox-scroll-sentinel" aria-hidden="true" />
        {hasMore && individualChats.length > 0 && (
          <div className="inbox-load-more" role="status" aria-live="polite">
            {loading ? 'Carregando conversas…' : 'Desça para carregar mais conversas'}
          </div>
        )}
      </div>
      {hasGroupsHidden && <p className="inbox-groups-note">Grupos não aparecem aqui.</p>}
    </div>
  );
}
