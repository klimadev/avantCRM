import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import type { AiCopilotAction, AiCopilotResultDto } from '@avantcrm/contracts';
import { Icon } from './Icon';
import { formatFileSize } from '../lib/format';
import { errorMessage } from '../lib/api';
import { runCopilot } from './ai/aiApi';

const COPILOT_ACTIONS: Array<{ action: AiCopilotAction; label: string; hint: string; needsDraft: boolean }> = [
  { action: 'suggest', label: 'Sugerir resposta', hint: 'Rascunho pronto para revisar', needsDraft: false },
  { action: 'analyze', label: 'Analisar conversa', hint: 'Resumo, intenção e próximo passo', needsDraft: false },
  { action: 'rewrite', label: 'Melhorar meu texto', hint: 'Reescreve o rascunho atual', needsDraft: true },
];
const COPILOT_BUSY_LABEL: Record<AiCopilotAction, string> = {
  suggest: 'Sugerindo resposta…',
  analyze: 'Analisando conversa…',
  rewrite: 'Melhorando seu texto…',
};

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
  onScheduleFollowUp?: (() => void) | undefined;
  /** IA no comando: quando presente e o rascunho está vazio, o composer morfa para a barra de presença. */
  aiPresence?: { processing: boolean; onTakeOver: () => void } | undefined;
  /** Copilot IA dentro do composer: spark abre o menu das 3 ações; resultado ancorado acima. */
  copilot?: { connectionId: string; chatId: string; onUseSuggestion: (text: string) => void } | undefined;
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
  onScheduleFollowUp,
  aiPresence,
  copilot,
}: InboxComposerProps) {
  const attachInputRef = useRef<HTMLInputElement>(null);
  const [undo, setUndo] = useState<{ file: File; index: number } | null>(null);
  const chatKey = copilot ? `${copilot.connectionId}\n${copilot.chatId}` : '';
  const [copilotResult, setCopilotResult] = useState<{ key: string; data: AiCopilotResultDto } | null>(null);
  const [copilotBusy, setCopilotBusy] = useState<AiCopilotAction | null>(null);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [copilotMenuOpen, setCopilotMenuOpen] = useState(false);
  const copilotAbortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    copilotAbortRef.current?.abort();
    setCopilotResult(null);
    setCopilotBusy(null);
    setCopilotError(null);
    setCopilotMenuOpen(false);
  }, [chatKey]);
  useEffect(() => () => copilotAbortRef.current?.abort(), []);
  const runCopilotAction = async (action: AiCopilotAction) => {
    if (!copilot) return;
    copilotAbortRef.current?.abort();
    const controller = new AbortController();
    copilotAbortRef.current = controller;
    setCopilotMenuOpen(false);
    setCopilotBusy(action);
    setCopilotError(null);
    setCopilotResult(null);
    try {
      const data = await runCopilot(copilot.connectionId, copilot.chatId, action, action === 'rewrite' ? draft : undefined, controller.signal);
      if (!controller.signal.aborted) setCopilotResult({ key: chatKey, data });
    } catch (err) {
      if (!controller.signal.aborted && !(err instanceof DOMException && err.name === 'AbortError')) setCopilotError(errorMessage(err));
    } finally {
      if (!controller.signal.aborted) setCopilotBusy(null);
    }
  };
  const cancelCopilot = () => {
    copilotAbortRef.current?.abort();
    setCopilotBusy(null);
  };
  const undoTimerRef = useRef<number | undefined>(undefined);
  const [previewUrls, setPreviewUrls] = useState<Map<File, string>>(new Map());

  // URLs de objeto instantâneas p/ prévia de imagem/vídeo colada (sem ida ao servidor).
  // Recria o mapa a cada mudança de anexos e dispara re-render para a miniatura
  // aparecer no commit seguinte. Revoga o mapa recém-criado no cleanup (não o anterior),
  // assim o último conjunto de thumbnails nunca vaza nem é revogado prematuramente.
  // URL.createObjectURL pode não existir no ambiente de teste/jsdom — sem prévia, sem quebra.
  useEffect(() => {
    if (typeof URL.createObjectURL !== 'function') return;
    const next = new Map<File, string>();
    for (const file of attachments) {
      if (file.type.startsWith('image/') || file.type.startsWith('video/')) {
        next.set(file, URL.createObjectURL(file));
      }
    }
    setPreviewUrls(next);
    return () => {
      next.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [attachments]);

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
  const showAiPresence = Boolean(aiPresence) && draft.trim() === '' && attachments.length === 0 && !quotedReply;

  return (
    <div className="inbox-composer">
      <div className="inbox-composer-wrap">
        {copilotResult?.key === chatKey && (() => {
          const data = copilotResult.data;
          const isAnalysis = data.action === 'analyze';
          return (
            <div className="copilot-result-card" role="status">
              <div className="copilot-result-head">
                <Icon name="spark" size={14} aria-hidden="true" />
                <strong>{isAnalysis ? 'Análise da conversa' : 'Sugestão da IA'}</strong>
                <button type="button" className="button-quiet" aria-label="Descartar" onClick={() => setCopilotResult(null)}>
                  <Icon name="close" size={14} />
                </button>
              </div>
              <p className="copilot-text">{data.text}</p>
              {isAnalysis && (data.intent || data.sentiment || data.nextStep) && (
                <div className="copilot-analysis">
                  {data.intent && <span className="copilot-chip">{data.intent}</span>}
                  {data.sentiment && <span className="copilot-chip">{data.sentiment}</span>}
                  {data.nextStep && <p className="copilot-next">Próximo passo: {data.nextStep}</p>}
                </div>
              )}
              {!isAnalysis && (
                <div className="copilot-result-actions">
                  <button type="button" className="button button-primary button-compact" onClick={() => { copilot?.onUseSuggestion(data.text); setCopilotResult(null); }}>
                    Usar no rascunho
                  </button>
                  <button type="button" className="button button-secondary button-compact" onClick={() => setCopilotResult(null)}>
                    Descartar
                  </button>
                </div>
              )}
            </div>
          );
        })()}
        {copilotError && (
          <p className="copilot-error" role="alert">
            {copilotError}
            <button type="button" className="button-quiet" onClick={() => setCopilotError(null)}>Fechar</button>
          </p>
        )}
        {showAiPresence && aiPresence ? (
          <div className={`inbox-ai-presence${aiPresence.processing ? ' is-processing' : ''}`} role="status" aria-live="polite">
            <span className="inbox-ai-presence-icon" aria-hidden="true"><Icon name="spark" size={16} /></span>
            <span className="inbox-ai-presence-text">
              {aiPresence.processing ? 'IA respondendo' : 'IA aguardando nova mensagem'}
              {aiPresence.processing && (
                <span className="inbox-ai-typing" aria-hidden="true"><i /><i /><i /></span>
              )}
            </span>
            <button type="button" className="button button-secondary button-compact" onClick={aiPresence.onTakeOver}>
              Assumir conversa
            </button>
          </div>
        ) : (
          <>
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
            {attachments.map((file, idx) => {
              const isMedia = file.type.startsWith('image/') || file.type.startsWith('video/');
              const src = previewUrls.get(file);
              const isVideo = file.type.startsWith('video/');
              return (
                <li key={`${file.name}-${idx}`} className="inbox-attach-preview">
                  {isMedia && src && (
                    <>
                      {isVideo ? (
                        <video
                          src={src}
                          className="inbox-attach-thumb"
                          muted
                          playsInline
                          draggable="false"
                        />
                      ) : (
                        <img src={src} alt={file.name} className="inbox-attach-thumb" draggable="false" />
                      )}
                    </>
                  )}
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
              );
            })}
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
          <div className={`inbox-textarea-wrap${copilotBusy ? ' is-copilot-busy' : ''}`}>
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
              disabled={copilotBusy !== null}
              aria-busy={copilotBusy !== null}
              readOnly={copilotBusy !== null}
            placeholder={copilotBusy ? COPILOT_BUSY_LABEL[copilotBusy] : 'Mensagem…'}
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
            {copilot && copilotBusy && (
              <button
                type="button"
                className="inbox-attach inbox-copilot-cancel"
                onClick={cancelCopilot}
                aria-label="Cancelar geração da IA"
                title="Cancelar"
              >
                <Icon name="close" size={18} aria-hidden="true" />
              </button>
            )}
            {!copilotBusy && copilot && (
              <div className="copilot-anchor">
                <button
                  type="button"
                  className="inbox-attach inbox-copilot-spark"
                  onClick={() => setCopilotMenuOpen((open) => !open)}
                  aria-label="Copilot IA"
                  aria-haspopup="menu"
                  aria-expanded={copilotMenuOpen}
                  title="Copilot IA"
                >
                  <Icon name="spark" size={18} aria-hidden="true" />
                </button>
                {copilotMenuOpen && (
                  <div className="copilot-menu" role="menu" aria-label="Ações do Copilot IA">
                    {COPILOT_ACTIONS.map((item) => {
                      const disabled = item.needsDraft && draft.trim() === '';
                      return (
                        <button
                          key={item.action}
                          type="button"
                          role="menuitem"
                          className="copilot-menu-item"
                          disabled={disabled}
                          title={disabled ? 'Digite um texto para melhorar' : item.hint}
                          onClick={() => void runCopilotAction(item.action)}
                        >
                          <span className="copilot-menu-label">{item.label}</span>
                          <span className="copilot-menu-hint">{disabled ? 'Digite um texto primeiro' : item.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
          {onScheduleFollowUp && (
            <button
              type="button"
              className="inbox-attach"
              onClick={onScheduleFollowUp}
              aria-label="Agendar follow-up"
              title="Agendar follow-up"
            >
              <Icon name="timer" size={20} aria-hidden="true" />
            </button>
          )}
          <button
            className="button button-primary inbox-send"
            type="button"
            onClick={onSend}
            disabled={!canSend || copilotBusy !== null}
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
          </>
        )}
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
  prev.textareaRef === next.textareaRef &&
  prev.onScheduleFollowUp === next.onScheduleFollowUp &&
  prev.aiPresence?.processing === next.aiPresence?.processing &&
  prev.aiPresence?.onTakeOver === next.aiPresence?.onTakeOver &&
  prev.copilot?.connectionId === next.copilot?.connectionId &&
  prev.copilot?.chatId === next.copilot?.chatId &&
  prev.copilot?.onUseSuggestion === next.copilot?.onUseSuggestion,
);
