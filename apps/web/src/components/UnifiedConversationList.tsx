import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { InboxAvatar } from './InboxAvatar';
import { cn } from '@/lib/utils';
import { aiStateLabel } from './ai/AiChatControl';
import { formatDateTime, formatPhone, formatTime } from '../lib/format';
import type { AiChatStateDto, ChannelConnectionDto, UnifiedConversationDto } from '@avantcrm/contracts';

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

/** Filtros da lista (estilo WhatsApp): Tudo · Não lidas · Favoritas · Grupos. */
export type ChatFilter = 'all' | 'unread' | 'favorites' | 'groups';

const FAVORITES_KEY = 'avantcrm-inbox-favorites';

function loadFavorites(): Set<string> {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveFavorites(favs: Set<string>): void {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favs]));
  } catch {
    // best-effort: sem storage, favoritos vivem só na sessão
  }
}

// INBOX-181: acima deste limite a lista virtualiza (windowing simples próprio).
const VIRTUALIZE_THRESHOLD = 200;
/* Altura real da linha: min-height 64px + padding p-3 (antes .inbox-chat do inbox.css). */
const ROW_HEIGHT = 68;
const OVERSCAN = 8;

interface ChatPreviewProps {
  chat: EnrichedChatSummaryDto;
  connection: ChannelConnectionDto | undefined;
  showChannelPhone: boolean;
  onSelectChat: (chat: EnrichedChatSummaryDto) => void;
  isActive: boolean;
  avatarStyle: CSSProperties;
  isFavorite: boolean;
  onToggleFavorite: (key: string) => void;
  aiState?: AiChatStateDto | null;
}

