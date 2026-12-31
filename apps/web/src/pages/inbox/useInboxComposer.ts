import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { ComposerQuotedReply } from '../../components/InboxComposer';
import type { LightboxMedia } from '../../components/MessageBubble';
import { formatFileSize } from '../../lib/format';
import { writeStoredDraft } from './inboxUtils';

/**
 * Composer + lightbox do inbox (extraído do InboxPage na rodada 13): digitação
 * com rascunho persistido, anexos validados (tipo/tamanho/teto 5) por conversa,
 * citação e ampliação de mídia com restauração de foco. Os estados
 * draft/attachments/quotedReply seguem na página (envio/seleção os consomem).
 */

export interface UseInboxComposerDeps {
  draft: string;
  setDraft: (value: string) => void;
  attachments: File[];
  setAttachments: React.Dispatch<React.SetStateAction<File[]>>;
  quotedReply: ComposerQuotedReply | null;
  setQuotedReply: (value: ComposerQuotedReply | null) => void;
  handleSend: () => Promise<void>;
  setLiveAnnouncement: (value: string) => void;
  chatKeyRef: RefObject<string | null>;
  filesByChatRef: MutableRefObject<Map<string, File[]>>;
}

export function useInboxComposer(deps: UseInboxComposerDeps) {
  const {
    draft, setDraft, attachments, setAttachments, quotedReply, setQuotedReply,
    handleSend, setLiveAnnouncement, chatKeyRef, filesByChatRef,
  } = deps;

  const [attachWarning, setAttachWarning] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<LightboxMedia | null>(null);
  const [lightboxError, setLightboxError] = useState<boolean>(false);
  const [lightboxKey, setLightboxKey] = useState(0);
  const lightboxTriggerRef = useRef<HTMLElement | null>(null);
  const lightboxCloseRef = useRef<HTMLButtonElement>(null);

  // INBOX-174: handlers estáveis (useCallback) para o memo do composer/dialogo.
  const handleTextChange = useCallback((value: string) => {
    setDraft(value);
    const id = chatKeyRef.current;
    if (id) writeStoredDraft(id, { text: value, quoted: quotedReply, attachmentNames: attachments.map((f) => f.name) });
  }, [quotedReply, attachments]);

  const handleComposerKeyDown = useCallback((event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  }, [handleSend]);

  const handleFiles = useCallback((files: File[]) => {
    if (files.length === 0) return;
    // INBOX-114/208: valida tipo/tamanho antes da bolha otimista
    const valid: File[] = [];
    let warning: string | null = null;
    const MAX_BYTES = 16 * 1024 * 1024;
    for (const f of files) {
      if (f.size > MAX_BYTES) {
        warning = `Arquivo maior que ${formatFileSize(MAX_BYTES)}: ${f.name}`;
        continue;
      }
      const okType = f.type.startsWith('image/') || f.type.startsWith('video/') || f.type.startsWith('audio/') || f.type === 'application/pdf';
      if (!okType) {
        warning = `Tipo não suportado: ${f.name}`;
        continue;
      }
      valid.push(f);
    }
    if (warning) setAttachWarning(warning);
    setAttachments((prev) => {
      const room = Math.max(0, 5 - prev.length);
      if (valid.length > room) setAttachWarning('Máximo de 5 anexos por mensagem');
      const accepted = valid.slice(0, room);
      const next = [...prev, ...accepted];
      const id = chatKeyRef.current;
      if (id) {
        filesByChatRef.current.set(id, next);
        writeStoredDraft(id, { text: draft, quoted: quotedReply, attachmentNames: next.map((f) => f.name) });
      }
      if (accepted.length > 0) setLiveAnnouncement(accepted.map((f) => `Anexo ${f.name} adicionado`).join('. '));
      return next;
    });
  }, [draft, quotedReply]);

  const removeAttachment = useCallback((index: number) => {
    setAttachments((prev) => {
      const removed = prev[index];
      const next = prev.filter((_, i) => i !== index);
      const id = chatKeyRef.current;
      if (id) {
        filesByChatRef.current.set(id, next);
        writeStoredDraft(id, { text: draft, quoted: quotedReply, attachmentNames: next.map((f) => f.name) });
      }
      if (removed) setLiveAnnouncement(`Anexo removido`);
      return next;
    });
  }, [draft, quotedReply]);

  const restoreAttachment = useCallback((file: File, index: number) => {
    setAttachments((prev) => {
      if (prev.length >= 5) return prev;
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, file);
      const id = chatKeyRef.current;
      if (id) {
        filesByChatRef.current.set(id, next);
        writeStoredDraft(id, { text: draft, quoted: quotedReply, attachmentNames: next.map((f) => f.name) });
      }
      setLiveAnnouncement(`Anexo restaurado: ${file.name}`);
      return next;
    });
  }, [draft, quotedReply]);

  const clearQuotedReply = useCallback(() => {
    setQuotedReply(null);
    const id = chatKeyRef.current;
    if (id) writeStoredDraft(id, { text: draft, quoted: null, attachmentNames: attachments.map((f) => f.name) });
    setLiveAnnouncement('Citação removida');
  }, [draft, attachments]);

  const dismissAttachWarning = useCallback(() => setAttachWarning(null), []);
  const handleSendStable = useCallback(() => {
    void handleSend();
  }, [handleSend]);

  // INBOX-154/168: lightbox simples com restauração de foco à bolha de origem.
  const handleZoom = useCallback((media: LightboxMedia, trigger: HTMLElement) => {
    lightboxTriggerRef.current = trigger;
    setLightboxError(false);
    setLightbox(media);
  }, []);

  const retryLightbox = useCallback(() => {
    setLightboxError(false);
    setLightboxKey((k) => k + 1);
  }, []);

  const closeLightbox = useCallback(() => {
    setLightbox(null);
    setLightboxError(false);
    lightboxTriggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    lightboxCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLightbox();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox, closeLightbox]);

  return { attachWarning, setAttachWarning, lightbox, lightboxError, setLightboxError, lightboxKey, retryLightbox, lightboxCloseRef, handleTextChange, handleComposerKeyDown, handleFiles, removeAttachment, restoreAttachment, clearQuotedReply, dismissAttachWarning, handleSendStable, handleZoom, closeLightbox };
}
