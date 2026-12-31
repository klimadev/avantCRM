# Isolamento do Inbox — conexão, conversa e filtro

## Objetivo

Garantir que conversas, contatos, filtros e estados selecionados sejam sempre consistentes no inbox omnichannel (`/inbox`). Nenhuma conversa de um canal deve vazar para outro; selecionar um contato deve mostrar apenas mensagens desse contato; trocar filtros deve isolar itens; respostas atrasadas nunca sobrescrevem a conversa ativa.

## Regras de isolamento

### 1. Chave composta `connectionId|chatId`

Toda identidade de conversa no frontend é composta: `` `${connectionId}|${chatId}` ``.

- `mergeConversationPages` (useInboxChatList.ts:15-18) usa a chave composta ao mesclar páginas — mesmo `chatId` em conexões diferentes nunca cruza.
- `msgCacheRef` e `chatKeyRef` (useInboxMessages.ts) guardam mensagens por `connectionId|chatId` — o cache de uma conversa nunca é reusado por outra conexão.
- `mergeConversationPages` ordena por `lastMessage.timestamp` desc; paginação por `limit/offset` sobre o conjunto já carregado.

### 2. Backend — filtro por `connectionId`

- `inbox.controller.ts`: `chatsQuerySchema` aceita `connectionId: z.string().optional()`.
- `inbox.service.ts`: `ChatsQuery.connectionId` opcional. Quando informado, `listAllConversations` agrega apenas a conexão solicitada (`inArray` no `where` da conexão), nunca consulta instâncias alheias. `total` = tamanho do conjunto carregado (não soma de páginas brutas do gate).
- `listMessages(actor, connectionId, chatId, query)` consulta apenas `/v1/instances/{instance}/messages?chatId=...` da conexão informada — nunca de outra conexão mesmo com o mesmo `chatId`.
- `contactMatcher`: chave principal = telefone completo (`digitsOf`); fallback tail-9 apenas quando não há match completo. Evita colisão de contatos com mesmo tail-9 e DDD diferente.

### 3. Frontend — AbortController + guarda de sequência

- `useInboxChatList.fetchChatsPage`: aborta a busca anterior (`chatsControllerRef.current?.abort()`) antes de iniciar nova; guarda de sequência (`chatsFetchSeqRef`) descarta resposta antiga.
- `useInboxMessages.fetchMessages`: aborta a busca anterior (`messagesControllerRef.current?.abort()`) antes de iniciar nova; descarta resposta se `chatKeyRef` ou `chatIdRef` mudou após o `await`.
- `useInboxPolling`: loops consomem os `AbortController` dos hooks filhos (chats e messages), cada fetch aborta o anterior. Não há controllers separados no polling — a propagação é via os hooks de fetch.

### 4. Contadores de pílulas refletem o filtro ativo

`InboxPage.tsx`: `baseForCounts = listFilter === 'todas' ? chats : filteredChats`. Os contadores (Não lidas, Com IA, Humano, Com CRM, Sem CRM) são calculados sobre `baseForCounts`, não sobre `chats` bruto — assim a pilha mostra só o escopo do filtro selecionado.

### 5. Reset de estado ao trocar conversa/filtro

- `handleConnectionChange` (InboxPage.tsx:244): reseta `chats=[]`, `chatsTotal=0`, `activeConnRef`, e chama `clearSelectionForConnectionChange()` (limpa selectedChat, messages, draft, outbox, readMarked, prevMsgIds).
- `selectChat` (useInboxSelection.ts:59): reseta `messages` (cache ou vazio), `setVisibleFrom(0)`, `editingId`, `editText`, `confirmDeleteId`, `sendError`, `readMarkedRef.clear()`, `prevMsgIdsRef`, `isNewIds`, restaura draft/outbox da conversa alvo.

## Testes automatizados

### Backend (`apps/api/test/inbox.conversations.test.ts`)

| Teste | O que verifica |
|-------|----------------|
| isola conversas por connectionId | `listAllConversations(connectionId='conn-1')` não consulta instância two; conversas de conn-2 não aparecem |
| contactMatcher não colide tail-9 + DDD diferente | João SP (5511...) e Maria RJ (5521...) com tail-9 igual não colidem |
| troca rápida entre contatos não mistura mensagens | listAllConversations por conn-1 e conn-2 retornam chats próprios com mesmo chatId; nenhuma consulta cruzada |
| listMessages não retorna mensagens de outra conexão | listMessages(conn-1) e listMessages(conn-2) para mesmo chatId consultam apenas suas próprias instâncias |

### Frontend (`apps/web/src/pages/InboxPage.test.tsx`)

| Teste | O que verifica |
|-------|----------------|
| race condition: resposta atrasada cancelada | busca lenta de A é abortada ao trocar para B; resposta tardia de A não sobrescreve mensagens de B |
| alternância entre todos os filtros isola itens | cada pilha (Todas, Não lidas, Com IA, Com CRM, Sem CRM) mostra só seu escopo; Todas de volta mostra tudo |
| reset de estado ao trocar conversa | mensagens de A não aparecem ao abrir B; mensagens de B não aparecem ao voltar para A |

### Estatística

- Backend: 8/8 testes passando.
- Frontend: 24/24 testes passando (InboxPage) + 4/4 (useInboxChatList).
- `tsc --noEmit`: passou sem erros no frontend.

## Arquivos tocados

- `apps/api/src/inbox/inbox.controller.ts` — connectionId em chatsQuerySchema
- `apps/api/src/inbox/inbox.service.ts` — filtro por connectionId, contactMatcher reescrito
- `apps/web/src/pages/inbox/useInboxChatList.ts` — AbortController, chave composta, guarda de sequência
- `apps/web/src/pages/inbox/useInboxMessages.ts` — AbortController, loadingOlder/hasOlder declarados
- `apps/web/src/pages/inbox/useInboxPolling.ts` — consumo dos controllers dos hooks filhos
- `apps/web/src/pages/InboxPage.tsx` — contadores de pílulas por filtro, reset de estado
- `docs/product-evolution/03-inbox-correctness.md` — estatística atualizada
- `docs/product-evolution/HANDOFF-inbox.md` — atualizado com esta sessão

## Contexto do Pi

Ferramentas nativas lowercase: read/write/edit/bash (+grep/find/ls). Sem subagent nativo — trabalho feito nesta sessão. Não usar `task`/`subagent`.