const ChatPreview = memo(
  function ChatPreview({ chat, connection, showChannelPhone, onSelectChat, isActive, avatarStyle, isFavorite, onToggleFavorite, aiState }: ChatPreviewProps) {
    const favKey = `${chat.connectionId ?? ''}|${chat.chatId}`;
    const last = chat.lastMessage;
    let previewText = 'Sem mensagens';
    const aiNode = aiState && aiState.mode !== 'off' ? (
      <span
        className={cn(
          'absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-card',
          aiState.processing
            ? 'bg-primary animate-pulse'
            : aiState.mode === 'handoff'
              ? 'bg-warning'
              : 'bg-success',
        )}
        role="img"
        aria-label={aiStateLabel(aiState)}
        title={aiStateLabel(aiState)}
      />
    ) : null;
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
    // Se a última mensagem é minha (fromMe), a conversa já foi atendida/vista:
    // não mostra badge de não lido mesmo que o baileys ainda reporte mensagens
    // do contato como não lidas (awaiting read receipt).
    const isLastFromMe = Boolean(chat.lastMessage?.fromMe);
    const unread = isLastFromMe ? 0 : (chat.unreadCount && chat.unreadCount > 0 ? chat.unreadCount : 0);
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
        tabIndex={0}
        onClick={() => onSelectChat(chat)}
        className={cn(
          'inbox-chat',
          isActive && 'active',
          'w-full max-w-full min-w-0 min-h-[64px] flex items-center gap-3 p-3 text-left border-b border-border/60 transition-colors hover:bg-muted/60 cursor-pointer overflow-hidden',
          isActive && 'bg-primary/10 border-l-2 border-l-primary',
        )}
        aria-current={isActive || undefined}
        aria-label={accessibleName}
      >
        <div className="relative shrink-0">
          <InboxAvatar name={chat.displayName} avatarUrl={chat.avatarUrl} style={avatarStyle} size="sm" />
          {aiNode}
          {connection && (
            <span
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card"
              style={{ backgroundColor: connection.color }}
              aria-hidden="true"
            >
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-3-.4-4.2-1.1L3 20l1.2-4.6A8.5 8.5 0 1 1 21 11.5Z" />
              </svg>
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="text-sm font-medium text-foreground truncate">
            {chat.displayName || chat.whatsappName || formatPhone(chat.resolvedPhone ?? chipPhone) || 'Sem nome'}
          </div>
          <div className="flex items-center gap-2 min-w-0">
            {showChannelPhone && <span className="shrink-0 text-[11px] text-muted-foreground font-mono tabular-nums">{formatPhone(chipPhone)}</span>}
            <div className={cn('min-w-0 flex-1 text-xs text-muted-foreground truncate', chat.lastMessage?.fromMe && 'text-orange-700')}>
              {previewText}
            </div>
          </div>
        </div>
        <div
          className="text-[11px] text-muted-foreground font-mono tabular-nums shrink-0"
          title={chat.lastMessage ? formatDateTime(chat.lastMessage.timestamp) : undefined}
        >
          {formatTime(chat.lastMessage?.timestamp ?? 0)}
        </div>
        {unread > 0 && (
          <div
            className="bg-primary text-primary-foreground text-[11px] rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1 shrink-0"
            aria-hidden="true"
          >
            {unread > 99 ? '99+' : unread}
          </div>
        )}
        <span
          className={cn('flex-shrink-0 p-2 rounded-full text-ink-500 hover:bg-hover transition-colors', isFavorite && 'text-primary')}
          role="button"
          tabIndex={0}
          aria-label={isFavorite ? 'Desfavoritar conversa' : 'Favoritar conversa'}
          aria-pressed={isFavorite}
          title={isFavorite ? 'Desfavoritar' : 'Favoritar'}
          onClick={(event) => {
            event.stopPropagation();
            onToggleFavorite(favKey);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            event.stopPropagation();
            onToggleFavorite(favKey);
          }}
        >
          <Icon name="star" size={14} />
        </span>
      </button>
    );
  },
  (prev, next) => {
    if (prev.isActive !== next.isActive || prev.showChannelPhone !== next.showChannelPhone || prev.isFavorite !== next.isFavorite || prev.onToggleFavorite !== next.onToggleFavorite) return false;
    if (prev.onSelectChat !== next.onSelectChat) return false;
    if (prev.avatarStyle !== next.avatarStyle) return false;
    if (prev.aiState?.mode !== next.aiState?.mode || prev.aiState?.processing !== next.aiState?.processing || prev.aiState?.agentName !== next.aiState?.agentName) return false;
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
    )
      return false;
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
  /** Identidade do contêiner (canal) — troca zera a janela virtual e o scroll. */
  containerId?: string;
  searchQuery: string;
  /** Estados de IA por conversa (chave connectionId|chatId); só mostra quando não-off. */
  aiStates?: Map<string, AiChatStateDto> | undefined;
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
  containerId,
  searchQuery,
  aiStates,
}: UnifiedConversationListProps) {
  const connectionMap = useMemo(() => new Map(connections.map((c) => [c.id, c])), [connections]);

  const [filter] = useState<ChatFilter>('all');
  const [renderFilter, setRenderFilter] = useState<ChatFilter>('all');
  const [favorites, setFavorites] = useState<Set<string>>(() => loadFavorites());

  const toggleFavorite = useCallback((key: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveFavorites(next);
      return next;
    });
  }, []);

  const favKeyOf = (chat: EnrichedChatSummaryDto) => `${chat.connectionId ?? ''}|${chat.chatId}`;

  // Caixa de entrada é 1:1 no dia a dia; grupos só aparecem no filtro Grupos
  // (quando o payload os trouxer) — sem isso, o chip some do DOM.
  const baseChats = useMemo(
    () => chats.filter((chat) => chat.chatId.endsWith('@s.whatsapp.net') || chat.chatId.endsWith('@lid') || chat.chatId.endsWith('@g.us')),
    [chats],
  );
  const unreadOnly = useMemo(() => baseChats.filter((c) => (c.unreadCount ?? 0) > 0), [baseChats]);
  const favoriteChats = useMemo(() => baseChats.filter((c) => favorites.has(favKeyOf(c))), [baseChats, favorites]);
  const groupChats = useMemo(() => baseChats.filter((c) => c.isGroup || c.chatId.endsWith('@g.us')), [baseChats]);
  const individualChats = useMemo(
    () =>
      renderFilter === 'unread'
        ? unreadOnly
        : renderFilter === 'favorites'
          ? favoriteChats
          : renderFilter === 'groups'
            ? groupChats
            : baseChats.filter((chat) => !chat.isGroup && !chat.chatId.endsWith('@g.us')),
    [renderFilter, baseChats, unreadOnly, favoriteChats, groupChats],
  );

  // Troca de filtro: no mesmo clique, esvazia a área rolável e só então
  // publica o novo filtro — sem fresta com lista antiga + empty juntos.
  useEffect(() => {
    setRenderFilter(filter);
  }, [filter, chats]);
  const hasGroupsHidden = filter !== 'groups' && groupChats.length > 0;
  const emptyFilterLabel =
    filter === 'unread'
      ? 'Nenhuma conversa não lida'
      : filter === 'favorites'
        ? 'Nenhuma conversa favorita'
        : filter === 'groups'
          ? 'Nenhum grupo por aqui'
          : null;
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
  // Troca de canal: nova janela de scroll (scrollTop/virtualização não vazam).
  useEffect(() => { setScrollTop(0); if (scrollRef.current) scrollRef.current.scrollTop = 0; }, [containerId]);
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

  if (loading && chats.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card" role="status" style={{ padding: '32px 12px' }}>
        <span className="inline-block h-4 w-4 border-2 border-current rounded-full border-b-transparent animate-spin" aria-hidden="true" />
        <p>Carregando conversas…</p>
      </div>
    );
  }

  const previewFor = (chat: EnrichedChatSummaryDto) => ({
    isFavorite: favorites.has(favKeyOf(chat)),
    onToggleFavorite: toggleFavorite,
  });

  // Busca ativa sem match na lista carregada (incl. enquanto pagina até o total):
  // não cai no "Nenhuma conversa por aqui ainda" do canal vazio.
  const searchActive = Boolean(searchQuery.trim());
  if (!loading && searchActive && chats.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card" style={{ padding: '24px 12px' }}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name="chat" size={20} /></span>
        <strong>{`Nenhum resultado para “${searchQuery}”`}</strong>
        <p>Todas as conversas deste canal aparecerão aqui.</p>
        {hasGroupsHidden && <p>Grupos não aparecem aqui.</p>}
      </div>
    );
  }

  if (!loading && chats.length === 0) {
    if (connections.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card" style={{ padding: '24px 12px' }}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name="chat" size={20} /></span>
        <strong>Nenhuma conexão encontrada</strong>
          <p>Crie uma conexão em Conexões para começar a receber mensagens.</p>
          <Button size="sm" asChild>
  <Link to="/conexoes">Ir para Conexões</Link>
</Button>
        </div>
      );
    }
    if (searchQuery) {
      return (
        <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card" style={{ padding: '24px 12px' }}>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name="chat" size={20} /></span>
          <strong>{`Nenhum resultado para “${searchQuery}”`}</strong>
          <p>Todas as conversas deste canal aparecerão aqui.</p>
          {hasGroupsHidden && <p>Grupos não aparecem aqui.</p>}
        </div>
      );
    }
    return (
      <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card" style={{ padding: '24px 12px' }}>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name="chat" size={20} /></span>
        <strong>Nenhuma conversa por aqui ainda</strong>
        <p>As conversas dos seus canais WhatsApp aparecerão aqui assim que houver mensagens.</p>
        {hasGroupsHidden && <p>Grupos não aparecem aqui.</p>}
      </div>
    );
  }

  return (
    <div
      className="flex-1 min-h-0 flex flex-col overflow-hidden"
      role="tabpanel"
      id="inbox-tabpanel"
      aria-labelledby={activeConnectionId === null ? 'inbox-tab-all' : `inbox-tab-${activeConnectionId}`}
      aria-label={`Conversas do canal ${activeConnectionId === null ? 'Todas as conversas' : connectionMap.get(activeConnectionId)?.name ?? ''}`.trim()}
    >
      <h2 className="sr-only">Conversas</h2>
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 flex-col overflow-y-auto overflow-x-hidden"
        onScroll={(event) => {
          setScrollTop(event.currentTarget.scrollTop);
          setViewportHeight(event.currentTarget.clientHeight || 600);
          const target = event.currentTarget;
          if (target.scrollHeight - target.scrollTop - target.clientHeight > 320) return;
          onLoadMore();
        }}
      >
        {individualChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center gap-3 py-12 px-4 border border-border rounded-lg bg-card" style={{ padding: '24px 12px' }}>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon name="chat" size={20} /></span>
            <strong>{emptyFilterLabel ?? 'Nenhuma conversa aqui'}</strong>
            <p>
              {filter === 'unread'
                ? 'Tudo lido por aqui. Novas mensagens aparecem aqui na hora.'
                : filter === 'favorites'
                  ? 'Toque na estrela de uma conversa para fixá-la aqui.'
                  : filter === 'groups'
                    ? 'Grupos deste canal aparecem aqui quando chegarem.'
                    : 'Nada neste filtro agora.'}
            </p>
          </div>
        ) : virtualized ? (
          <div style={{ height: individualChats.length * ROW_HEIGHT }}>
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
                    aiState={aiStates?.get(`${chat.connectionId ?? ''}|${chat.chatId}`) ?? null}
                    {...previewFor(chat)}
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
                  aiState={aiStates?.get(`${chat.connectionId ?? ''}|${chat.chatId}`) ?? null}
                  {...previewFor(chat)}
                />
            );
          })
        )}
        <div ref={sentinelRef} className="h-[1px] w-full" aria-hidden="true" />
        {hasMore && individualChats.length > 0 && (
          <div role="status" aria-live="polite">
            {loading ? 'Carregando conversas…' : 'Desça para carregar mais conversas'}
          </div>
        )}
      </div>
    </div>
  );
}
