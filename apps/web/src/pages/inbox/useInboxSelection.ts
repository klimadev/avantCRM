import { useCallback, useEffect, useState, type MutableRefObject, type RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import { getCachedMessages } from '../../lib/inbox-cache';
import type { ComposerQuotedReply } from '../../components/InboxComposer';
import type { InboxMessageDto, UnifiedConversationDto, UserDto } from '@avantcrm/contracts';
import { readStoredDraft, readStoredOutbox, type OutboxItem } from './inboxUtils';

/**
 * Seleção de conversa do inbox (extraída do InboxPage na rodada 9): dono de
 * selectedChat; ao selecionar, restaura cache/draft/outbox, busca avatar
 * preguiçoso e promove push no mobile. Trocar o canal preserva o chatId na
 * URL para o deep-link resolver a mesma conversa na nova conexão.
 */

export interface UseInboxSelectionDeps {
  user: UserDto | null;
  activeConnectionId: string | null;
  searchQuery: string;
  setChats: React.Dispatch<React.SetStateAction<UnifiedConversationDto[]>>;
  setMessages: React.Dispatch<React.SetStateAction<InboxMessageDto[]>>;
  setLoadingMessages: (value: boolean) => void;
  setDraft: (value: string) => void;
  setAttachments: (value: File[]) => void;
  setQuotedReply: (value: ComposerQuotedReply | null) => void;
  setVisibleFrom: React.Dispatch<React.SetStateAction<number>>;
  setEditingId: (value: string | null) => void;
  setEditText: (value: string) => void;
  setConfirmDeleteId: (value: string | null) => void;
  setSendError: (value: string | null) => void;
  setIsNewIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setContactPanelOpen: (value: boolean) => void;
  setOutbox: React.Dispatch<React.SetStateAction<Map<string, OutboxItem>>>;
  msgCacheRef: RefObject<Map<string, InboxMessageDto[]>>;
  chatKeyRef: MutableRefObject<string | null>;
  filesByChatRef: MutableRefObject<Map<string, File[]>>;
  readMarkedRef: MutableRefObject<Set<string>>;
  stickToBottomRef: MutableRefObject<boolean>;
  prevMsgIdsRef: MutableRefObject<Set<string>>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  selectedChatRef: MutableRefObject<UnifiedConversationDto | null>;
}

export function useInboxSelection(deps: UseInboxSelectionDeps) {
  const {
    user, activeConnectionId, searchQuery, setChats, setMessages, setLoadingMessages,
    setDraft, setAttachments, setQuotedReply, setVisibleFrom, setEditingId, setEditText,
    setConfirmDeleteId, setSendError, setIsNewIds, setContactPanelOpen, setOutbox,
    msgCacheRef, chatKeyRef, filesByChatRef, readMarkedRef, stickToBottomRef,
    prevMsgIdsRef, textareaRef, selectedChatRef,
  } = deps;

  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedChat, setSelectedChat] = useState<UnifiedConversationDto | null>(null);
  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  const selectChat = useCallback((chat: UnifiedConversationDto) => {
    // Rodada 9: clique é a fonte da verdade — canal+conversa vão p/ URL já aqui,
    // senão o deep-link (URL velha) reverte a seleção no mesmo tick.
    {
      const next = new URLSearchParams(searchParams);
      next.set('chat', chat.chatId);
      next.set('canal', chat.connectionId ?? 'all');
      if (searchQuery) next.set('busca', searchQuery);
      setSearchParams(next, { replace: true });
    }
    setSelectedChat(chat);
    setContactPanelOpen(false);
    // Foto preguiçosa: se o gate ainda não tem portrait, busca uma vez e
    // atualiza a conversa selecionada (a lista pega na próxima sincronização).
    if (!chat.avatarUrl && !chat.isGroup) {
      void apiRequest<{ avatarUrl: string | null }>(
        `/api/inbox/connections/${encodeURIComponent(chat.connectionId)}/chats/${encodeURIComponent(chat.chatId)}/picture`,
      )
        .then((data) => {
          if (data.avatarUrl) {
            setSelectedChat((prev) => (prev && prev.chatId === chat.chatId ? { ...prev, avatarUrl: data.avatarUrl! } : prev));
            setChats((prev) => prev.map((c) => (c.chatId === chat.chatId ? { ...c, avatarUrl: data.avatarUrl! } : c)));
          }
        })
        .catch(() => undefined);
    }
    // INBOX-197: volta à conversa cacheada sem skeleton; o fetch reconcilia em segundo plano
    const chatCacheKey = `${chat.connectionId ?? ''}|${chat.chatId}`;
    chatKeyRef.current = chatCacheKey;
    const cached = msgCacheRef.current.get(chatCacheKey);
    setVisibleFrom(0);
    setEditingId(null);
    setEditText('');
    setConfirmDeleteId(null);
    if (cached && cached.length > 0) {
      setMessages(cached);
      setLoadingMessages(false);
    } else {
      setMessages([]);
      setLoadingMessages(true);
      void getCachedMessages(chatCacheKey)
        .then((local) => {
          if (!local || chatKeyRef.current !== chatCacheKey) return;
          msgCacheRef.current.set(chatCacheKey, local);
          setMessages((prev) => (prev.length > 0 ? prev : local));
          setLoadingMessages(false);
          stickToBottomRef.current = true;
        })
        .catch(() => undefined);
    }
    setSendError(null);
    readMarkedRef.current.clear();
    stickToBottomRef.current = true;
    prevMsgIdsRef.current = new Set();
    setIsNewIds(new Set());
    // INBOX-187: restaura rascunho (texto+citação) e anexos em memória da conversa
    const stored = readStoredDraft(chatCacheKey);
    setDraft(stored?.text ?? '');
    setQuotedReply(stored?.quoted ?? null);
    setAttachments(filesByChatRef.current.get(chatCacheKey) ?? []);
    // INBOX-207: reabre outbox persistido como bolhas failed com retry
    const storedOutbox = readStoredOutbox(chatCacheKey);
    if (storedOutbox.length > 0) {
      // Itens de texto restaurados voltam ao Map em memória (retry real);
      // mídia restaurada não tem bytes (File não persiste) — fica failed (limite).
      setOutbox((prev) => {
        const next = new Map(prev);
        for (const s of storedOutbox) {
          if (s.kind === 'text' && !next.has(s.tempId)) {
            next.set(s.tempId, {
              tempId: s.tempId,
              text: s.text,
              attachments: [],
              quotedReply: s.quotedReply,
              chatId: chat.chatId,
              connectionId: chat.connectionId,
              chatName: chat.displayName,
            });
          }
        }
        return next;
      });
      const restored: InboxMessageDto[] = storedOutbox.map((s) => ({
        id: s.tempId,
        instance: chat.instanceName,
        chatId: chat.chatId,
        sender: { id: user?.id ?? '', name: user?.name ?? 'Você' },
        fromMe: true,
        type: s.kind === 'media' ? 'media' : 'text',
        text: s.text || s.fileName || '',
        timestamp: s.timestamp,
        status: 'failed',
        ...(s.quotedReply
          ? { replyTo: { id: s.quotedReply.messageId, ...(s.quotedReply.text ? { text: s.quotedReply.text } : {}) } }
          : {}),
      }));
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        const merged = [...prev, ...restored.filter((m) => !ids.has(m.id))];
        return [...merged].sort((a, b) => a.timestamp - b.timestamp);
      });
    }
    // INBOX-190: mobile push p/ Back voltar à lista (URL já sincronizada no clique)
    if (window.innerWidth <= 900) {
      const next = new URLSearchParams(searchParams);
      next.set('chat', chat.chatId);
      next.set('canal', chat.connectionId ?? 'all');
      if (searchQuery) next.set('busca', searchQuery);
      setSearchParams(next, { replace: false });
    }
    setTimeout(() => textareaRef.current?.focus(), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConnectionId, searchQuery, user]);

  const handleConnectionChange = useCallback(() => {
    // A troca de canal (página) limpa lista/thread e a seleção; o chat= fica
    // na URL para o deep-link resolver a mesma conversa na nova conexão.
    setSelectedChat(null);
    setMessages([]);
    readMarkedRef.current.clear();
  }, [readMarkedRef, setMessages]);

  return { selectedChat, setSelectedChat, selectChat, handleConnectionChange };
}
