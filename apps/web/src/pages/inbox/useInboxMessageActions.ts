import { useCallback, useState, type RefObject } from 'react';
import type { InboxMessageDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { putCachedMessages } from '../../lib/inbox-cache';
import type { ComposerQuotedReply } from '../../components/InboxComposer';

/**
 * Ações de mensagem (extraído do InboxPage na rodada 11): editar, apagar
 * (com confirmação na página) e responder/citar. Aplicação otimista no cache
 * da sessão + persistência local; anúncio via aria-live. Dono dos estados
 * editing/editText/deleting/confirmDelete.
 */

export interface UseInboxMessageActionsDeps {
  sortedMessages: InboxMessageDto[];
  setMessages: React.Dispatch<React.SetStateAction<InboxMessageDto[]>>;
  setSendError: (error: string | null) => void;
  setLiveAnnouncement: (value: string) => void;
  setQuotedReply: (value: ComposerQuotedReply | null) => void;
  msgCacheRef: RefObject<Map<string, InboxMessageDto[]>>;
  chatKeyRef: RefObject<string | null>;
  selectedChatRef: RefObject<{ connectionId?: string } | null>;
  activeConnRef: RefObject<string | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
}

export function useInboxMessageActions(deps: UseInboxMessageActionsDeps) {
  const {
    sortedMessages, setMessages, setSendError, setLiveAnnouncement, setQuotedReply,
    msgCacheRef, chatKeyRef, selectedChatRef, activeConnRef, textareaRef,
  } = deps;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleStartEdit = useCallback((id: string) => {
    const current = msgCacheRef.current.get(chatKeyRef.current ?? '') ?? [];
    const found = current.find((m) => m.id === id) ?? sortedMessages.find((m) => m.id === id);
    if (!found) return;
    setEditingId(id);
    setEditText(found.text ?? '');
  }, [sortedMessages]);

  const handleCancelEdit = useCallback(() => {
    setEditingId(null);
    setEditText('');
  }, []);

  const handleSaveEdit = useCallback(async (id: string) => {
    const text = editText.trim();
    const chat = selectedChatRef.current;
    const connectionId = chat?.connectionId ?? activeConnRef.current;
    if (!text || !connectionId) return;
    const previous = msgCacheRef.current.get(chatKeyRef.current ?? '');
    const applyLocal = (list: InboxMessageDto[]) => list.map((m) => (m.id === id ? { ...m, text } : m));
    if (previous) msgCacheRef.current.set(chatKeyRef.current ?? '', applyLocal(previous));
    setMessages((prev) => applyLocal(prev));
    setEditingId(null);
    try {
      const updated = await apiRequest<InboxMessageDto>(`/api/inbox/connections/${encodeURIComponent(connectionId)}/messages/${encodeURIComponent(id)}/edit`, { method: 'POST', body: { text } });
      const applyUpdated = (list: InboxMessageDto[]) => list.map((m) => (m.id === id ? updated : m));
      const key = chatKeyRef.current ?? '';
      const cachedNow = msgCacheRef.current.get(key);
      if (cachedNow) {
        msgCacheRef.current.set(key, applyUpdated(cachedNow));
        putCachedMessages(key, applyUpdated(cachedNow));
      }
      setMessages((prev) => applyUpdated(prev));
      setLiveAnnouncement('Mensagem editada');
      textareaRef.current?.focus();
    } catch (error) {
      setSendError(errorMessage(error));
      setLiveAnnouncement('Não foi possível editar a mensagem');
    }
  }, [editText]);

  const handleDeleteMessage = useCallback(async (id: string) => {
    const chat = selectedChatRef.current;
    const connectionId = chat?.connectionId ?? activeConnRef.current;
    if (!connectionId) return;
    setDeletingId(id);
    try {
      const updated = await apiRequest<InboxMessageDto>(`/api/inbox/connections/${encodeURIComponent(connectionId)}/messages/${encodeURIComponent(id)}/delete`, { method: 'POST' });
      const applyRevoked = (list: InboxMessageDto[]): InboxMessageDto[] =>
        list.map((m) => (m.id === id ? { ...m, revoked: true, ...(updated.text !== undefined ? { text: updated.text } : {}) } : m));
      const key = chatKeyRef.current ?? '';
      const cachedNow = msgCacheRef.current.get(key);
      if (cachedNow) {
        msgCacheRef.current.set(key, applyRevoked(cachedNow));
        putCachedMessages(key, applyRevoked(cachedNow));
      }
      setMessages((prev) => applyRevoked(prev));
      setConfirmDeleteId(null);
      setLiveAnnouncement('Mensagem apagada para todos');
    } catch (error) {
      setSendError(errorMessage(error));
      setLiveAnnouncement('Não foi possível apagar a mensagem');
    } finally {
      setDeletingId(null);
    }
  }, []);

  const handleReplyTo = useCallback((message: InboxMessageDto) => {
    setQuotedReply({
      messageId: message.id,
      senderName: message.fromMe ? 'Você' : message.sender?.name ?? null,
      text: message.text ?? null,
      ...(message.media?.kind ? { mediaKind: message.media.kind } : {}),
    });
    textareaRef.current?.focus();
  }, []);

  return { editingId, setEditingId, editText, setEditText, deletingId, confirmDeleteId, setConfirmDeleteId, handleStartEdit, handleCancelEdit, handleSaveEdit, handleDeleteMessage, handleReplyTo };
}
