import { useMemo, useRef } from 'react';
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
  // Distill (rodada 2): o indicador deslizante morreu com o canal em aba de
  // texto (rodada 1) — sublinhado estático basta, sem medição de layout.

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

  // INBOX-129: setas/Home/End movem só o FOCO (tabindex itinerante); a troca de
  // canal acontece no clique/Enter — navegar pelas abas não muda de canal.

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
    buttons.forEach((b, i) => { b.tabIndex = i === next ? 0 : -1; });
  }

  return (
    <div
      ref={rootRef}
      className="flex flex-wrap gap-2 items-center"
      role="tablist"
      aria-label="Canais de conversa"
      onKeyDown={handleKeyDown}
    >
      {showOmnichannelChip && (
        <button
          type="button"
          id="inbox-tab-all"
          role="tab"
          aria-selected={activeConnectionId === null}
          aria-controls="inbox-tabpanel"
          tabIndex={activeConnectionId === null ? 0 : -1}
          onClick={() => handleChipClick(null)}
          className={`flex h-8 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${activeConnectionId === null ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:bg-hover'}`}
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
            <span className={`inbox-badge flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums ${activeConnectionId === null ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-accent text-accent-foreground'}`} aria-hidden="true">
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
          className={`flex h-8 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${activeConnectionId === conn.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:bg-hover'}`}
          data-testid={`channel-chip-${conn.id}`}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: conn.color }} aria-hidden="true" />
          <span className="text-sm">{conn.name}{conn.phone ? ` · ${formatPhone(conn.phone)}` : ''}</span>
          {(() => {
            const n = getUnreadCount(chats, conn.id);
            return n > 0 ? (
              <span className={`inbox-badge flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums ${activeConnectionId === conn.id ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-accent text-accent-foreground'}`} aria-hidden="true">{n > 99 ? '99+' : n}</span>
            ) : null;
          })()}
        </button>
      ))}
    </div>
  );
}
