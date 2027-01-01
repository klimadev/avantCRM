import { useCallback, useState } from 'react';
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
    <aside className="inbox-contact-panel" aria-label="Dados do contato">
      <div className="inbox-contact-panel-head">
        <span>Contato</span>
        <button type="button" className="inbox-contact-panel-close" onClick={onClose} aria-label="Fechar painel do contato">
          <Icon name="close" size={16} />
        </button>
      </div>

      <div className="inbox-contact-identity">
        <InboxAvatar name={chat.displayName} avatarUrl={chat.avatarUrl} size="lg" />
        <h3 className="inbox-contact-name">{chat.displayName}{(chat.isTest || chat.contact?.isTest) && <span className="inbox-chat-test-badge" title="Contato de teste — criado pelo Criar contato de teste, não é um lead real">TESTE</span>}</h3>
        <p className="inbox-contact-sub">
          {chat.contact ? 'Contato do CRM' : 'WhatsApp'}
          {chat.isGroup ? ' · Grupo' : ''}
          {(chat.isTest || chat.contact?.isTest) ? ' · de teste' : ''}
        </p>
        {connection && (
          <p className="inbox-contact-channel">
            <span className="inbox-chip-dot" style={{ backgroundColor: connection.color }} aria-hidden="true" />
            {channelName}
            {connection.phone ? ` · ${formatPhone(connection.phone)}` : ''}
          </p>
        )}
      </div>

      <dl className="inbox-contact-facts">
        <div>
          <dt>Telefone</dt>
          <dd>
            {phoneLabel}
            {phoneDigits && (
              <button
                type="button"
                className="inbox-contact-copy"
                onClick={handleCopyPhone}
                aria-label={copied ? 'Número copiado para a área de transferência' : 'Copiar número para a área de transferência'}
              >
                {copied ? 'Copiado!' : 'Copiar nº'}
              </button>
            )}
            {isLid && chat.resolvedPhone ? <span className="inbox-contact-fact-note"> (via identificação do número)</span> : null}
          </dd>
        </div>
        {chat.whatsappName && (
          <div>
            <dt>Nome no WhatsApp</dt>
            <dd>{chat.whatsappName}</dd>
          </div>
        )}
        <div>
          <dt>Mensagens nesta conversa</dt>
          <dd>{chat.totalMessages.toLocaleString('pt-BR')}</dd>
        </div>
      </dl>

      {chat.contact ? (
        <div className="inbox-contact-crm">
          <div className="inbox-contact-crm-head">
            <Icon name="contacts" size={14} />
            <strong>No CRM</strong>
          </div>
          <p className="inbox-contact-crm-name">{chat.contact.name}{chat.contact.isTest && ' · de teste'}</p>
          <Link to={`/contacts?contato=${encodeURIComponent(chat.contact.id)}`} className="button button-secondary button-compact">
            Abrir contatos
          </Link>
        </div>
      ) : (
        <div className="inbox-contact-crm inbox-contact-crm-empty">
          <div className="inbox-contact-crm-head">
            <Icon name="user" size={14} />
            <strong>Fora do cadastro</strong>
          </div>
          <p>Este número ainda não tem contato no CRM. As mensagens ficam salvas nesta conversa.</p>
          {showCreateContact ? (
            <ContactFromChatForm
              chat={chat}
              onSaved={() => { setShowCreateContact(false); setContactReloadKey((v) => v + 1); onContactCreated?.(); }}
              onCancel={() => setShowCreateContact(false)}
            />
          ) : (
            <button type="button" className="button button-primary button-compact" onClick={() => setShowCreateContact(true)}>
              <Icon name="plus" size={14} /> Adicionar como contato
            </button>
          )}
        </div>
      )}

      <div className="inbox-contact-crm">
        <FollowUpList
          match={followUpsForChat}
          connectionId={chat.connectionId}
          chatId={chat.chatId}
          contactId={chat.contact?.id ?? null}
          reloadKey={contactReloadKey}
        />
      </div>

      {recentMedia && recentMedia.length > 0 && (
        <div className="inbox-contact-media">
          <div className="inbox-contact-media-head">
            <strong>Mídia recente</strong>
          </div>
          <div className="inbox-contact-media-grid">
            {recentMedia.slice(0, 6).map((item) =>
              item.kind === 'image' ? (
                <button
                  key={item.id}
                  type="button"
                  className="inbox-contact-media-thumb"
                  onClick={() => onZoomMedia?.(item)}
                  aria-label="Ampliar imagem recente da conversa"
                >
                  <img src={item.src} alt="" loading="lazy" decoding="async" />
                </button>
              ) : (
                <span key={item.id} className="inbox-contact-media-thumb inbox-contact-media-thumb-file" aria-hidden="true">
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
