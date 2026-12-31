# Handoff — Correção de consistência do Inbox

## Estado atual (verde)
- `apps/api/test/inbox.conversations.test.ts`: 8/8 testes passando (incluindo 2 novos de isolamento por connectionId em listAllConversations e listMessages).
- `apps/web/src/pages/inbox/useInboxChatList.test.ts`: 4/4 testes passando.
- `apps/web/src/pages/InboxPage.test.tsx`: 24/24 testes passando (incluindo 3 novos: race condition resposta atrasada cancelada, alternância de todos os filtros isola itens, reset de estado ao trocar conversa).
- `tsc --noEmit` passou (sem erros no frontend).
- Isolamento estrito por `connectionId`+`chatId` em todos os pontos: backend (listAllConversations filtra por connectionId, listMessages consulta apenas a instância da conexão), frontend (chave composta `connectionId|chatId` em msgCacheRef, chatKeyRef, mergeConversationPages, AbortController em fetchChatsPage/fetchMessages/polling, contadores de pílulas refletem filtro ativo, reset de estado ao trocar conversa/filtro).

- `apps/api/src/inbox/inbox.controller.ts`: chatsQuerySchema ganha `connectionId` opcional.
- `apps/api/src/inbox/inbox.service.ts`: ChatsQuery ganha `connectionId`; listAllConversations agrega apenas a conexão solicitada quando informado; total = tamanho do conjunto carregado; contactMatcher reescrito (chave completa digitsOf + fallback tail-9).
- `apps/web/src/pages/inbox/useInboxMessages.ts`: loadingOlder/hasOlder declarados com useState; AbortController conectado (messagesControllerRef).
- `apps/web/src/pages/inbox/useInboxPolling.ts`: loops usam AbortController implícito via mensagensControllerRef/chatsControllerRef dos hooks filhos.
- `apps/web/src/pages/InboxPage.tsx`: contadores de pílulas usam `baseForCounts` (filtrado quando não é "Todas"); handleConnectionChange reseta chats/total; selectChat reseta mensagens/draft/outbox/readMarked/prevMsgIds.

## Arquivos tocados nesta sessão
- `apps/api/src/inbox/inbox.controller.ts` (connectionId em chatsQuerySchema)
- `apps/api/src/inbox/inbox.service.ts` (connectionId filtro, contactMatcher reescrito)
- `apps/api/test/inbox.conversations.test.ts` (2 testes novos de isolamento)
- `apps/web/src/pages/inbox/useInboxMessages.ts` (loadingOlder/hasOlder + AbortController)
- `apps/web/src/pages/InboxPage.tsx` (contadores de pílulas por filtro ativo)
- `apps/web/src/pages/InboxPage.test.tsx` (3 testes novos frontend)
- `docs/product-evolution/03-inbox-correctness.md` (atualizado com 9 testes e estatística)
- `docs/product-evolution/HANDOFF-inbox.md` (este arquivo)

## Contexto do Pi
Ferramentas nativas lowercase: read/write/edit/bash (+grep/find/ls). Sem subagent nativo — trabalho feito nesta sessão. Não usar `task`/`subagent`.

## Arquivos tocados
- `apps/web/src/hooks/useInboxChatList.ts` (reescrito)
- `apps/web/src/components/unified/UnifiedConversationList.tsx` (renderFilter removido)
- `apps/web/src/pages/InboxPage.test.tsx` (6 testes novos, import `within` adicionado)
- `docs/product-evolution/03-inbox-correctness.md` (novo, atualizado com 6 testes e edge case 6)
- `docs/product-evolution/HANDOFF-inbox.md` (este arquivo)
- `apps/web/src/pages/inbox/useInboxPolling.ts` (burst de entrega)
- `apps/web/src/pages/inbox/useInboxSend.ts` (onMessageSent)
- `apps/web/src/pages/InboxPage.tsx` (fiação do burst)
- `apps/api/src/crm/campaigns.service.ts` (markSent grava message_origins).
- `apps/api/test/campaigns.service.test.ts` (novo teste origin=campaign).
- `apps/web/src/components/MessageBubble.test.tsx` (2 testes novos de badge de origem).
- `docs/product-evolution/06-ai-attribution.md` (novo, especificação da feature).
- `docs/product-evolution/HANDOFF-inbox.md` (este arquivo, atualizado).

## Contexto do Pi
Ferramentas nativas lowercase: read/write/edit/bash (+grep/find/ls). Sem subagent nativo — trabalho feito nesta sessão. Não usar `task`/`subagent`.
