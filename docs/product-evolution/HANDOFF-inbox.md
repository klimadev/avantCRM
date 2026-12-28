# Handoff — Correção de consistência do Inbox

## Estado atual (verde)
- `apps/web/src/pages/InboxPage.test.tsx`: 18/18 testes passando (incluindo 1 novo de burst de entrega `sent → entregue`).
- `useInboxPolling.ts`: adicionado `startMessageBurst()` (500 ms × 6 ticks) p/ reconciliar `sent → delivered` sem esperar o poll de 4 s.
- `useInboxSend.ts`: callback `onMessageSent` dispara o burst após confirmação do servidor.
- `tsc --noEmit` passou.

## O que ainda fica (open objectives)
- (Opcional) testes de paginação e concorrência do inbox, se o time quiser expandir cobertura.

## Arquivos tocados
- `apps/web/src/hooks/useInboxChatList.ts` (reescrito)
- `apps/web/src/components/unified/UnifiedConversationList.tsx` (renderFilter removido)
- `apps/web/src/pages/InboxPage.test.tsx` (6 testes novos, import `within` adicionado)
- `docs/product-evolution/03-inbox-correctness.md` (novo, atualizado com 6 testes e edge case 6)
- `docs/product-evolution/HANDOFF-inbox.md` (este arquivo)
- `apps/web/src/pages/inbox/useInboxPolling.ts` (burst de entrega)
- `apps/web/src/pages/inbox/useInboxSend.ts` (onMessageSent)
- `apps/web/src/pages/InboxPage.tsx` (fiação do burst)
- `docs/product-evolution/04-inbox-performance.md` (atualizado com burst e medição antes/depois)

## Contexto do Pi
Ferramentas nativas lowercase: read/write/edit/bash (+grep/find/ls). Sem subagent nativo — trabalho feito nesta sessão. Não usar `task`/`subagent`.
