import { memo, useState, type CSSProperties } from 'react';
import type { InboxMessageDto } from '@avantcrm/contracts';
import { Icon } from './Icon';
import { formatDateTime, formatFileSize, formatTime } from '../lib/format';
import { mediaUrl, mediaLabel, useCachedMediaUrl, avatarStyleFor, initials } from '../pages/inbox/inboxUtils';

export interface LightboxMedia {
  src: string;
  kind: 'image' | 'video';
  caption: string;
}

/**
 * Bolha de mensagem (extraída do InboxPage na rodada 6): render puro com memo
 * e comparador por campos estáveis. Handlers devem ser estáveis a montante
 * (useCallback na página) — arrows inline no call-site quebram o memo.
 */

export interface MessageBubbleProps {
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

interface MediaRenderState {
  loaded: boolean;
  error: boolean;
}

function BubbleMedia({ message, connectionId, senderName, when, onZoom, eager }: { message: InboxMessageDto; connectionId: string | undefined; senderName: string; when: string; onZoom: MessageBubbleProps['onZoom']; eager: boolean }) {
  const remoteSrc = mediaUrl(connectionId, message.media!.path);
  const src = useCachedMediaUrl(remoteSrc);
  const kind = message.media!.kind;
  const [state, setState] = useState<MediaRenderState>({ loaded: false, error: false });
  const [attempt, setAttempt] = useState(0);

  const handleLoad = () => setState({ loaded: true, error: false });
  const handleError = () => setState({ loaded: false, error: true });
  const handleRetry = () => { setState({ loaded: false, error: false }); setAttempt((value) => value + 1); };

  if (kind === 'image') {
    // O <img> monta SEMPRE (oculto só pelo overlay enquanto carrega): montar só
    // após `loaded` e esconder o botão com display:none travava o placeholder
    // para sempre — onLoad nunca disparava. Zoom vira botão sobreposto, como no vídeo.
    return (
      <div className="inbox-media">
        <img
          key={attempt}
          src={src}
          alt={message.text ?? `Imagem enviada por ${senderName}`}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          width={640}
          height={480}
          style={!state.loaded ? { visibility: 'hidden' } : undefined}
          onLoad={handleLoad}
          onError={handleError}
        />
        {state.error ? (
          <span className="inbox-media-error" role="alert" aria-live="polite">
            <strong>Não foi possível carregar a imagem</strong>
            <span>Verifique se o arquivo ainda está disponível no servidor.</span>
            <button type="button" className="inbox-media-error-retry" onClick={handleRetry}>Tentar novamente</button>
          </span>
        ) : !state.loaded ? (
          <div className="inbox-media-loading" aria-label="Carregando imagem…" />
        ) : (
          <button
            type="button"
            className="inbox-media-zoom"
            aria-label={`Ampliar imagem de ${senderName}, ${when}`}
            onClick={(event) => onZoom({ src, kind: 'image', caption: `${senderName}, ${when}` }, event.currentTarget)}
          >
            <Icon name="external" size={14} aria-hidden="true" />
          </button>
        )}
        {message.text && <p className="inbox-media-caption">{message.text}</p>}
      </div>
    );
  }
  if (kind === 'sticker') {
    return <img className="inbox-sticker" src={src} alt={message.text ?? 'Figurinha'} loading={eager ? 'eager' : 'lazy'} decoding="async" width={180} height={180} onLoad={handleLoad} onError={handleError} />;
  }
  if (kind === 'video') {
    return (
      <div className="inbox-video">
        <video src={src} controls preload="metadata" width={640} height={360} aria-label={`Vídeo de ${senderName}, ${when}`} onLoad={handleLoad} onError={handleError} />
        <button type="button" className={`inbox-media-zoom${state.error || !state.loaded ? ' inbox-media-zoom--pending' : ''}`} aria-label={`Ampliar vídeo de ${senderName}, ${when}`} onClick={(event) => state.loaded && !state.error ? onZoom({ src, kind: 'video', caption: `${senderName}, ${when}` }, event.currentTarget) : handleRetry()}>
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

export const MessageBubble = memo(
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
              </div>
            ) : message.text ? (
              <p className="inbox-message-text">{message.origin === 'ai' && <span className="bubble-ai-mark" role="img" aria-label="Mensagem da IA" title="Mensagem da IA"><Icon name="spark" size={10} aria-hidden="true" /></span>}
{message.origin === 'campaign' && <span className="badge-ai campaign bubble-origin-badge">campanha</span>}{message.text}{message.editedAt ? <span className="inbox-edited-mark"> (editada)</span> : null}</p>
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
    prev.message.origin === next.message.origin &&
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
