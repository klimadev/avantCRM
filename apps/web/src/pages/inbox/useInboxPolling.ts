import { useEffect, useRef, type MutableRefObject } from 'react';
import { CHATS_POLL_MS, MESSAGES_POLL_MS, POLL_MAX_MS } from './inboxUtils';

/**
 * Polling do inbox (extraído do InboxPage na rodada 7): dois loops
 * auto-agendados (lista de chats e mensagens da conversa aberta) com backoff
 * exponencial (base 5s/4s → teto 30s), pausa quando a aba está oculta ou a
 * rede offline, e reset do backoff no evento `online`. Comportamento idêntico
 * ao efeito original INBOX-173.
 */
export interface UseInboxPollingDeps {
  fetchChatsPage: () => Promise<void>;
  fetchMessages: () => Promise<void>;
  /** chatId da conversa aberta (ref viva — o loop lê sem reancorar). */
  chatIdRef: MutableRefObject<string | null>;
}

export function useInboxPolling({ fetchChatsPage, fetchMessages, chatIdRef }: UseInboxPollingDeps): void {
  const pollBackoffRef = useRef<{ chats: number; messages: number }>({ chats: CHATS_POLL_MS, messages: MESSAGES_POLL_MS });

  useEffect(() => {
    let chatsTimer: number | undefined;
    let messagesTimer: number | undefined;
    let cancelled = false;
    const scheduleChats = () => {
      if (cancelled) return;
      chatsTimer = window.setTimeout(() => {
        void (async () => {
          if (document.visibilityState === 'visible' && navigator.onLine) {
            try {
              await fetchChatsPage();
              pollBackoffRef.current.chats = CHATS_POLL_MS;
            } catch {
              pollBackoffRef.current.chats = Math.min(POLL_MAX_MS, pollBackoffRef.current.chats * 2);
            }
          }
          scheduleChats();
        })();
      }, pollBackoffRef.current.chats);
    };
    const scheduleMessages = () => {
      if (cancelled) return;
      messagesTimer = window.setTimeout(() => {
        void (async () => {
          if (chatIdRef.current && document.visibilityState === 'visible' && navigator.onLine) {
            try {
              await fetchMessages();
              pollBackoffRef.current.messages = MESSAGES_POLL_MS;
            } catch {
              pollBackoffRef.current.messages = Math.min(POLL_MAX_MS, pollBackoffRef.current.messages * 2);
            }
          }
          scheduleMessages();
        })();
      }, pollBackoffRef.current.messages);
    };
    scheduleChats();
    scheduleMessages();
    const onOnline = () => {
      pollBackoffRef.current.chats = CHATS_POLL_MS;
      pollBackoffRef.current.messages = MESSAGES_POLL_MS;
    };
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      clearTimeout(chatsTimer);
      clearTimeout(messagesTimer);
      window.removeEventListener('online', onOnline);
    };
    // fetchChatsPage/fetchMessages são useCallback estáveis na página; o loop
    // auto-agendado lê os refs vivos — mesma ancoragem do efeito original.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchChatsPage]);
}
