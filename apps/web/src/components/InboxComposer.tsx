import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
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
    <div className="border border-border rounded-lg p-3 bg-card">
      <div className="flex flex-col gap-3">
        {copilotResult?.key === chatKey && (() => {
          const data = copilotResult.data;
          const isAnalysis = data.action === 'analyze';
          return (
            <div className="border border-border rounded-lg p-3 bg-muted/50" role="status">
              <div className="flex items-center justify-between gap-2 mb-2">
                <Icon name="spark" size={14} aria-hidden="true" />
                <strong>{isAnalysis ? 'Análise da conversa' : 'Sugestão da IA'}</strong>
                <Button type="button" variant="ghost" aria-label="Descartar" onClick={() => setCopilotResult(null)}>
                  <Icon name="close" size={14} />
                </Button>
              </div>
              <p className="text-sm text-ink-900">{data.text}</p>
              {isAnalysis && (data.intent || data.sentiment || data.nextStep) && (
                <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                  {data.intent && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border text-xs">{data.intent}</span>}
                  {data.sentiment && <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border text-xs">{data.sentiment}</span>}
                  {data.nextStep && <p className="text-xs text-muted-foreground">Próximo passo: {data.nextStep}</p>}
                </div>
              )}
              {!isAnalysis && (
                <div className="flex items-center gap-2 mt-3">
                  <Button type="button" size="sm" onClick={() => { copilot?.onUseSuggestion(data.text); setCopilotResult(null); }}>
                    Usar no rascunho
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => setCopilotResult(null)}>
                    Descartar
                  </Button>
                </div>
              )}
            </div>
          );
        })()}
        {copilotError && (
          <p className="text-destructive text-xs font-medium flex items-center gap-2" role="alert">
            {copilotError}
            <Button type="button" variant="ghost" onClick={() => setCopilotError(null)}>Fechar</Button>
          </p>
        )}
        {showAiPresence && aiPresence ? (
          <div className={`flex items-center gap-2 px-3 py-2 bg-muted rounded-lg text-xs${aiPresence.processing ? ' opacity-75' : ''}`} role="status" aria-live="polite">
            <span className="h-4 w-4" aria-hidden="true"><Icon name="spark" size={16} /></span>
            <span className="text-xs font-medium text-ink-900">
              {aiPresence.processing ? 'IA respondendo' : 'IA aguardando nova mensagem'}
              {aiPresence.processing && (
                <span className="flex gap-1" aria-hidden="true"><i /><i /><i /></span>
              )}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={aiPresence.onTakeOver}>
              Assumir conversa
            </Button>
          </div>
        ) : (
          <>
        {attachWarning && (
          <p className="text-destructive text-xs font-medium flex items-center gap-2" role="alert">
            {attachWarning}
            <Button type="button" variant="ghost" onClick={onDismissAttachWarning} aria-label="Dispensar aviso de anexo">
              Dispensar
            </Button>
          </p>
        )}
        <div className="mt-2" aria-hidden={!quotedReply || undefined}>
          {quotedReply && (
            <div className="border-l-2 border-primary pl-3 py-1 bg-primary/5 rounded-lg">
              <strong>{quotedReply.senderName ?? 'Mensagem'}</strong>
              <span>{quotedReply.text ?? quotedLabel}</span>
              <Button
                variant="ghost"
                className="text-muted-foreground hover:text-destructive transition-colors"
                type="button"
                onClick={onClearQuotedReply}
                aria-label="Remover citação"
              >
                <Icon name="close" size={14} />
              </Button>
            </div>
          )}
        </div>
        {attachments.length > 0 && (
          <ul className="flex flex-col gap-1 mt-2" aria-label="Anexos">
            {attachments.map((file, idx) => {
              const isMedia = file.type.startsWith('image/') || file.type.startsWith('video/');
              const src = previewUrls.get(file);
              const isVideo = file.type.startsWith('video/');
              return (
                <li key={`${file.name}-${idx}`} className="flex items-center gap-2 px-3 py-2 border border-border rounded-lg bg-muted/50">
                  {isMedia && src && (
                    <>
                      {isVideo ? (
                        <video
                          src={src}
                          className="h-12 w-12 object-cover rounded-lg"
                          muted
                          playsInline
                          draggable="false"
                        />
                      ) : (
                        <img src={src} alt={file.name} className="h-12 w-12 object-cover rounded-lg" draggable="false" />
                      )}
                    </>
                  )}
                  <span>{file.name}</span>
                  <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    className="ml-auto text-muted-foreground hover:text-destructive transition-colors"
                    onClick={() => handleRemove(idx)}
                    disabled={sending}
                    aria-label={`Remover anexo ${file.name}`}
                  >
                    <Icon name="close" size={14} />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {undo && (
          <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-lg text-xs" role="status">
            <span>Anexo removido: {undo.file.name}</span>
            <Button type="button" variant="ghost" className="text-muted-foreground hover:text-primary transition-colors" onClick={handleUndo} aria-label={`Desfazer remoção de ${undo.file.name}`}>
              Desfazer
            </Button>
          </div>
        )}
        <div className="flex items-end gap-2">

          <input
            ref={attachInputRef}
            type="file"
            className="sr-only"
            accept="image/*,video/*,audio/*,application/pdf"
            onChange={handleFileChange}
            aria-label="Anexar arquivo"
          />
          <button
            type="button"
            className="inline-flex shrink-0 items-center justify-center h-9 w-9 rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary transition-colors cursor-pointer"
            onClick={() => attachInputRef.current?.click()}
            disabled={copilotBusy !== null}
            aria-label="Anexar arquivo"
            title="Anexar arquivo"
          >
            <Icon name="paperclip" size={18} aria-hidden="true" />
          </button>
          <div className={`relative flex-1 min-w-0${copilotBusy ? ' opacity-50 pointer-events-none' : ''}`}>
            <label htmlFor="inbox-textarea" className="sr-only">Mensagem</label>
            <Textarea
              id="inbox-textarea"
              ref={textareaRef}
              name="message"
              lang="pt-BR"
              spellCheck={true}
              autoComplete="off"
              className="w-full min-h-[38px] max-h-[130px] resize-none pr-11 py-2"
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
              aria-describedby={sendDisabledReason ? 'composer-send-reason' : undefined}
              aria-label="Mensagem"
            />
            {copilot && copilotBusy && (
              <button
                type="button"
                className="absolute bottom-1.5 right-1.5 inline-flex items-center justify-center h-7 w-7 rounded-full border border-border bg-background text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                onClick={cancelCopilot}
                aria-label="Cancelar geração da IA"
                title="Cancelar"
              >
                <Icon name="close" size={16} aria-hidden="true" />
              </button>
            )}
            {!copilotBusy && copilot && (
              <div className="absolute bottom-1.5 right-1.5">
                <button
                  type="button"
                  className="inline-flex items-center justify-center h-7 w-7 rounded-full border border-border bg-background text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                  onClick={() => setCopilotMenuOpen((open) => !open)}
                  aria-label="Copilot IA"
                  aria-haspopup="menu"
                  aria-expanded={copilotMenuOpen}
                  title="Copilot IA"
                >
                  <Icon name="spark" size={16} aria-hidden="true" />
                </button>
                {copilotMenuOpen && (
                  <div className="absolute bottom-10 right-2 w-48 bg-popover border border-border rounded-md shadow-lg p-1 z-50" role="menu" aria-label="Ações do Copilot IA">
                    {COPILOT_ACTIONS.map((item) => {
                      const disabled = item.needsDraft && draft.trim() === '';
                      return (
                        <button
                          key={item.action}
                          type="button"
                          role="menuitem"
                          className={`flex w-full items-center gap-2 px-3 py-2 text-sm text-left hover:bg-accent transition-colors${disabled ? ' opacity-50 cursor-not-allowed' : ''}`}
                          disabled={disabled}
                          title={disabled ? 'Digite um texto para melhorar' : item.hint}
                          onClick={() => void runCopilotAction(item.action)}
                        >
                          <span className="font-medium text-ink-900">{item.label}</span>
                          <span className="text-xs text-muted-foreground">{disabled ? 'Digite um texto primeiro' : item.hint}</span>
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
              className="inline-flex items-center justify-center h-8 w-8 rounded-full border border-border text-muted-foreground hover:bg-muted hover:text-primary transition-colors"
              onClick={onScheduleFollowUp}
              aria-label="Agendar follow-up"
              title="Agendar follow-up"
            >
              <Icon name="timer" size={20} aria-hidden="true" />
            </button>
          )}
          <Button
            className="inline-flex items-center justify-center px-4 py-2 rounded-md border border-transparent bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            type="button"
            onClick={onSend}
            disabled={!canSend || copilotBusy !== null}
            aria-label="Enviar mensagem"
            aria-describedby={sendDisabledReason ? ' composer-send-reason ' : undefined}
          >
            <Icon name="arrow-right" size={18} aria-hidden="true" />
          </Button>
          {sendDisabledReason && (
            <span id="composer-send-reason" className="sr-only">{sendDisabledReason}</span>
          )}
        </div>
        {charCountWarn && (
          <div className="text-xs text-muted-foreground" role="status" aria-label={charLabel}>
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
