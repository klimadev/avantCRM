# 02 — Bugs Conhecidos e Evidências (prévias de Sessão 02)

Status: **somente leitura**, nenhuma alteração funcional implementada nesta sessão.
Última atualização dos fatos: 2026-12-29.
Todos os caminhos e números de linha abaixo foram verificados contra o código-fonte (`apps/api/src`, `apps/web/src`, `packages/contracts`).

---

## 1. Mistura de conversas no inbox (paginação pós-merge + contato por tail-9)

### 1.1 Paginação pós-merge em `listAllConversations`
**Arquivo:** `apps/api/src/inbox/inbox.service.ts:264` (método `listAllConversations`)

O método agrega chats de **todas as conexões do tenant em paralelo** (`Promise.all`), enriquece cada um, ordena por `lastMessage.timestamp desc` e aplica paginação **após o merge** com `slice(offset, offset+limit)`. A contagem total é `totalSum` (soma das páginas de cada conexão), não o total real do conjunto ordenado.

Consequência observada:
- Um offset grande pode pular conversas que pertencem ao início da ordenação global mas vieram de conexões processadas depois.
- Não escala com muitas conexões/chats (débito já listado no `01-repository-audit.md` §6, item 7).

### 1.2 `contactMatcher` por tail-9 colide telefones
**Arquivo:** `apps/api/src/inbox/inbox.service.ts:409` (`contactMatcher`) e `:422` (`contactsOfTenant`)

O match de contato usa `byTail` (últimos dígitos, `lastDigits >= 8`) sobre `chatId`. Dois contatos diferentes com sufixo igual (ex.: DDDs distintos, mesma sequência final) colidem e a conversa exibe o nome/empresa errados do CRM. Não há desambiguação por DDD completo nem por `instance`/`connectionId`.

### 1.3 Não há isolamento de conexão na lista unificada
O filtro "por conexão" existe na UI (`ChannelSwitcher` em `InboxPage.tsx`), mas `GET /inbox/conversations` ignora o parâmetro de conexão — ele lista **todos os canais** do tenant. Só `/inbox/connections/:connectionId/chats` é por conexão.

---

## 2. Latência de status (ausência de tempo real)

### 2.1 Não há WebSocket nem SSE em nenhuma camada
**Arquivos:** `apps/api/src`, `apps/web/src` (grep negativo em `apps/`).

Toda atualização é polling REST:
- `CampaignsWorker` tick 10s (`apps/api/src/crm/campaigns.service.ts`, `CampaignsWorker` — setInterval 10_000, `unref`).
- `AiWorker` tick 10s (`apps/api/src/ai/ai.worker.ts`, `OnModuleInit`).
- Frontend `useInboxPolling` (`apps/web/src/pages/InboxPage.tsx`): chats 5s / mensagens 4s, backoff exponencial teto 30s, pausa aba oculta/offline, burst 500ms×6 após envio.
- `fetchPairingStatus` polling no pairing QR (`apps/api/src/crm/campaigns.service.ts`).

Consequência: status de entrega (`sent → delivered → viewed → replied`) e conexão (`connected/disconnected`) só aparecem no próximo tick/poll; não há push instantâneo.

### 2.2 `syncStateOf` falha silenciosamente
**Arquivo:** `apps/api/src/inbox/inbox.service.ts:184-194` (`syncStateOf`)

O `catch` retorna `undefined` sem logar nem propagar. `getSyncState` (linha 196) devolve `null` e a UI exibe banner de sincronização com estado incorreto quando o gate está lento/indisponível.

---

## 3. Fotos de perfil pequenas / legendas ausentes

### 3.1 Foto só vem do gate; sem coluna foto no CRM
**Arquivos:** `apps/api/src/inbox/inbox.service.ts:201` (`fetchContactPicture`); `apps/api/src/database/schema.ts` tabela `contacts` (sem coluna de foto); `00-product-brief.md` §4 ("Não há coluna de foto no CRM — foto de perfil vem apenas do gate WhatsApp (`GateChat.avatarUrl`)").

- `fetchContactPicture` chama `GET /v1/instances/:instance/contacts/{jid}/picture`; erro silencioso → `{avatarUrl: null}`, não bloqueia.
- `listChats` enriquece com `avatarUrl`/`unreadCount`, mas `fetchContactPicture` é uma rota HTTP separada (duas vias ao gate para dados relacionados — débito `01-repository-audit.md` §6 item 6).

### 3.2 Legendas de mídia não persistidas localmente
**Arquivo:** `apps/api/src/inbox/inbox.service.ts:510` (`fetchMedia`) — proxy de mídia do gate com `Cache-Control 86400s`; `apps/web/src/lib/inbox-cache.ts` (`fetchMediaCached`, IndexedDB `MAX_MEDIA_CACHE=120`, best-effort).

Legenda/caption viaja no corpo da mensagem (`media.caption`) mas não é armazenada em cache separado; se o gate estiver fora, a mídia some e a legenda desaparece junto.

---

## 4. Atribuição falsa de IA (estado de IA triplicado)

### 4.1 Três fontes concorrentes de quem responde
**Arquivos:**
- `channelConnections.aiAgentId` — `apps/api/src/database/schema.ts` tabela `channel_connections` (linha ~364) + `apps/api/src/inbox/inbox.service.ts:108` (`setConnectionAiAgent`).
- `campaigns.replyAiAgentId` — `apps/api/src/database/schema.ts` tabela `campaigns` (linha ~399).
- `aiChatState.mode` / `aiChatState.agentId` — `apps/api/src/database/schema.ts` tabela `ai_chat_state` (linha ~453) + `apps/api/src/ai/baileygate-webhook.service.ts:135-148` (`handleIncoming`).

