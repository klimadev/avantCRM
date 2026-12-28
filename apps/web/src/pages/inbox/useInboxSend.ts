import { useCallback, useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { InboxMessageDto, UnifiedConversationDto } from '@avantcrm/contracts';
import type { UserDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import type { ComposerQuotedReply } from '../../components/InboxComposer';
import { OUTBOX_PREFIX, writeStoredDraft, type OutboxItem, type StoredOutboxItem } from './inboxUtils';

/**
 * Envio otimista + outbox (extraído do InboxPage na rodada 8): persiste
 * metadados por conversa, entrega com destino fixo no item, retry de falha
 * e restauração do rascunho quando todas as tentativas falham e o compositor
 * ficou vazio. O hook é dono de outbox/sending/retrying; o InboxPage injeta
 * setters/refs vivos (mesma sincronização por efeito de refs de valor).
 */

export interface UseInboxSendDeps {
  draft: string;
  setDraft: (value: string) => void;
  attachments: File[];
  setAttachments: (value: File[]) => void;
  quotedReply: ComposerQuotedReply | null;
  setQuotedReply: (value: ComposerQuotedReply | null) => void;
  user: UserDto | null;
  setMessages: React.Dispatch<React.SetStateAction<InboxMessageDto[]>>;
  setVisibleFrom: React.Dispatch<React.SetStateAction<number>>;
  setSendError: (error: string | null) => void;
  setLiveAnnouncement: (value: string) => void;
  msgCacheRef: RefObject<Map<string, InboxMessageDto[]>>;
  chatIdRef: RefObject<string | null>;
  activeConnRef: RefObject<string | null>;
  selectedChatRef: RefObject<UnifiedConversationDto | null>;
  stickToBottomRef: MutableRefObject<boolean>;
  filesByChatRef: MutableRefObject<Map<string, File[]>>;
  composerEmptyRef: RefObject<boolean>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onMessageSent?: () => void;
}

export function useInboxSend(deps: UseInboxSendDeps) {
  const {
    draft, setDraft, attachments, setAttachments, quotedReply, setQuotedReply,
    user, setMessages, setVisibleFrom, setSendError, setLiveAnnouncement,
    msgCacheRef, chatIdRef, activeConnRef, selectedChatRef,
    stickToBottomRef, filesByChatRef, composerEmptyRef, textareaRef,
    onMessageSent,
  } = deps;

  const [outbox, setOutbox] = useState<Map<string, OutboxItem>>(new Map());
  const [sending, setSending] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const outboxRef = useRef<Map<string, OutboxItem>>(new Map());
  const sendingRef = useRef<boolean>(false);
  useEffect(() => {
    outboxRef.current = outbox;
    sendingRef.current = sending;
  }, [outbox, sending]);

  // INBOX-207: persiste metadados do outbox por conversa (sem bytes do File).
  const persistOutbox = useCallback((cacheKey: string, items: OutboxItem[]) => {
  try {
    const stored: StoredOutboxItem[] = items.map((item) => ({
      tempId: item.tempId,
      text: item.text,
      kind: item.attachments.length > 0 ? 'media' : 'text',
      ...(item.attachments[0] ? { fileName: item.attachments[0].name } : {}),
      quotedReply: item.quotedReply,
      timestamp: Date.now(),
      chatId: cacheKey,
      connectionId: item.connectionId ?? '',
      chatName: item.chatName ?? '',
    }));
    if (stored.length === 0) sessionStorage.removeItem(OUTBOX_PREFIX + cacheKey);
    else sessionStorage.setItem(OUTBOX_PREFIX + cacheKey, JSON.stringify(stored));
    } catch {
      // sessionStorage indisponível: outbox fica em memória
    }
  }, []);

  // INBOX-210: destino fixo no item — concluir marca a thread de origem mesmo
  // com outra conversa aberta; aria-live anuncia início/resultado.
  const deliverOutboxItem = useCallback(async (item: OutboxItem) => {
    const chatId = item.chatId ?? chatIdRef.current ?? undefined;
    const connectionId = item.connectionId ?? selectedChatRef.current?.connectionId ?? activeConnRef.current ?? undefined;
    if (!chatId || !connectionId) throw new Error('Conexão da conversa não encontrada.');
    const file = item.attachments[0];
    const baseUrl = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(chatId)}`;
    let created: InboxMessageDto;
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      if (item.text) formData.append('caption', item.text);
      if (item.quotedReply) formData.append('replyToId', item.quotedReply.messageId);
      created = await apiRequest<InboxMessageDto>(`${baseUrl}/media`, { method: 'POST', body: formData });
    } else {
      created = await apiRequest<InboxMessageDto>(`${baseUrl}/messages`, {
        method: 'POST',
        body: { text: item.text, replyToId: item.quotedReply?.messageId },
      });
    }
    setOutbox((prev) => {
      const next = new Map(prev);
      next.delete(item.tempId);
      return next;
    });
    // INBOX-214: servidor confirmou a criação — inicia burst de polling para
    // reconciliar sent → delivered o mais rápido possível.
    onMessageSent?.();
    const itemKey = `${connectionId ?? ''}|${chatId}`;
    persistOutbox(itemKey, [...outboxRef.current.values()].filter((i) => i.chatId === chatId && i.tempId !== item.tempId));
    // INBOX-210/197: troca a otimista pela real JÁ na posição ordenada pelo
    // timestamp do servidor e deduplicando por id — o poll pode ter inserido
    // a real antes da resposta; sem isto a bolha duplicava/pulava de lugar.
    const applyCreated = (list: InboxMessageDto[]) => {
      const withoutTemp = list.filter((m) => m.id !== item.tempId && m.id !== created.id);
      const next = [...withoutTemp, created].sort((a, b) => a.timestamp - b.timestamp);
      return next;
    };
    const cached = msgCacheRef.current.get(itemKey);
    if (cached) msgCacheRef.current.set(itemKey, applyCreated(cached));
    const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
    const isActive = chatIdRef.current === chatId && effectiveConn === connectionId;
    if (isActive) {
      stickToBottomRef.current = true;
      setMessages((prev) => applyCreated(prev));
    }

    if (!isActive) {
      setLiveAnnouncement(`Mensagem enviada para ${item.chatName ?? 'conversa'}`);
    }
  }, [persistOutbox, onMessageSent]);

  const handleRetry = useCallback(async (messageId: string) => {
    const item = outboxRef.current.get(messageId);
    if (!item || retryingId === messageId) return;
    setRetryingId(messageId);
    setSendError(null);
    const markStatus = (list: InboxMessageDto[], status: NonNullable<InboxMessageDto['status']>) =>
      list.map((m) => (m.id === messageId ? { ...m, status } : m));
    const targetConnectionId = item.connectionId ?? activeConnRef.current ?? null;
    const targetChatKey = `${targetConnectionId ?? ''}|${item.chatId ?? chatIdRef.current ?? ''}`;
    const applyStatus = (status: NonNullable<InboxMessageDto['status']>) => {
      const isActive = chatIdRef.current === item.chatId && (activeConnRef.current ?? selectedChatRef.current?.connectionId) === targetConnectionId;
      if (isActive) setMessages((prev) => markStatus(prev, status));
      const cached = msgCacheRef.current.get(targetChatKey);
      if (cached) msgCacheRef.current.set(targetChatKey, markStatus(cached, status));
    };
    applyStatus('pending');
    try {
      await deliverOutboxItem(item);
      setLiveAnnouncement('Mensagem enviada');
      textareaRef.current?.focus();
    } catch (error) {
      applyStatus('failed');
      setSendError(errorMessage(error));
    } finally {
      setRetryingId(null);
    }
  }, [deliverOutboxItem, retryingId]);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    const origin = selectedChatRef.current;
    if ((!text && attachments.length === 0) || !origin) return;
    const originKey = `${origin.connectionId ?? ''}|${origin.chatId}`;
    const now = Date.now();
    // Anti-topo: a otimista recebe timestamp DEPOIS da última mensagem já
    // carregada (o relógio do servidor pode estar à frente/atrás do local —
    // sem isso ela ordenava no meio da thread ou no topo).
    const lastTs = msgCacheRef.current.get(originKey)?.reduce((max, m) => Math.max(max, m.timestamp), 0) ?? 0;
    const baseTs = Math.max(now, lastTs + 1);
    // Foto/vídeo com legenda vão em UMA mensagem de mídia por arquivo (o texto
    // fica como legenda do primeiro), nunca texto separado seguido da foto.
    // Vários anexos geram uma mensagem de mídia cada — nenhum é descartado.
    // Sem anexo, é mensagem de texto.
    const items: OutboxItem[] = attachments.length > 0
      ? attachments.map((file, index) => ({
          tempId: `temp-${now}-${index}`,
          text: index === 0 ? text : '',
          attachments: [file],
          quotedReply: index === 0 ? quotedReply : null,
          chatId: origin.chatId,
          connectionId: origin.connectionId,
          chatName: origin.displayName,
        }))
      : text
        ? [{ tempId: `temp-${now}`, text, attachments: [], quotedReply, chatId: origin.chatId, connectionId: origin.connectionId, chatName: origin.displayName }]
        : [];
    const optimistic: InboxMessageDto[] = items.map((item, index) => ({
      id: item.tempId,
      instance: origin.instanceName,
      chatId: origin.chatId,
      sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
      fromMe: true,
      type: item.attachments.length > 0 ? 'media' : 'text',
      text: item.text || item.attachments[0]?.name || '',
      timestamp: baseTs + index,
      status: 'pending',
      ...(item.quotedReply ? {
        replyTo: {
          id: item.quotedReply.messageId,
          ...(item.quotedReply.text ? { text: item.quotedReply.text } : {}),
        },
      } : {}),
    }));
    setOutbox((prev) => {
      const next = new Map(prev);
      items.forEach((item) => next.set(item.tempId, item));
      return next;
    });
    persistOutbox(originKey, items);
    const withOptimistic = (list: InboxMessageDto[]) => [...list, ...optimistic].sort((a, b) => a.timestamp - b.timestamp);
    // Force a janela pro fim: sem isto, thread >300 rendia a fatia antiga e
    // a otimista (no fim) ficava invisível/atrasada no topo da lista renderizada.
    setVisibleFrom(Number.MAX_SAFE_INTEGER);
    setMessages(withOptimistic);
    stickToBottomRef.current = true;
    msgCacheRef.current.set(originKey, withOptimistic(msgCacheRef.current.get(originKey) ?? []));
    stickToBottomRef.current = true;
    // INBOX-199: guarda o rascunho antes de limpar; se todas as tentativas falharem e o
    // compositor ficou vazio, restaura rascunho/anexos/citação sem sobrescrever texto novo do usuário.
    const sendSnapshot = { draft, attachments: [...attachments], quotedReply };
    setDraft('');
    setAttachments([]);
    filesByChatRef.current.delete(originKey);
    setQuotedReply(null);
    writeStoredDraft(originKey, { text: '', quoted: null });
    setSendError(null);
    setSending(true);
    sendingRef.current = true;
    // INBOX-210: anuncia o voo para a conversa de origem
    setLiveAnnouncement(`Enviando para ${origin.displayName}…`);
    let allFailed = true;
    for (const item of items) {
      try {
        await deliverOutboxItem(item);
        allFailed = false;
      } catch (error) {
        const markFailed = (list: InboxMessageDto[]) =>
          list.map((m) => (m.id === item.tempId ? { ...m, status: 'failed' as const } : m));
        const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
        const isActive = chatIdRef.current === origin.chatId && effectiveConn === origin.connectionId;
        if (isActive) setMessages(markFailed);
        const cachedNow = msgCacheRef.current.get(originKey);
        if (cachedNow) msgCacheRef.current.set(originKey, markFailed(cachedNow));
        if (isActive) setSendError(errorMessage(error));
      }
    }
    setSending(false);
    sendingRef.current = false;
    if (!allFailed) {
      const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
      if (chatIdRef.current === origin.chatId && effectiveConn === origin.connectionId) setLiveAnnouncement('Mensagem enviada');
    }
    textareaRef.current?.focus();
    const effectiveConn = activeConnRef.current ?? selectedChatRef.current?.connectionId;
    const isActive = chatIdRef.current === origin.chatId && effectiveConn === origin.connectionId;
    if (allFailed && composerEmptyRef.current && isActive) {
      setDraft(sendSnapshot.draft);
      setAttachments(sendSnapshot.attachments);
      filesByChatRef.current.set(originKey, sendSnapshot.attachments);
      setQuotedReply(sendSnapshot.quotedReply);
    }
  }, [draft, attachments, quotedReply, user, deliverOutboxItem, persistOutbox]);

  return { outbox, sending, retryingId, setOutbox, handleSend, handleRetry };
}
