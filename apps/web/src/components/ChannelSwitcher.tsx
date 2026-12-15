import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Icon } from './Icon';
import { formatPhone } from '../lib/format';
import type { ChannelConnectionDto, UserDto, UnifiedConversationDto } from '@avantcrm/contracts';

/* Intenção (12/12): chips por conexão + Todas — trocar o canal sem perder a lista; chip ativo sempre visível porque enviar pelo número errado é erro silencioso. */
const CONNECTIONS_KEY = 'avantcrm.inbox.connectionId';

function getUnreadCount(chats: UnifiedConversationDto[], connectionId: string | null): number {
  // Não-lidas somam por canal (ou todas, no omnichannel): canal inativo nunca
  // esconde o badge — era o "erro silencioso" de enviar pelo número errado.
  return chats.filter((c) => {
    if (connectionId !== null && c.connectionId !== connectionId) return false;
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
  const rootRef = useRef<HTMLDivElement>(null);
  const showOmnichannelChip = isOmnichannelChipVisible();
  // Indicador deslizante (assinatura): trilho ancorado à esquerda do chip ativo;
  // mede o chip ativo e desliza 200ms ease-out-expo na horizontal. Sem layout
  // (jsdom/teste): nenhum indicador — o .is-active continua marcando o canal.
  const [indicator, setIndicator] = useState<{ left: number; height: number } | null>(null);
  useEffect(() => {
    const root = rootRef.current;
    const active = root?.querySelector<HTMLElement>('.inbox-chip.is-active');
    if (!root || !active) { setIndicator(null); return; }
    const rootRect = root.getBoundingClientRect();
    const chipRect = active.getBoundingClientRect();
    if (!chipRect.height) { setIndicator(null); return; }
    setIndicator({ left: chipRect.left - rootRect.left + root.scrollLeft, height: chipRect.height });
  }, [activeConnectionId, visibleConnections, showOmnichannelChip]);

  const handleChipClick = (connectionId: string | null) => {
    try {
      localStorage.setItem(CONNECTIONS_KEY, connectionId ?? 'null');
    } catch {
      // ignore
    }
    onChange(connectionId);
  };

  function isOmnichannelChipVisible(): boolean {
    if (!isOmnichannelAllowed) return false;
    if (visibleConnections.length <= 1) return false;
    return true;
  }

  const unreadCount = getUnreadCount(chats, activeConnectionId);

  // INBOX-129: setas/Home/End movem seleção e foco (tabindex itinerante).
  const tabs: Array<string | null> = [
    ...(showOmnichannelChip ? [null] : []),
    ...visibleConnections.map((c) => c.id),
  ];

  function handleKeyDown(event: React.KeyboardEvent) {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(
      rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [],
    );
    if (buttons.length === 0) return;
    const current = buttons.findIndex((b) => b.getAttribute('aria-selected') === 'true');
    const idx = current === -1 ? 0 : current;
    let next = idx;
    if (event.key === 'ArrowRight') next = (idx + 1) % buttons.length;
    if (event.key === 'ArrowLeft') next = (idx - 1 + buttons.length) % buttons.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = buttons.length - 1;
    event.preventDefault();
    buttons[next]?.focus();
    handleChipClick(tabs[next] ?? null);
  }

  return (
    <div
      ref={rootRef}
      className="inbox-channel-switcher flex items-center gap-2 overflow-x-auto scroll-snap-x snap-mandatory snap-always pb-2 px-2"
      role="tablist"
      aria-label="Canais de conversa"
      onKeyDown={handleKeyDown}
    >
      {indicator && (
        <span
          className="inbox-chip-indicator"
          aria-hidden="true"
          style={{ left: indicator.left - 1, height: Math.max(10, indicator.height - 8) }}
        />
      )}
      {showOmnichannelChip && (
        <button
          type="button"
          id="inbox-tab-all"
          role="tab"
          aria-selected={activeConnectionId === null}
          aria-controls="inbox-tabpanel"
          tabIndex={activeConnectionId === null ? 0 : -1}
          onClick={() => handleChipClick(null)}
          className={`inbox-chip inbox-chip-all snap-always transition-colors duration-150 ${activeConnectionId === null ? 'is-active' : ''}`}
          data-testid="channel-chip-all"
          aria-label={
            unreadCount > 0
              ? `Todas as conversas, ${unreadCount === 1 ? '1 não lida no total' : `${unreadCount} não lidas no total`}`
              : undefined
          }
        >
          <Icon name="chat" size={16} aria-hidden="true" />
          <span>Todas as conversas</span>
          {unreadCount > 0 && (
            <span className="inbox-badge" aria-hidden="true">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      )}
      {visibleConnections.map((conn) => (
        <button
          key={conn.id}
          type="button"
          id={`inbox-tab-${conn.id}`}
          role="tab"
          aria-selected={activeConnectionId === conn.id}
          aria-controls="inbox-tabpanel"
          tabIndex={activeConnectionId === conn.id ? 0 : -1}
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
