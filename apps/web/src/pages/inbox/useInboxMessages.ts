import { useCallback, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { InboxMessageDto } from '@avantcrm/contracts';
import { apiRequest, errorMessage } from '../../lib/api';
import { putCachedMessages } from '../../lib/inbox-cache';
import { MSG_LIMIT } from './inboxUtils';

/**
 * Mensagens da conversa aberta (extraído do InboxPage na rodada 10): fetch
 * com merge por id preservando otimistas, paginação para cima (older),
 * destaque de novas e read receipts. Chave composta conexão|chatId — mesmo
 * chatId em canais diferentes nunca cruza cache. Dono de loading/hasOlder.
 */

export interface UseInboxMessagesDeps {
  setLoadingMessages: (value: boolean) => void;
  setMessages: React.Dispatch<React.SetStateAction<InboxMessageDto[]>>;
  setPageError: (error: string | null) => void;
  setIsNewIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setPollSummary: (value: string) => void;
  msgCacheRef: RefObject<Map<string, InboxMessageDto[]>>;
  chatIdRef: RefObject<string | null>;
  chatKeyRef: RefObject<string | null>;
  activeConnRef: RefObject<string | null>;
  selectedChatRef: RefObject<{ connectionId?: string; displayName?: string } | null>;
  readMarkedRef: MutableRefObject<Set<string>>;
  stickToBottomRef: MutableRefObject<boolean>;
  messagesContainerRef: RefObject<HTMLDivElement | null>;
}

export function useInboxMessages(deps: UseInboxMessagesDeps) {
  const {
    setMessages, setPageError, setIsNewIds, setPollSummary, setLoadingMessages,
    msgCacheRef, chatIdRef, chatKeyRef, activeConnRef, selectedChatRef,
    readMarkedRef, stickToBottomRef, messagesContainerRef,
  } = deps;

  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const olderInFlightRef = useRef(false);
  // AbortController da busca de mensagens em voo — abortado sempre que uma
  // nova busca começa (troca de conversa, paginação, burst de polling), para
  // que respostas antigas nunca sobrescrevam a thread da conversa ativa.
  const messagesControllerRef = useRef<AbortController | null>(null);
  const fetchMessages = useCallback(
    async (older = false, before?: number, beforeId?: string) => {
      const selectedChatId = chatIdRef.current;
      if (!selectedChatId) return;
      const chat = selectedChatRef.current;
      const connectionId = chat?.connectionId ?? activeConnRef.current;
      if (!connectionId) return;
      // Chave composta: mesmo chatId em conexões diferentes não cruza cache.
      const cacheKey = `${connectionId}|${selectedChatId}`;
      if (chatKeyRef.current !== cacheKey) return;
      // Abort a busca anterior (troca de conversa/paginação/polling): respostas
      // antigas nunca escrevem sobre a thread ativa.
      messagesControllerRef.current?.abort();
      const controller = new AbortController();
      messagesControllerRef.current = controller;
      const container = messagesContainerRef.current;
      const prevScrollHeight = container?.scrollHeight ?? 0;
      const prevScrollTop = container?.scrollTop ?? 0;
      const isFirstLoad = !older && !msgCacheRef.current.has(cacheKey);
      if (older && olderInFlightRef.current) return;
      if (older) olderInFlightRef.current = true;
      if (isFirstLoad) setLoadingMessages(true);
      if (older) setLoadingOlder(true);
      try {
        const qs = new URLSearchParams({ limit: String(MSG_LIMIT) });
        if (before !== undefined) qs.set('before', String(before));
        if (beforeId) qs.set('beforeId', beforeId);
        const url = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/messages?${qs}`;
        const data = await apiRequest<{ messages: InboxMessageDto[] }>(url, { signal: controller.signal });
        // Descarte resposta que não corresponde mais à conversa ativa após o await.
        if (chatKeyRef.current !== cacheKey || chatIdRef.current !== selectedChatId) return;
        const next = data.messages;
        setHasOlder(next.length >= MSG_LIMIT);
        if (older) {
          setMessages((prev) => {
            const merged = [...next, ...prev.filter((m) => !next.some((n) => n.id === m.id))];
            msgCacheRef.current.set(cacheKey, merged);
            putCachedMessages(cacheKey, merged);
            return merged;
          });
          requestAnimationFrame(() => {
            const el = messagesContainerRef.current;
            if (el) el.scrollTop = prevScrollTop + (el.scrollHeight - prevScrollHeight);
          });
        } else {
          // INBOX-170/124: merge por id preservando otimistas; novas destacadas
          setMessages((prev) => {
            if (prev.length === 0) {
              msgCacheRef.current.set(cacheKey, next);
              return next;
            }
            const prevIds = new Set(prev.map((m) => m.id));
            const newIds = next.filter((m) => !prevIds.has(m.id)).map((m) => m.id);
            if (newIds.length > 0) {
              setIsNewIds((s) => {
                const merged = new Set(s);
                newIds.forEach((id) => merged.add(id));
                return merged;
              });
              setTimeout(() => setIsNewIds((s) => {
                const copy = new Set(s);
                newIds.forEach((id) => copy.delete(id));
                return copy;
              }), 650);
              setPollSummary(`${newIds.length} ${newIds.length === 1 ? 'nova mensagem' : 'novas mensagens'} em ${chat?.displayName ?? 'conversa'}`);
            }
            const serverIds = new Set(next.map((m) => m.id));
            const optimistic = prev.filter((m) => !serverIds.has(m.id) && (m.status === 'pending' || m.status === 'failed'));
            const merged = new Map<string, InboxMessageDto>();
            for (const m of next) merged.set(m.id, m);
            for (const m of optimistic) merged.set(m.id, m);
            const sorted = [...merged.values()].sort((a, b) => a.timestamp - b.timestamp);
            msgCacheRef.current.set(cacheKey, sorted);
            putCachedMessages(cacheKey, sorted);
            return sorted;
          });
          if (isFirstLoad) stickToBottomRef.current = true;
        }
        const incoming = next.filter((m) => !m.fromMe && m.status !== 'read');
        const ids = incoming.filter((m) => !readMarkedRef.current.has(m.id)).map((m) => m.id);
        ids.forEach((id) => readMarkedRef.current.add(id));
        if (ids.length > 0) {
          const readUrl = `/api/inbox/connections/${encodeURIComponent(connectionId)}/chats/${encodeURIComponent(selectedChatId)}/read`;
          void apiRequest(readUrl, { method: 'POST', body: { ids } }).catch(() => {
            // fire-and-forget: read receipts never block the UI
          });
        }
      } catch (error) {
        if (!older) setPageError(errorMessage(error));
      } finally {
        if (isFirstLoad) setLoadingMessages(false);
        if (older) {
          setLoadingOlder(false);
          olderInFlightRef.current = false;
        }
      }
    },
    [],
  );

  const handleLoadOlder = useCallback(() => {
    const current = msgCacheRef.current.get(chatKeyRef.current ?? '') ?? [];
    const oldest = [...current].sort((a, b) => a.timestamp - b.timestamp)[0];
    if (!oldest) return;
    void fetchMessages(true, oldest.timestamp, oldest.id);
  }, [fetchMessages]);


  return { loadingOlder, hasOlder, fetchMessages, handleLoadOlder };
}
