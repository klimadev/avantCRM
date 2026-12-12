import { useMemo, type CSSProperties } from 'react';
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
    <div className="inbox-channel-switcher flex items-center gap-2 overflow-x-auto scroll-snap-x snap-mandatory snap-always pb-2 px-2" role="tablist" aria-label="Canais de conversa">
      {showOmnichannelChip && (
        <button
          role="tab"
          aria-selected={activeConnectionId === null}
          aria-pressed={activeConnectionId === null}
          onClick={() => handleChipClick(null)}
          className={`inbox-chip inbox-chip-all snap-always transition-colors duration-150 ${activeConnectionId === null ? 'is-active' : ''}`}
          data-testid="channel-chip-all"
        >
          <Icon name="chat" size={16} aria-hidden="true" />
          <span>Todas as conversas</span>
          {unreadCount > 0 && (
            <span className="inbox-badge">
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
          className={`inbox-chip snap-always transition-colors duration-150 ${activeConnectionId === conn.id ? 'is-active' : ''}`}
          style={{ '--conn-color': conn.color } as CSSProperties}
          data-testid={`channel-chip-${conn.id}`}
        >
          <span className="inbox-chip-dot" style={{ backgroundColor: conn.color }} aria-hidden="true" />
          <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
          </svg>
          <span>{conn.name}</span>
          {conn.phone && (
            <span className="inbox-chip-phone hidden sm:inline">{formatPhone(conn.phone)}</span>
          )}
        </button>
      ))}
    </div>
  );
}