import { memo } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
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
 * Todas as classes de `inbox.css` foram portadas para Tailwind; só os hooks
 * `inbox-message`/`outgoing`/`incoming`/`new` permanecem como classe de teste.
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

function BubbleMedia({ message, connectionId, senderName, when, onZoom, eager }: { message: InboxMessageDto; connectionId: string | undefined; senderName: string; when: string; onZoom: MessageBubbleProps['onZoom']; eager: boolean }) {
  const remoteSrc = mediaUrl(connectionId, message.media!.path);
  const src = useCachedMediaUrl(remoteSrc);
  const kind = message.media!.kind;
  if (kind === 'image') {
    return (
      <button type="button" className="absolute right-2 bottom-2 w-11 h-11 rounded-full bg-black/60 text-white flex items-center justify-center" aria-label={`Ampliar imagem de ${senderName}, ${when}`} onClick={(event) => onZoom({ src, kind: 'image', caption: `${senderName}, ${when}` }, event.currentTarget)}>
        <img src={src} alt={message.text ?? `Imagem enviada por ${senderName}`} loading={eager ? 'eager' : 'lazy'} decoding="async" width={640} height={480} />
      </button>
    );
  }
  if (kind === 'sticker') {
    return <img className="w-42 h-42 object-contain border-0 bg-transparent" src={src} alt={message.text ?? 'Figurinha'} loading={eager ? 'eager' : 'lazy'} decoding="async" width={180} height={180} />;
  }
  if (kind === 'video') {
    return (
      <div className="relative bg-muted rounded-xl overflow-hidden flex flex-col items-center gap-1.5">
        <video src={src} controls preload="metadata" width={640} height={360} aria-label={`Vídeo de ${senderName}, ${when}`} />
        <button type="button" className="absolute right-2 bottom-2 w-11 h-11 rounded-full bg-black/60 text-white flex items-center justify-center" aria-label={`Ampliar vídeo de ${senderName}, ${when}`} onClick={(event) => onZoom({ src, kind: 'video', caption: `${senderName}, ${when}` }, event.currentTarget)}>
          <Icon name="external" size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }
  if (kind === 'audio') {
    return (
      <span className="flex flex-col gap-1.5 min-w-[220px]">
        <span className="inline-flex items-center gap-1 text-xs text-ink-700"><Icon name="play" size={14} /> Áudio{message.text ? ` · ${message.text}` : ''}</span>
        <audio src={src} controls preload="metadata" />
      </span>
    );
  }
  return (
    <a href={src} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 min-h-[44px] px-3 py-2.5 rounded-xl bg-muted text-ink-700 text-[11px] no-underline" aria-label={`Abrir ${mediaLabel(kind)}${message.media!.size ? ` (${formatFileSize(message.media!.size)})` : ''}`}>
      <Icon name="download" size={14} className="text-ink-500" />
      <div><strong className="font-bold text-ink-900">{message.text ?? mediaLabel(kind)}</strong>{message.media!.size ? <span className="text-ink-600">{formatFileSize(message.media!.size)}</span> : null}</div>
    </a>
  );
}

export const MessageBubble = memo(
  function MessageBubble({ message, isOwn, connectionId, showAvatar, isNew, onRetry, retryingId, onZoom, onEdit, onDelete, onReply, editingId, editText, onEditTextChange, onEditSave, onEditCancel, deleting, eager }: MessageBubbleProps) {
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
      <div className={cn('inbox-message', isOwn && 'outgoing', !isOwn && 'incoming', isNew && 'new', 'relative group flex gap-2', isOwn ? 'items-end justify-end' : 'items-start justify-start')} aria-label={accessibleName}>
        {showAvatar && (
          <div className={cn('flex-shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full', isOwn ? 'order-3 ml-2' : 'mr-2')} style={avatarStyleFor(message.sender?.name ?? 'Unknown')}>
            <span className="text-[11px] font-mono font-bold text-ink-950" aria-hidden="true">
              {initials(message.sender?.name ?? 'Unknown')}
            </span>
          </div>
        )}
        {showActions && (
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100" role="group" aria-label="Ações da mensagem">
            <button type="button" className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-border bg-card text-ink-600 hover:bg-hover hover:text-ink-900" aria-label="Responder" title="Responder" onClick={() => onReply(message)}>
              <Icon name="reply" size={14} aria-hidden="true" />
            </button>
            {isOwn && message.type === 'text' && (
              <button type="button" className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-border bg-card text-ink-600 hover:bg-hover hover:text-ink-900" aria-label="Editar mensagem" title="Editar" onClick={() => onEdit(message.id)}>
                <Icon name="edit" size={14} aria-hidden="true" />
              </button>
            )}
            {isOwn && (
              <button type="button" className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-border bg-card text-ink-600 hover:bg-hover hover:text-ink-900" aria-label="Apagar mensagem" title="Apagar para todos" disabled={deleting} onClick={() => onDelete(message.id)}>
                <Icon name="trash" size={14} aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className="shrink-0 min-w-0 max-w-[min(72%,_640px)]">
          <div
            className={cn('relative rounded-2xl px-3 py-2 text-sm text-ink-900 border border-border', isOwn ? 'bg-accent' : 'bg-card')}
            title={when}
          >
            {message.revoked ? (
              <p className="text-[11px] text-muted-foreground italic" style={{ margin: 0 }}>
                Mensagem apagada
              </p>
            ) : isEditing ? (
              <div className="flex flex-col gap-2 mt-2">
                <label className="sr-only" htmlFor={`inbox-edit-${message.id}`}>Editar mensagem</label>
                <textarea
                  id={`inbox-edit-${message.id}`}
                  className="w-full min-h-[44px] border border-border rounded-md bg-input text-ink-900 text-sm px-3 py-2 resize-y"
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
                <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={onEditCancel}>Cancelar</Button>
                <Button type="button" size="sm" disabled={!editText.trim()} onClick={() => onEditSave(message.id)}>Salvar</Button>
                </div>
              </div>
            ) : message.type === 'media' && message.media ? (
              <div className="mt-2">
                {!message.media.path && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-ink-700">
                    <Icon name={message.media.kind === 'video' ? 'play' : 'download'} size={14} />
                    <span>{message.text ?? mediaLabel(message.media.kind)}</span>
                    <span className="text-ink-600">Mídia ainda não baixada no servidor</span>
                  </span>
                )}
                {message.media.path && <BubbleMedia message={message} connectionId={connectionId} senderName={senderName} when={when} onZoom={onZoom} eager={eager} />}
                {message.text && message.media.kind !== 'audio' && <p style={{ margin: '8px 0 0' }}>{message.text}</p>}
              </div>
            ) : message.text ? (
              <p className="inline m-0">
                {message.origin === 'ai' && (
                  <span className="inline-flex items-center mr-2 text-[11px] font-bold text-primary" role="img" aria-label="Mensagem da IA" title="Mensagem da IA"><Icon name="spark" size={10} aria-hidden="true" /></span>
                )}
                {message.origin === 'campaign' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-primary mr-2">campanha</span>
                )}
                {message.text}{message.editedAt ? <span className="text-[11px] text-muted-foreground"> (editada)</span> : null}
              </p>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-ink-700">
                <Icon name="chat" size={14} />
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
            )}
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground font-mono tabular-nums ml-2">
              <span className="text-[11px] font-mono tabular-nums">{formatTime(message.timestamp)}{isOwn && message.status === 'pending' ? ' · Enviando' : isOwn && message.status === 'sent' ? ' · Enviado' : isOwn && message.status === 'delivered' ? ' · Entregue' : isOwn && message.status === 'read' ? ' · Lido' : ''}</span>
              {isOwn && (
                <span className="flex items-center gap-1" aria-hidden="true">
                  {message.status !== 'failed' && (
                    message.status === 'pending' ? (
                      <span title="Enviando…" aria-label="Enviando" className="text-muted-foreground"><Icon name="clock" size={12} /></span>
                    ) : message.status === 'sent' ? (
                      <span title="Enviado" aria-label="Enviado" className="text-ink-600"><Icon name="check" size={12} /></span>
                    ) : message.status === 'delivered' ? (
                      <span title="Entregue" aria-label="Entregue" className="text-ink-600"><Icon name="check-check" size={12} /></span>
                    ) : (
                      <span title="Lido" aria-label="Lido" className="text-info"><Icon name="check-check" size={12} /></span>
                    )
                  )}
                </span>
              )}
            </span>
          </div>
          {isOwn && message.status === 'failed' && (
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1 text-[11px] text-ink-600" title="Falha ao enviar" aria-label="Falha ao enviar">
                <Icon name="warning" size={12} aria-hidden="true" />
              </span>
              <Button variant="ghost" size="sm" className="underline text-primary font-bold" type="button" onClick={() => onRetry(message.id)} disabled={retryingId === message.id} aria-label={`Tentar enviar novamente: ${message.text ?? mediaLabel(message.media?.kind)}`}>
                Tentar novamente
              </Button>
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
