import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { formatPhone } from '../lib/format';
import type { ChannelConnectionDto, UnifiedConversationDto } from '@avantcrm/contracts';

interface EnrichedChatSummaryDto extends UnifiedConversationDto {
  // instancePhone is already string | null from UnifiedConversationDto
  unreadCount?: number;
}
function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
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

interface ChatPreviewProps {
  chat: EnrichedChatSummaryDto;
  connection: ChannelConnectionDto | undefined;
  showChannelPhone: boolean;
  onClick: () => void;
  isActive: boolean;
}

function ChatPreview({ chat, connection, showChannelPhone, onClick, isActive }: ChatPreviewProps) {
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
      previewText = `[${kindLabels[last.media?.kind ?? 'document']}]`;
    } else if (last.text) {
      previewText = last.text;
    } else {
      previewText = '(sem conteúdo)';
    }
    const prefix = last.fromMe ? 'Você: ' : last.sender?.name ? `${last.sender.name}: ` : '';
    previewText = prefix + previewText;
  }

  const chipColor = connection?.color ?? chat.instanceColor ?? '#2563EB';
  const chipPhone = connection?.phone ?? chat.instancePhone;

  return (
    <button
      onClick={onClick}
      className={`inbox-chat${isActive ? ' active' : ''} w-full text-left`}
      aria-selected={isActive}
      role="option"
      aria-label={`${chat.displayName}${previewText ? '. ' + previewText : ''}`}
    >
      <div className="inbox-chat-avatar relative">
        <span
          className="avatar"
          style={{ backgroundColor: `hsl(${avatarHue(chat.displayName)}, 65%, 60%)` }}
          aria-hidden="true"
        >
          {initials(chat.displayName)}
        </span>
        {connection && (
          <span
            className="absolute bottom-0 right-0 w-5 h-5 rounded-full border-2 border-white dark:border-slate-900 flex items-center justify-center"
            style={{ backgroundColor: connection.color }}
            aria-hidden="true"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
            </svg>
          </span>
        )}
        {chat.isGroup && (
          <span className="inbox-chat-status absolute bottom-0 right-0 w-5 h-5" style={{ background: 'var(--orange-500)' }} aria-hidden="true" />
        )}
      </div>
      <div className="inbox-chat-body flex-1 min-w-0">
        <div className="inbox-chat-name truncate">{chat.displayName}</div>
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          {showChannelPhone && (
            <span className="truncate font-mono">{formatPhone(chipPhone)}</span>
          )}
          <div className={`inbox-chat-preview${chat.lastMessage?.fromMe ? ' outgoing' : ''} truncate`}>{previewText}</div>
        </div>
      </div>
      <div className="inbox-chat-time text-xs text-slate-400 whitespace-nowrap flex-shrink-0">{formatTime(chat.lastMessage?.timestamp ?? 0)}</div>
      {chat.unreadCount && chat.unreadCount > 0 && (
        <div
          className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 ml-2"
          style={{ backgroundColor: chipColor }}
          aria-label={`${chat.unreadCount} não lidas`}
        >
          {chat.unreadCount > 9 ? '9+' : chat.unreadCount}
        </div>
      )}
    </button>
  );
}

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
  const connectionMap = useMemo(
    () => new Map(connections.map((c) => [c.id, c])),
    [connections]
  );

  // Atendimento individual: grupos não aparecem na fila principal
  const individualChats = useMemo(() => chats.filter((chat) => !chat.isGroup), [chats]);

  const showChannelPhone = activeConnectionId === null;

  const connectionForChats = useMemo(() => {
    if (activeConnectionId) return connectionMap.get(activeConnectionId);
    return undefined;
  }, [activeConnectionId, connectionMap]);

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
          <Link to="/conexoes" className="button button-primary button-compact" type="button">
            Ir para Conexões
          </Link>
        </div>
      );
    }
    if (searchQuery) {
      return (
        <div className="inbox-empty state-panel empty-state" style={{ padding: '24px 12px' }}>
          <span className="state-icon"><Icon name="chat" size={20} /></span>
          <strong>Nenhuma conversa neste canal</strong>
          <p>Todas as conversas deste canal aparecerão aqui.</p>
        </div>
      );
    }
    return (
      <div className="inbox-empty state-panel empty-state" style={{ padding: '24px 12px' }}>
        <span className="state-icon"><Icon name="chat" size={20} /></span>
        <strong>Nenhuma conversa por aqui ainda</strong>
        <p>As conversas dos seus canais WhatsApp aparecerão aqui assim que houver mensagens.</p>
      </div>
    );
  }

  return (
    <div className="inbox-chats" aria-label="Lista de conversas">
      {individualChats.map((chat) => {
        const connection = chat.connectionId ? connectionMap.get(chat.connectionId) : connectionForChats;
        const active = selectedChat?.chatId === chat.chatId;
        return (
          <ChatPreview
            key={chat.chatId}
            chat={chat}
            connection={connection}
            showChannelPhone={showChannelPhone}
            onClick={() => onSelectChat(chat)}
            isActive={active}
          />
        );
      })}
      {hasMore && individualChats.length > 0 && (
        <div className="inbox-load-more">
          <button
            className="button button-secondary button-compact"
            type="button"
            onClick={onLoadMore}
            disabled={loading}
            aria-label="Carregar conversas mais antigas"
          >
            Carregar mais conversas
          </button>
        </div>
      )}
    </div>
  );
}