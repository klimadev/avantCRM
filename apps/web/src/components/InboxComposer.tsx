import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { Icon } from './Icon';
import { formatFileSize } from '../lib/format';

export interface ComposerQuotedReply {
  messageId: string;
  senderName: string | null;
  text: string | null;
  mediaKind?: string;
}

const MAX_TEXT_LENGTH = 4096;
const intFormatter = new Intl.NumberFormat('pt-BR');

interface InboxComposerProps {
  draft: string;
  attachments: File[];
  quotedReply: ComposerQuotedReply | null;
  quotedLabel: string | null;
  sending: boolean;
  canSend: boolean;
  canMessage: boolean;
  sendDisabledReason: string;
  attachWarning: string | null;
  onTextChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onFiles: (files: File[]) => void;
  onRemoveAttachment: (index: number) => void;
  onRestoreAttachment: (file: File, index: number) => void;
  onClearQuotedReply: () => void;
  onSend: () => void;
  onDismissAttachWarning: () => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

/**
 * INBOX-174: composer isolado (draft/anexos/citação) — digitar não re-renderiza
 * a thread/lista (memo + comparação rasa das props).
 * INBOX-110/111: Anexar é <button type=button> real ≥44px com input sr-only irmão.
 * INBOX-104: prévia com nome + tamanho Intl + remover.
 * INBOX-201: toast "Anexo removido" + Desfazer por 5s restaurando posição.
 */
export const InboxComposer = memo(function InboxComposer({
  draft,
  attachments,
  quotedReply,
  quotedLabel,
  sending,
  canSend,
  canMessage,
  sendDisabledReason,
  attachWarning,
  onTextChange,
  onKeyDown,
  onFiles,
  onRemoveAttachment,
  onRestoreAttachment,
  onClearQuotedReply,
  onSend,
  onDismissAttachWarning,
  textareaRef,
}: InboxComposerProps) {
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [undo, setUndo] = useState<{ file: File; index: number } | null>(null);
  const undoTimerRef = useRef<number | undefined>(undefined);

  const charCount = draft.length;
  const charCountWarn = charCount > MAX_TEXT_LENGTH * 0.9;
  const exceedsMax = charCount > MAX_TEXT_LENGTH;
  const charLabel = exceedsMax
    ? `Mensagem excede ${intFormatter.format(MAX_TEXT_LENGTH)} caracteres — apague ${intFormatter.format(charCount - MAX_TEXT_LENGTH)}`
    : `${intFormatter.format(charCount)} de ${intFormatter.format(MAX_TEXT_LENGTH)} caracteres`;

  useEffect(() => () => {
    clearTimeout(undoTimerRef.current);
  }, []);

  /* Auto-resize também para rascunho restaurado (mount/valor externo). */
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
  }, [draft, textareaRef]);

  const handleRemove = (index: number) => {
    const removed = attachments[index];
    if (!removed) return;
    onRemoveAttachment(index);
    clearTimeout(undoTimerRef.current);
    setUndo({ file: removed, index });
    undoTimerRef.current = window.setTimeout(() => setUndo(null), 5000);
  };

