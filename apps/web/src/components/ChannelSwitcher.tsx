import { useMemo } from 'react';
import { Icon } from './Icon';
import { formatPhone } from '../lib/format';
import type { ChannelConnectionDto, UserDto, UnifiedConversationDto } from '@avantcrm/contracts';

const CONNECTIONS_KEY = 'avantcrm.inbox.connectionId';

function getUnreadCount(chats: UnifiedConversationDto[], connectionId: string | null): number {
  if (connectionId !== null) return 0;
  // Derive unread count for omnichannel: conversations whose last message is inbound and not read
  return chats.filter((c) => {
    const last = c.lastMessage;
    return last && !last.fromMe && last.status !== 'read';
  }).length;
}

interface ChannelSwitcherProps {
  connections: ChannelConnectionDto[];
  activeConnectionId: string | null;
  user: UserDto;
  onChange: (connectionId: string | null) => void;
  chats?: UnifiedConversationDto[];
}

export function ChannelSwitcher({
  connections,
  activeConnectionId,
  user,
  onChange,
  chats = [],
}: ChannelSwitcherProps) {
  const isOmnichannelAllowed = user.role.dataScope === 'ALL' || user.role.dataScope === 'TEAM';
  const visibleConnections = useMemo(() => connections, [connections]);

  const handleChipClick = (connectionId: string | null) => {
    try {
      localStorage.setItem(CONNECTIONS_KEY, connectionId ?? 'null');
    } catch {
      // ignore
    }
    onChange(connectionId);
  };

  const showOmnichannelChip = isOmnichannelChipVisible();

  function isOmnichannelChipVisible(): boolean {
    if (!isOmnichannelAllowed) return false;
    if (visibleConnections.length <= 1) return false;
    return true;
  }

  const unreadCount = getUnreadCount(chats, activeConnectionId);

  return (
    <div className="flex items-center gap-2 overflow-x-auto scroll-snap-x snap-mandatory snap-always pb-2 px-2" role="tablist" aria-label="Canais de conversa">
      {showOmnichannelChip && (
        <button
          role="tab"
          aria-selected={activeConnectionId === null}
          aria-pressed={activeConnectionId === null}
          onClick={() => handleChipClick(null)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap snap-always transition-colors duration-150 ${
            activeConnectionId === null
              ? 'bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100'
              : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
          data-testid="channel-chip-all"
        >
          <Icon name="chat" size={16} aria-hidden="true" />
          <span>Todas as conversas</span>
          {unreadCount > 0 && (
            <span className="w-5 h-5 flex items-center justify-center rounded-full bg-slate-600 dark:bg-slate-300 text-white text-xs font-medium">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}
      {visibleConnections.map((conn) => (
        <button
          key={conn.id}
          role="tab"
          aria-selected={activeConnectionId === conn.id}
          aria-pressed={activeConnectionId === conn.id}
          onClick={() => handleChipClick(conn.id)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap snap-always transition-colors duration-150 ${
            activeConnectionId === conn.id
              ? 'bg-slate-100 dark:bg-slate-800 border-2'
              : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
          style={{
            ...(activeConnectionId === conn.id
              ? {
                  borderColor: conn.color,
                  backgroundColor: `${conn.color}1A`,
                  color: conn.color,
                }
              : {}),
          }}
          data-testid={`channel-chip-${conn.id}`}
        >
          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: conn.color }} aria-hidden="true" />
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
          </svg>
          <span>{conn.name}</span>
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">{formatPhone(conn.phone)}</span>
        </button>
      ))}
    </div>
  );
}