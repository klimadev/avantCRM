import { useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { InboxAvatar } from './InboxAvatar';
import { ContactFromChatForm } from './ai/ContactFromChatForm';
import { FollowUpList } from './ai/FollowUpList';
import { formatPhone } from '../lib/format';
import type { ChannelConnectionDto, UnifiedConversationDto } from '@avantcrm/contracts';

interface InboxContactPanelProps {
  chat: UnifiedConversationDto;
  connection: ChannelConnectionDto | null;
  /** Mídia recente da conversa (miniaturas), quando carregada. */
  recentMedia?: Array<{ id: string; src: string; kind: string }>;
  onZoomMedia?: (item: { src: string; kind: string }) => void;
  onClose: () => void;
  onContactCreated?: () => void;
}

/**
 * Painel do contato (desktop ≥1280px): identidade WhatsApp × cadastro CRM,
 * telefone real resolvido (inclusive LID mapeado), canal da conexão e mídia
 * recente. No mobile o mesmo conteúdo vira sheet via CSS.
 */
export function InboxContactPanel({ chat, connection, recentMedia, onZoomMedia, onClose, onContactCreated }: InboxContactPanelProps) {
  const [showCreateContact, setShowCreateContact] = useState(false);
  const [contactReloadKey, setContactReloadKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const followUpsForChat = useCallback((f: { connectionId: string; chatId: string }) => f.connectionId === chat.connectionId && f.chatId === chat.chatId, [chat.connectionId, chat.chatId]);

  const phoneDigits = chat.resolvedPhone ?? chat.chatId.split('@')[0] ?? '';
  const handleCopyPhone = useCallback(async () => {
    if (!phoneDigits || copied) return;
    try {
      await navigator.clipboard.writeText(phoneDigits);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Sem API de clipboard: falha silenciosa, nada a quebrar.
    }
  }, [phoneDigits, copied]);
  const isLid = chat.chatId.endsWith('@lid');
  const phoneLabel = formatPhone(phoneDigits);
  const channelName = connection?.name ?? chat.instanceName;

  return (
    <aside className="bg-card border border-border rounded-xl p-4 space-y-4" aria-label="Dados do contato">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Contato</span>
        <button type="button" className="w-11 h-11 rounded-lg text-ink-500 hover:bg-hover transition-colors" onClick={onClose} aria-label="Fechar painel do contato">
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="flex flex-col items-center gap-2 text-center pb-4">
        <InboxAvatar name={chat.displayName} avatarUrl={chat.avatarUrl} size="lg" />
        <h3 className="text-[18px] font-semibold text-ink-900">{chat.displayName}</h3>
        <p className="text-xs text-ink-700">
          {chat.contact ? 'Contato do CRM' : 'WhatsApp'}
          {chat.isGroup ? ' · Grupo' : ''}
        </p>
        {connection && (
          <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-orange-300 bg-accent text-orange-700 text-[11px] font-bold">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: connection.color }} aria-hidden="true" />
            {channelName}
            {connection.phone ? ` · ${formatPhone(connection.phone)}` : ''}
          </p>
        )}
      </div>

      <dl className="grid gap-4 border-t border-b border-border py-4">
        <div className="flex items-center justify-between gap-2 text-sm">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Telefone</dt>
          <dd className="flex items-center gap-2 text-sm font-semibold text-ink-900">
            {phoneLabel}
            {phoneDigits && (
              <button
                type="button"
                className="px-3 py-1 rounded-full border border-border text-[11px] font-semibold text-ink-700 bg-muted hover:bg-hover hover:text-ink-900 transition-colors"
                onClick={handleCopyPhone}
                aria-label={copied ? 'Número copiado para a área de transferência' : 'Copiar número para a área de transferência'}
              >
                {copied ? 'Copiado!' : 'Copiar nº'}
              </button>
            )}
            {isLid && chat.resolvedPhone ? <span className="text-[11px] text-muted-foreground">(via identificação do número)</span> : null}
          </dd>
        </div>
        {chat.whatsappName && (
          <div className="flex items-center justify-between gap-2 text-sm">
            <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Nome no WhatsApp</dt>
            <dd className="text-sm font-semibold text-ink-900">{chat.whatsappName}</dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 text-sm">
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Mensagens nesta conversa</dt>
          <dd className="text-sm font-semibold text-ink-900">{chat.totalMessages.toLocaleString('pt-BR')}</dd>
        </div>
      </dl>

      {chat.contact ? (
        <div className="grid gap-3 pt-4 border-t border-border">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Icon name="contacts" size={14} />
            <strong>No CRM</strong>
          </div>
          <p className="text-sm font-semibold text-ink-900">{chat.contact.name}</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/contacts">Abrir contatos</Link>
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 pt-4 border-t border-border">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <Icon name="user" size={14} />
            <strong>Fora do cadastro</strong>
          </div>
          <p className="text-sm text-muted-foreground">Este número ainda não tem contato no CRM. As mensagens ficam salvas nesta conversa.</p>
          {showCreateContact ? (
            <ContactFromChatForm
              chat={chat}
              onSaved={() => { setShowCreateContact(false); setContactReloadKey((v) => v + 1); onContactCreated?.(); }}
              onCancel={() => setShowCreateContact(false)}
            />
          ) : (
          <Button type="button" size="sm" onClick={() => setShowCreateContact(true)}>
            <Icon name="plus" size={14} /> Adicionar como contato
          </Button>
          )}
        </div>
      )}

      <div className="grid gap-3 pt-4 border-t border-border">
        <FollowUpList
          match={followUpsForChat}
          connectionId={chat.connectionId}
          chatId={chat.chatId}
          contactId={chat.contact?.id ?? null}
          reloadKey={contactReloadKey}
        />
      </div>

      {recentMedia && recentMedia.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            <strong>Mídia recente</strong>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {recentMedia.slice(0, 6).map((item) =>
              item.kind === 'image' ? (
                <button
                  key={item.id}
                  type="button"
                  className="aspect-square rounded-lg border border-border bg-muted grid place-items-center"
                  onClick={() => onZoomMedia?.(item)}
                  aria-label="Ampliar imagem recente da conversa"
                >
                  <img src={item.src} alt="" loading="lazy" decoding="async" />
                </button>
              ) : (
                <span key={item.id} className="aspect-square rounded-lg border border-border bg-muted grid place-items-center text-2xl text-muted-foreground" aria-hidden="true">
                  <Icon name={item.kind === 'video' ? 'play' : 'download'} size={16} />
                </span>
              ),
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