  const handleUndo = () => {
    if (!undo) return;
    clearTimeout(undoTimerRef.current);
    setUndo(null);
    // Restaura na posição original quando há espaço (INBOX-201).
    onRestoreAttachment(undo.file, undo.index);
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) onFiles(Array.from(files));
    event.target.value = '';
  };

  // Colar (Ctrl+V) imagem/documento direto no campo: vira anexo na hora,
  // mesmo caminho do botão de clipe (handleFiles valida tipo/tamanho).
  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData?.files ?? []).filter((f) =>
      f.type.startsWith('image/') || f.type.startsWith('video/') || f.type.startsWith('audio/') || f.type === 'application/pdf',
    );
    if (files.length === 0) return;
    event.preventDefault();
    onFiles(files);
  };

  /* Intenção (composer): escrever/enviar na conversa aberta. Citação e anexos ficam
     junto ao texto (decisão conjunta: o que vai ser enviado); contador + motivo de envio
     desabilitado (sr-only) dizem o limite e o porquê sem competir com o primário Enviar. */
  return (
    <div className="inbox-composer">
      <div className="inbox-composer-wrap">
        {attachWarning && (
          <p className="inbox-attach-warning" role="alert">
            {attachWarning}
            <button type="button" className="button-quiet" onClick={onDismissAttachWarning} aria-label="Dispensar aviso de anexo">
              Dispensar
            </button>
          </p>
        )}
        <div className="inbox-composer-slot" aria-hidden={!quotedReply || undefined}>
          {quotedReply && (
            <div className="inbox-quoted-bar">
              <strong>{quotedReply.senderName ?? 'Mensagem'}</strong>
              <span>{quotedReply.text ?? quotedLabel}</span>
              <button
                className="button-quiet inbox-remove-citation"
                type="button"
                onClick={onClearQuotedReply}
                aria-label="Remover citação"
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          )}
        </div>
        {attachments.length > 0 && (
          <ul className="inbox-attach-list" aria-label="Anexos">
            {attachments.map((file, idx) => (
              <li key={`${file.name}-${idx}`} className="inbox-attach-preview">
                <span>{file.name}</span>
                <span className="inbox-attach-size">{formatFileSize(file.size)}</span>
                <button
                  type="button"
                  className="button-quiet inbox-remove-attachment"
                  onClick={() => handleRemove(idx)}
                  disabled={sending}
                  aria-label={`Remover anexo ${file.name}`}
                >
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {undo && (
          <div className="inbox-attach-toast" role="status">
            <span>Anexo removido: {undo.file.name}</span>
            <button type="button" className="button-quiet inbox-undo" onClick={handleUndo} aria-label={`Desfazer remoção de ${undo.file.name}`}>
              Desfazer
            </button>
          </div>
        )}
        <div className="inbox-composer-row">
          <input
            ref={attachInputRef}
            type="file"
            className="sr-only"
            accept="image/*,video/*,audio/*,application/pdf"
            onChange={handleFileChange}
            aria-label="Anexar arquivo"
          />
          <div className="inbox-textarea-wrap">
            <button
              type="button"
              className="inbox-attach"
              onClick={() => attachInputRef.current?.click()}
              aria-label="Anexar arquivo"
            >
              <Icon name="paperclip" size={22} aria-hidden="true" />
            </button>
            <label htmlFor="inbox-textarea" className="sr-only">Mensagem</label>
            <textarea
              id="inbox-textarea"
              ref={textareaRef}
              name="message"
              lang="pt-BR"
              spellCheck={true}
              autoComplete="off"
              className="inbox-textarea"
            placeholder="Mensagem…"
            value={draft}
            onChange={(event) => {
              onTextChange(event.target.value);
              const el = event.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 130)}px`;
            }}
            onKeyDown={onKeyDown}
            onPaste={handlePaste}
            enterKeyHint="send"
            rows={1}
              aria-describedby={sendDisabledReason ? 'inbox-send-reason' : undefined}
              aria-label="Mensagem"
            />
          </div>
          <button
            className="button button-primary inbox-send"
            type="button"
            onClick={onSend}
            disabled={!canSend}
            aria-label="Enviar mensagem"
            aria-describedby={sendDisabledReason ? 'inbox-send-reason' : undefined}
          >
            <Icon name="arrow-right" size={18} aria-hidden="true" />
          </button>
          {sendDisabledReason && (
            <span id="inbox-send-reason" className="sr-only">{sendDisabledReason}</span>
          )}
        </div>
        {charCountWarn && (
          <div className="inbox-char-count warn" role="status" aria-label={charLabel}>
            {charLabel}
          </div>
        )}
        {!canMessage && <span className="sr-only">Sem permissão para enviar</span>}
      </div>
    </div>
  );
}, (prev, next) =>
  prev.draft === next.draft &&
  prev.attachments === next.attachments &&
  prev.quotedReply === next.quotedReply &&
  prev.quotedLabel === next.quotedLabel &&
  prev.sending === next.sending &&
  prev.canSend === next.canSend &&
  prev.canMessage === next.canMessage &&
  prev.sendDisabledReason === next.sendDisabledReason &&
  prev.attachWarning === next.attachWarning &&
  prev.onTextChange === next.onTextChange &&
  prev.onKeyDown === next.onKeyDown &&
  prev.onFiles === next.onFiles &&
  prev.onRemoveAttachment === next.onRemoveAttachment &&
  prev.onRestoreAttachment === next.onRestoreAttachment &&
  prev.onClearQuotedReply === next.onClearQuotedReply &&
  prev.onSend === next.onSend &&
  prev.onDismissAttachWarning === next.onDismissAttachWarning &&
  prev.textareaRef === next.textareaRef,
);