Lógica de pin em `handleIncoming` (linhas ~113-114 do resumo): `replyAiAgentId` da campanha pinna o agente; `aiAgentId` da conexão é fallback; `mode` define se IA responde de fato. Não há regra única de precedência documentada → um chat pode mostrar "modo ai" na UI mas responder com outro agente, ou vice-versa.

### 4.2 `handleIncoming` ignora grupos/broadcast (I9) — correto, mas expõe telefone lixo
**Arquivo:** `apps/api/src/ai/baileygate-webhook.service.ts:121-132` (`process`)

Mensagens de `@g.us`/`@broadcast` são descartadas antes de atingir o `AiRunnerService`. Contatos sem `contactId` (não mapeados ao CRM) ainda disparam IA se o modo for `ai` (linha `isNew&&!sentRecipient&&conn.aiAgentId&&!state.contactId`).

### 4.3 Webhook `@Public` protegido só por HMAC
**Arquivo:** `apps/api/src/ai/ai.controller.ts:79` (`receiveBaileygate`, `@Public`) + `apps/api/src/ai/baileygate-webhook.service.ts:63-83` (`handle`).

Depende exclusivamente de `conn.webhookSecret` + `verifyBaileygateSignature` (HMAC sha256 `timingSafeEqual`). Se `webhookSecret` não estiver configurado na conexão, a validação falha (I1: `!==1 linha → 401` ambiguidade legacy falha fechado).

---

## 5. `generate-bulk` zerado / contadores divergentes

### 5.1 `generateBulkRecipientMessages` retorna `generated: 0` quando não há regeneráveis
**Arquivo:** `apps/api/src/crm/campaigns.service.ts:1604` (método `generateBulkRecipientMessages`) + `apps/web/src/pages/CampaignsPage.tsx` ("Regenerar todas"/"Regenerar pendentes").

Regras de preservação (07-campaign-generation.md §3):
- Nunca sobrescreve `reviewStatus === 'approved'`.
- Nunca mexe em `status === 'sending'`.
- Campanhas `finished` não permitem geração.
- Exige `sendMode === 'ai'` + `aiBriefing`.

Se todos os destinatários já estão aprovados/enviados/rejeitados, o resultado é `{generated: 0, failed: 0, skipped: N}`. A UI exibe "Nenhuma mensagem gerada." — comportamento intencional, mas pode ser interpretado como bug por operadores que esperam regeneração forçada.

### 5.2 `bulkJobs` é `Map` em memória — perde jobs ao reiniciar a API
**Arquivo:** `apps/api/src/crm/campaigns.service.ts` (declaração `bulkJobs Map` no serviço).

Não é persistido nem distribuído. Reiniciar a API cancela qualquer geração em massa em andamento (best effort via `AbortController`, `cancelBulkRecipientMessages` linha ~1689).

### 5.3 Contadores divergentes entre listagem e detalhe
**Arquivos:** `apps/api/src/crm/campaigns.service.ts:216` (`computeStats`, groupBy status) e `:264` (`listAllConversations`, paginação pós-merge) + `apps/web/src/pages/CampaignsPage.tsx` (`computeCampaignStats`).

- `computeStats` conta `campaign_recipients` por status na campanha.
- `listAllConversations` soma `totalSum` de páginas por conexão e faz `slice` pós-merge → total exibido na lista de conversas pode divergir do total real ordenado.
- `unreadSummary` soma `/v1/instances/:instance/unread` por conexão (gate) → pode divergir do badge de não lidas no frontend (cache IndexedDB `avantcrm-inbox` sem invalidação ao marcar lida/enviar — `01-repository-audit.md` §6 item 8).

---

## 6. Outros débitos técnicos com impacto em bug (evidência de código)

| # | Problema | Arquivo:linha | Evidência |
|---|----------|---------------|-----------|
| 6.1 | Código duplicado: `listChats` enriquece `avatarUrl`/`unreadCount` em dois pontos | `inbox.service.ts` ~250/252 e ~328/330 | mesma lógica repetida |
| 6.2 | Requisições redundantes ao gate: `fetchContactPicture` rota separada do enriquecimento de `listChats` | `inbox.service.ts:201` vs `:213` (`listChats`) | duas vias ao gate |
| 6.3 | `AiWorker`/`CampaignsWorker` single-process sem líder-eleição | `ai.worker.ts` (`OnModuleInit` setInterval) + `campaigns.service.ts` | múltiplas instâncias de API duplicariam workers |
| 6.4 | IndexedDB `avantcrm-inbox` sem invalidação explícita | `apps/web/src/lib/inbox-cache.ts` (`MAX_MSGS_PER_CHAT=150`, `MAX_MEDIA_CACHE=120`) | `markRead` não invalida cache de mensagens |
| 6.5 | Migração `runCampaignStatusMigration` reconstrói `campaigns` positionalmente | `apps/api/src/database/database.ts:526-568` | INSERT posicional → NULL em `timezone NOT NULL` em bancos com ordem de colunas divergente (startup 2026-12-28 01:36:57) |

---

## 7. Critérios de conclusão da Sessão 01 (verificação)

- [x] Todos os caminhos acima citam arquivos reais verificados via leitura/LSP/CodeGraph.
- [x] Nenhuma linha de código de produção foi modificada (`git status` limpo fora de `docs/product-evolution/`).
- [x] Sem inventar funcionalidades fora do código real; sem migrar stack/framework/provedor.
