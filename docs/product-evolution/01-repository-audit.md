# Auditoria de Repositório — avantCRM

Status: **only-read**, nenhuma alteração funcional implementada nesta sessão.
Branch: `main`, árvore limpa fora de `docs/product-evolution/`.
Última atualização dos fatos: 2026-12-29.
Mapeamento feito com leitura direta de código + CodeGraph + 3 subagentes de investigação read-only (Frentes A: Inbox, B: Campanhas, C: Conexões/IA/Leads/Funil).

---

## 1. Estado do repositório

Workspace pnpm com `apps/*`, `packages/*`. Relevantes:
- `apps/api` (`@avantcrm/api` v0.5.0): NestJS ^11.1.8, TypeScript ESM, Drizzle ^0.44.7, better-sqlite3 ^12.4.1, SQLite único arquivo (`data/avantcrm.db`, WAL, `user_version=11`).
- `apps/web` (`@avantcrm/web` v0.5.0): Vite ^7.2.2, React ^19.2.0, react-router-dom ^7.9.5, Tailwind v4 (`@tailwindcss/vite`), sem shadcn/ui.
- `packages/contracts`: DTOs e schemas Zod compartilhados.

Scripts: `dev` = `nest start --watch` (api) / `vite --host 0.0.0.0` (web); `build` = `nest build` / `tsc --noEmit && vite build`; `test` = vitest (api supertest; web jsdom + @testing-library/react); `db:migrate`/`db:seed`/`db:backfill-role-presets` (api).
E2E Playwright 1.56.1 (7 specs, workers=1 serial, retries=0, timeout 180s, `DATABASE_PATH` em `.artifacts/e2e-*/avantcrm.db`). Nenhuma suíte de desempenho, nem cobertura, nem relatórios HTML de teste.

Portas padrão: API `:3000` (`PORT ?? 3000`), Web `:5173`, gate WhatsApp baileygate `:3000` (`BAILEYGATE_BASE_URL=http://127.0.0.1:3000`), LLM local `:3102/v1` (`http://127.0.0.1:3102/v1`). Vite proxy `/api → http://127.0.0.1:3000`.

---

## 2. Backend (NestJS) — módulos e camadas

`apps/api/src/app.module.ts` registra 19 módulos de feature: `AiModule`, `AuthModule`, `BaseModule`, `CrmModule`, `DashboardModule`, `EquipeModule`, `FinanceModule`, `PlatformModule`, `RegistrationModule`, `SearchModule`, `TasksModule`, `NotificationsModule`, `InboxModule`, `IntegrationsModule`, `OnboardingModule`, `ReleasesModule`, `CommonModule`.

Camadas transversais (`apps/api/src/common/`):
- `AuditInterceptor` (global `APP_INTERCEPTOR`): grava `auditLogs` em `POST/PATCH/PUT/DELETE` com mapa `mutationActions`, rastreio de impersonação.
- `AuditService`: `record/list/listPage/listForTenant/idsIn` sobre `auditLogs`.
- `QuotaService`: `usage/assert` (402 `QUOTA_EXCEEDED`), `registerApiCall` (tenantUsage por dia, `onConflictDoUpdate`).
- `OriginGuard` (global `APP_GUARD`): 403 se header `Origin` não bate com `APP_ORIGIN`/`CORS_ORIGIN`/host (métodos não GET/HEAD/OPTIONS).
- `RequirePermissionGuard` + `RequirePermission` (metadata `require_permission`).
- `ids.ts` (`newId(prefix)` = `${prefix}-${randomBytes(8).hex}`, `newToken()`), `crypto.ts` (AES-256-GCM, `CAMPAIGN_ENCRYPTION_SECRET`).

Banco: `DatabaseModule` `@Global` provê `DATABASE` (AppDatabase) via `createDatabase()` (`apps/api/src/database/database.ts`): SQLite arquivo único `:memory:` em testes, PRAGMAs `foreign_keys=ON`, `busy_timeout=5000`, `journal_mode=WAL`; migração baseline (user_version=11), `columnMigrations` (54 `ALTER TABLE ADD COLUMN` condicionais por `PRAGMA table_info`), recriações de tabela preservando linhas (`relaxNotNull`, `runCampaignStatusMigration`). Versões equivalentes em `apps/api/src/database/migrations/` (5 arquivos `.sql` + `meta/`). Seed: `seed.ts` (2 tenants, usuários, times, papéis, empresas, contatos, funis, estágios, negócios, checklist, tarefas, convites, faturas, logs, notificações); `role-presets.ts` idempotente por tenant.

Permissões de domínio: `campaigns.view` / `campaigns.manage` (campanhas e conexões); `ia.use` / `ia.manage` (IA).

---

## 3. Fluxo A — Inbox (`/inbox`)

### 3.1 Arquitetura e endpoints

**Backend:** `InboxController` (`apps/api/src/inbox/inbox.controller.ts:68`) + `InboxService` (`apps/api/src/inbox/inbox.service.ts:103`), ambos sob `AuthGuard` + `RequirePermissionGuard('campaigns.view')`. Baileygate acessado via proxy HTTP `baileygate<T>` (linha 145) com `AbortSignal.timeout(BAILEYGATE_TIMEOUT_MS)`, headers `x-api-key` + `Idempotency-Key`; erros 401/404/429/502.

**Frontend:** `InboxPage.tsx` (904 linhas) desmembrada em 8 hooks customizados (`useInboxChatList`, `useInboxMessages`, `useInboxPolling`, `useInboxSend`, `useInboxSelection`, `useInboxMessageActions`, `useInboxComposer`, `useInboxDeepLink`) + componentes (`InboxContactPanel`, `InboxSyncBanner`, `InboxAvatar`, `InboxComposer`, `MessageBubble`, `ChannelSwitcher`, `UnifiedConversationList`).

**Comunicação:** polling REST apenas (chats 5s / mensagens 4s, backoff exponencial teto 30s, pausa aba oculta/offline, burst 500ms×6 após envio). **Não há SSE nem WebSocket** em nenhuma camada.

| Método | Caminho | Controller:linha | Service:linha | Descrição |
|--------|---------|------------------|---------------|-----------|
| GET | `/inbox/connections` | `listConnections` :73 | `listConnections` :116 | Lista conexões do tenant (escopo owner + `deletedAt` null) |
| GET | `/inbox/conversations` | `listAllConversations` :78 | `listAllConversations` :264 | Agregação omnichannel de todos os canais |
| GET | `/inbox/connections/:connectionId/chats` | `listChats` :87 | `listChats` :213 | Lista de chats de uma conexão |
| GET | `/inbox/connections/:connectionId/chats/:chatId/messages` | `listMessages` :97 | `listMessages` :356 | Mensagens de um chat (paginação `before`/`beforeId`) |
| POST | `/inbox/connections/:connectionId/chats/:chatId/messages` | `sendMessage` :110 | `sendText` :376 | Envio de texto |
| POST | `/inbox/connections/:connectionId/chats/:chatId/media` | `sendMedia` :123 | `sendMedia` :426 | Envio de mídia (FileInterceptor, 15MB) |
| POST | `/inbox/connections/:connectionId/messages/:messageId/edit` | `editMessage` :148 | `editMessage` :448 | Edição |
| POST | `/inbox/connections/:connectionId/messages/:messageId/delete` | `deleteMessage` :159 | `deleteMessage` :458 | Exclusão (revogação) |
| GET | `/inbox/unread` | `unreadSummary` :169 | `unreadSummary` :468 | Contador unread/chats por conexão |
| POST | `/inbox/connections/:connectionId/chats/:chatId/read` | `markRead` :175 | `markRead` :496 | Marca mensagens como lidas no Baileygate |
| GET | `/inbox/connections/:connectionId/sync` | `getSyncState` :188 | `getSyncState` :196 | Estado de sincronização do histórico |
| GET | `/inbox/connections/:connectionId/chats/:chatId/picture` | `getChatPicture` :197 | `fetchContactPicture` :201 | Foto de perfil (best-effort, erro→null) |
| GET | `/inbox/connections/:connectionId/groups` | `listGroups` :209 | `listGroups` :505 | Lista de grupos |
| GET | `/inbox/connections/:connectionId/media` | `media` :218 | `fetchMedia` :510 | Proxy de mídia Baileygate (Cache-Control 86400s) |
| POST | `/ai/baileygate` | `receiveBaileygate` :79 (AiController) | `BaileygateWebhookService.handle` :63 | Webhook de mensagens entrantes (HMAC, dedup) |

Validações de entrada: `chatIdSchema` max 160 chars; `messagesQuerySchema` limit 1-100, `before` positivo, `beforeId` max 256; `sendInboxMessageSchema` text 1-4096; `inboxReadSchema` ids[] 1-100 itens, cada um 1-256; `MAX_MEDIA_BYTES` 15MB no controller, 32MB no service.

### 3.2 Tabelas do banco (relevantes ao Inbox)

`apps/api/src/database/schema.ts`:

| Tabela | Linhas | Colunas-chave |
|--------|--------|---------------|
| `channel_connections` | 353-372 | id, tenantId, ownerId, name, instance, provider(`baileygate\|instagram`), baseUrl, aiAgentId, webhookSecret, apiKeyEncrypted, phone, color, status(`connected\|disconnected\|error\|connecting`), createdAt, deletedAt |
| `message_origins` | ~440 | id, tenantId, connectionId, providerMessageId, origin(`human\|ai\|campaign`), actorId, createdAt; índice único `(connectionId, providerMessageId)` |
| `ai_chat_state` | ~453 | id, tenantId, connectionId, chatId, contactId, agentId, mode(`off\|ai\|human\|handoff`), handoffReason, lastSeenProviderMsgId, lastIncomingAt, createdAt, updatedAt |
| `webhook_deliveries` | ~460 | id, tenantId, connectionId, providerMessageId, event, instance, receivedAt, processedAt, status(`received\|processed\|ignored\|failed`), error |
| `ai_llm_calls` | ~470 | log estruturado de chamadas LLM |
| `follow_ups` | ~475 | id, tenantId, connectionId, chatId, contactId, createdBy, message, runAt, status(`pending\|sending\|sent\|failed`), attempts, reason, createdAt |
| `contacts` | ~340 | id, tenantId, name, phone, type(`Lead\|Cliente`), documentType(`CNPJ\|CPF`), origin, empresa, etc. (sem coluna de foto) |

### 3.3 Fluxos detalhados

**Carregamento de conversas (`listAllConversations`, :264):** para cada conexão com `apiKeyEncrypted`, `Promise.all` de `[baileygate /chats?limit=offset+limit offset=0 q, groupSubjects, syncStateOf]`; `totalSum` = soma das páginas; `contactMatcher` (tail-9) resolve contato; filtra chats `@s.whatsapp.net`/`@lid`/`@g.us`; `isGroup` @g.us; `displayName` = grupo > contato CRM > whatsappName > telefone; ordena por `lastMessage.timestamp desc`; paginação **pós-merge** `slice(offset, offset+limit)`.

**`listChats` (:213):** paginação nativa do gate + enriquecimento com `avatarUrl`/`unreadCount` (código duplicado em ~250/252 e ~328/330).

**`listMessages` (:356):** valida `chatId` termina em `@s.whatsapp.net` ou `@lid`, depois `GET /v1/instances/{instance}/messages`; enriquece com `originsFor` (`message_origins`).

**`baileygate` proxy (:145):** fetch com `AbortSignal.timeout`; `x-api-key` descriptografada de `apiKeyEncrypted`; `Idempotency-Key` quando body.

**`fetchContactPicture` (:201):** `GET /v1/instances/:instance/contacts/{jid}/picture`; erro silencioso → `{avatarUrl: null}`.

**`markRead` (:496):** `POST /v1/instances/:instance/read {chatId, ids}`.

**`unreadSummary` (:468):** para cada conexão `GET /v1/instances/:instance/unread` soma `unread+chats`.

**`syncStateOf` (:184):** `GET /v1/instances/{instance}/sync`; `catch` silencioso → `undefined`.

**Frontend cache:** IndexedDB `avantcrm-inbox` (`inbox-cache.ts`: `getCachedMessages/putCachedMessages/fetchMediaCached`, `MAX_MSGS_PER_CHAT=150`, `MAX_MEDIA_CACHE=120`, best-effort, sem invalidação explícita ao marcar lida/enviar).

### 3.4 Filtros do inbox (frontend)

`listFilter`: `'todas' \| 'naoLidas' \| 'comIA' \| 'humano' \| 'comCRM' \| 'semCRM'`.
- `comIA`: `mode === 'ai'` estrito (exclui `human`/`handoff`/`off`).
- `humano`: `mode === 'human' || mode === 'handoff'`.
- `comCRM`: `!!contact`; `semCRM`: `!contact`.
- `naoLidas`: `unreadCount > 0`.

### 3.5 Webhook Baileygate e recebimento

`POST /ai/baileygate` (`@Public`, HMAC sha256 `timingSafeEqual` com `conn.webhookSecret`, dedup em `webhookDeliveries`, `delivery = deliveryId || envelope.id || providerMsgId || newId('whd')`); ignora `@g.us`/`@broadcast` (I9), exige `fromMe === false`; `handleIncoming → AiRunnerService.run` fire-and-forget. `I1`: se `conns.length !== 1` → 401 (ambiguidade legacy falha fechado). `B1`: fallback determinístico `deliveryId || envelope.id || providerMsgId` (nunca aleatório); retry com novo delivery colide no unique parcial.

---

## 4. Fluxo B — Campanhas (`/campanhas`)

### 4.1 Arquitetura e endpoints

**Backend:** `CampaignsController` (`apps/api/src/crm/campaigns.controller.ts`) + `CampaignsService` (`apps/api/src/crm/campaigns.service.ts`), guardas `AuthGuard` + `RequirePermissionGuard`; leitura `campaigns.view`, escrita `campaigns.manage`. Paralelo: `channel-connections` controller (`GET/POST` conexões, `GET/PATCH/DELETE` em `conexoes.controller.ts`).

Todas sob `@Controller('campaigns')`:

| Método | Caminho | Permissão | Ação no serviço |
|--------|---------|-----------|-----------------|
| POST | `/campaigns/csv-preview` | — | `previewCsv` |
| POST | `/campaigns` | manage | `createFromCsv` ou `createFromContacts` |
| GET | `/campaigns` | view | `listCampaigns` |
| GET | `/campaigns/:id` | view | `getCampaign` |
| PATCH | `/campaigns/:id` | manage | `updateCampaign` |
| DELETE | `/campaigns/:id` | manage (204) | `remove` |
| POST | `/campaigns/:id/pause` | manage | `pauseCampaign` |
| POST | `/campaigns/:id/resume` | manage | `resumeCampaign` |
| POST | `/campaigns/:id/recipients/:recipientId/generate` | manage | `generateRecipientMessage` (unitário/Regenerar) |
| POST | `/campaigns/:id/generate-pending` | manage | `generatePendingMessages` (fluxo unitário, limit default 50) |
| POST | `/campaigns/:id/generate-bulk` | manage | `generateBulkRecipientMessages` (lote) |
| POST | `/campaigns/:id/generate-bulk/cancel` | manage | `cancelBulkRecipientMessages` |
| POST | `/campaigns/:id/approve-all` | manage | `approveAllRecipients` |
| PATCH | `/campaigns/:id/recipients/:recipientId/review` | manage | `reviewRecipient` (individual) |
| GET | `/campaigns/:id/recipients` | view | `getRecipients` (paginado) |
| POST | `/campaigns/:id/sync-replies` | manage | `syncReplies` |
| GET | `/campaigns/:id/events` | view | `listCampaignEvents` |
| GET | `/campaigns/:id/funnel` | view | `getFunnelMetrics` (KPIs de funil) |

### 4.2 Tabelas do banco

| Tabela | Chaves/colunas relevantes | Linhas schema |
|--------|---------------------------|---------------|
| `campaigns` | id PK, tenantId, teamId, ownerId, connectionId→channel_connections, name, status(`generating\|awaiting_review\|running\|paused\|finished`), sourceType(`csv\|contacts`), dailyLimit (default 10), timezone (default `America/Sao_Paulo`), messageVariants (json string[]), aiAgentId, replyAiAgentId, sendMode(`template\|ai`), reviewMode(`required\|auto`), aiBriefing, startsAt, windowStartHour, windowEndHour, blockedUntil, skipLandlines, skipAlreadyMessaged, createdAt, updatedAt | 374-406 |
| `campaign_recipients` | id PK, campaignId→campaigns (cascade), contactId→contacts, phone, chatId, context(json), status(`pending\|sending\|sent\|delivered\|viewed\|failed\|replied\|awaiting_review\|rejected\|skipped`, default pending), attempts (default 0), chosenVariant, renderedMessage, reviewStatus(`none\|awaiting\|approved\|rejected`, default none), aiMessage, reviewedAt, repliedAt, providerMessageId, sentAt, deliveredAt, viewedAt, lastError | 408-433 |
| `campaign_events` | id PK, tenantId, connectionId, campaignId→campaigns, recipientId→campaign_recipients, providerMessageId, event(`sent\|delivered\|viewed\|replied\|failed\|skipped\|reviewed\|rejected`), source(`webhook\|worker\|manual`), occurredAt, payload(json); índice único `(connectionId, providerMessageId, event)` | 435-451 |
| `campaign_daily_usage` | campaign_id, day, attempts, sent (PK `(campaign_id, day)`) — migração `0000_blue_wither.sql` | migration 0000 |
| `channel_connections` | id, tenantId, ownerId, instance, provider(`baileygate\|instagram`), baseUrl, apiKeyEncrypted, phone, status, deletedAt | 353-372 |
| `ai_agents` | id, tenantId, ownerId, name, model, instructions, kbText, enabled | 453-471 |

Índices: `campaigns` (tenant, connection, status, owner, team); `campaign_recipients` (campaign, status, phone, uniq campaign+phone); `campaign_events` (campaign, occurredAt, provider, uniq conn+provider+event).

### 4.3 Fluxos detalhados

**Criação:** `createFromContacts` (:659) ou `createFromCsv` (:818, max 50.000 linhas, `phoneColumn` obrigatório). Valida conexão `connected` e agentes (`validateAiAgent`: `sendMode==='ai'` exige `aiAgentId`; `aiBriefing` exigido a menos que agente tenha `instructions`). `sourceType` `contacts` seleciona contatos via `inArray`+`scopeCondition`+tenant; `csv` lê arquivo via `csv-parse/sync` (5MB, cabeçalhos únicos). Normaliza telefone (dígitos 10 ou 11 → `55`+digits); `chatId` = `${normalized}@s.whatsapp.net`; `skipLandlines` salta `slice(4,5)==='3'`; status inicial `pending` (template) ou `generating` (IA).

**Geração de mensagens IA:** `buildCampaignAiPrompt` (CAMPAIGN_AI_SYSTEM anti-injeção + instruções agente + KB + contexto destinatário: nome, cargo, email, telefone, tipo_contato, origem, documento_tipo, cnpj/cpf, empresa, empresa_tipo). `generateRecipientMessage` (:1125): `reviewMode==='required'` → `awaiting_review`, senão `pending`+`approved`; não sobrescreve `sent`/`sending`. `generatePendingMessages` lote; `generatePendingForWorker` (:1161, limite 200).

**Revisão:** `reviewRecipient` (:1209) aprovar/rejeitar/editar; `approveAllRecipients` (:1231) transação; `getRecipients` (:1258) paginado/filtros. Nunca sobrescreve `reviewStatus==='approved'`; nunca mexe em `status==='sending'`.

**Scheduling:** `startsAt`, `windowStartHour`, `windowEndHour`, `timezone`, `dailyLimit`. `isWithinSendSchedule`: falso se `startsAt` futuro ou fora da janela.

**Envio (worker):** `CampaignsWorker` tick 10s (`setInterval 10_000`, `unref`, desabilitado em `NODE_ENV=test` ou `CAMPAIGN_WORKER_ENABLED=false`). `getRunnableCampaigns` filtra por schedule + `dailyLimit` + `innerJoin channelConnections`; `reservePendingForSending` claim `pending→sending` em transação; `markSent` grava `message_origins` (`origin='campaign'`) com `connectionId`/`tenantId` via JOIN (atribuição de campanha); `markFailed`/`markSkipped`; `incrementDailySent` (`campaignDailyUsage`); `checkAndUpdateCampaignStatus` → `finished` sem `pending`/`sending`/`awaiting_review`. `429` → `blockCampaign` + requeue `pending`; `422 UNREACHABLE_TARGET` → `markSkipped`; outro erro → `markFailed`. `recoverStuckSending` (:1461) move `sending`→`failed`.

**Sync de respostas:** `syncReplies` (:1472) poll gate `GET /v1/instances/:instance/chats/:chatId/messages?limit=50`, marca `replied` quando mensagem entrante `!fromMe` posterior a `sentAt`.

**KPIs/funil:** `getFunnelMetrics` groupBy status; `deliveryRate`, `viewRate`, `responseRate`.

**`generateBulkRecipientMessages` (:1604):** scope `all` (`pending\|failed\|awaiting_review`) ou `pending` apenas; exclui `reviewStatus==='approved'` e `status==='sending'`; concorrência controlada (default 4, max 8); limite default 200; `bulkJobs` Map em memória impede múltiplas execuções concorrentes por campanha (409 se ativo); cancel via `AbortController` (`cancelBulkRecipientMessages` :1689); `bulkJobs` não é persistido (perde jobs ao reiniciar a API).

---

## 5. Fluxo C — Conexões (Baileygate), Agentes IA (/team), Leads (/contacts) e Negócios/Funil (/funnel)

### 5.1 Baileygate — transporte e pareamento

**Arquivo:** `apps/api/src/crm/baileygate-pairing.ts` (+ `apps/api/src/crm/campaigns.service.ts` usa `pairingTransport`).

`BaileygateTransport`: cabeçalho `x-api-key`, timeout 20s.
- `createInstance(instance)` → `POST /v1/instances` `{instance}`
- `getInstance(instance)` → `GET /v1/instances/{instance}`
- `getQrSvg(instance, timeoutMs)` → `GET /v1/instances/{instance}/qr?format=svg&timeout={timeoutMs}` (`image/svg+xml`)
- `requestPairingCode(instance, phoneDigits)` → `POST /v1/instances/{instance}/pairing-code` `{phone}`

`QR_FRESH_MS = 25000`, `QR_WAIT_MS = 20000`. `normalizeInstance` (linha 95): `connected`/`qr`/`connecting`/`disconnected`; `asPhone` lê `phone`/`number`/`phoneNumber`. `ensureInstance` provisiona se ausente (404 → POST /v1/instances). Tratamento de erros: 404 = `notFound` (retryable, provisiona), 401/403 = `invalidKey`, 409 = `disconnected/noQrYet`. Mensagens pt-BR, nunca vaza stack nem chave.

**Endpoints de conexão** (todas em `campaigns.service.ts`, RBAC `scopeCondition` + `isNull(deletedAt)`):
- `GET /api/conexoes` → `listConnections`
- `GET /api/conexoes/:id` → `getConnection`
- `PATCH /api/conexoes/:id` → `updateConnection` (não mexe em credenciais)
- `DELETE /api/conexoes/:id` → `deleteConnection` (soft-delete `deletedAt`)
- `POST /api/conexoes/:id/restore` → `restoreConnection`
- `POST /api/conexoes/:id/sincronizar-telefone` → `syncPhone` (`GET /v1/instances/{instance}/`; lê `status` e `phone` shapes `{phone}`/`{number}`/aninhados; `disconnected` rebaixa; falha de rede `keepStatus`)
- `POST /api/conexoes/:id/qr` → `getPairingQr` (provisiona se ausente, devolve QR SVG + expiração)
- `GET /api/conexoes/:id/status` → `getPairingStatus` (polling leve)
- `POST /api/conexoes/:id/pairing-code` → `getPairingCode` (emite código, marca `pairingCodeIssued`, status `pairing`)

**Resolução da credencial** (`resolveApiKey`, :481): 1) `apiKeyEncrypted` descriptografado; 2) senão `serverBaileygateKey()`: `BAILEYGATE_DEFAULT_API_KEY` primeiro, senão chave de qualquer conexão Baileygate existente do tenant; 3) primeiro uso legado copia chave servidor para a linha (`encryptApiKey`).

**Aplicação de status** (`applyPairingStatus`, :550): `connected`→status+phone, limpa `pairingCodeIssued`; `disconnected`→status+`phone=null`, limpa `pairingCodeIssued`; `qr`/`pairing`→`connecting`.

### 5.2 Agentes IA (/team)

Tabela `ai_agents` (id, tenantId, ownerId, name, model, instructions, kbText, enabled). Endpoints `GET/POST/PATCH/DELETE /ai/agents` (`ia.manage`, `OriginGuard` nos mutantes); `POST /ai/agents/:id/knowledge` (FileInterceptor 15MB, pdf/docx/txt, `extractKnowledgeText`/`setKnowledgeText`/`clearKnowledge`, KB ≤ 120.000 chars). `PATCH /ai/connections/:connectionId` → `inbox.setConnectionAiAgent` + `worker.ensureWebhook`. `AiAgentsService`: `list/create/update/remove/getEnabledAgent/userDtoById/resolveAgentForOwner`.

### 5.3 IA de atendimento (ReAct)

`AiRunnerService` (`apps/api/src/ai/ai-runner.service.ts`): `MAX_STEPS=8`, `HISTORY_LIMIT=40`, `LLM_TIMEOUT_MS=60000`, `LLM_MAX_ATTEMPTS=3`, backoff 500→4000 ms. `DEFAULT_AI_BASE_URL='http://127.0.0.1:3102/v1'`, `DEFAULT_AI_API_KEY='avantcrm-local'`, modelo default `gemini/gemini-3.5-flash-lite` (`AI_MODEL`). `createCopilotCompletion` / `createOpenAiClient`. `TOOL_NAMES`: `send_text_message`, `create_contact`, `create_deal`, `add_note`, `mark_approved`, `schedule_follow_up`, `request_handoff`. `FIXED_SYSTEM` anti-injeção. `run(input, owner)`: aborta voo anterior para `connectionId:chatId`, `runId = deterministicRunId(connectionId, chatId, providerMsgId)` (idempotência `ai-run:<runId>:<seq>`), loop `runLoop`, último passo força `send_text_message` se nada enviado/não handoff, `isProcessing`/`cancel`.

**Webhook de recebimento:** `BaileygateWebhookService.handleIncoming` (:135) upsert `aiChatState`, cancela `followUps` pendentes, marca `campaignRecipients` `replied` (+`repliedAt`), atualiza `lastSeenProviderMsgId`/`lastIncomingAt`. Lógica de pin: `replyAiAgentId` da campanha pinna agente; `aiAgentId` da conexão é fallback; `mode` define se IA responde. `mode` ∈ `off|ai|human|handoff`.

**Copilot:** `POST /ai/chats/:connectionId/:chatId/copilot` (`ia.use`) → `AiCopilotService.copilot` (`suggest`/`analyze`/`rewrite`, leitura + sugestão, sem gravação).

**Follow-ups:** `POST/DELETE /ai/follow-ups` (`ia.use`) → criar/listar/cancelar; `AiWorker` tick 10s processa follow-ups vencidos (`processDueFollowUps`).

### 5.4 Leads (/contacts) e CRM

Tabela `contacts` (id, tenantId, name, phone, type `Lead|Cliente`, documentType `CNPJ|CPF`, origin default `'Direto'`, empresa, etc. — **sem coluna de foto**). Endpoints em `contacts.controller.ts`/`contacts.service.ts`. `contact_touches` registra último toque por canal. Lead pode virar contato a partir do chat (`POST /ai/chats/:conn/:chat/contact`, `ia.use`).

### 5.5 Negócios/Funil (/funnel)

Tabelas `funnels` (id, tenantId, name, dot), `stages` (id, tenantId, funnelId, name, position), `deals` (id, tenantId, contactId, stageId, ...), `products`. Endpoints `/api/funnels`, `/api/stages`, `/api/deals`. Seed: 3 funis (Comercial Região, Expansão & Carteira, Comercial Beta) e estágios (Prospecção, ...).

---

## 6. Pontos de maior blast radius

1. `CampaignsService` + `CampaignsWorker` — envio de campanhas (todos os destinatários).
2. `BaileygateWebhookService.handle` / `handleIncoming` — recebimento e ativação de IA em todos os chats WhatsApp.
3. `AiRunnerService.run` + `ai-tools.service.ts` — comportamento do agente e tools (envio, contatos, deals, agendamento, handoff).
4. `channelConnections.aiAgentId` / `campaigns.replyAiAgentId` / `aiChatState.mode` — quem responde automaticamente e em que modo (estado triplicado).
5. `campaign_recipients.*` — status de delivery de toda campanha.
6. `InboxService.baileygate proxy` — 19 callers; toda leitura/envio da inbox passa por aqui.

---

## 7. Débito técnico observado (evidências de código)

| # | Problema | Arquivo:linha |
|---|----------|---------------|
| 7.1 | Código duplicado: `listChats` enriquece `avatarUrl`/`unreadCount` em dois pontos | `inbox.service.ts` ~250/252 e ~328/330 |
| 7.2 | Estados duplicados: `channelConnections.aiAgentId`, `campaigns.replyAiAgentId`, `aiChatState.mode/agentId` concorrem na decisão de quem responde | `handleIncoming` ~113-114 |
| 7.3 | Consultas excessivas: `listAllConversations` chama gate `/chats` por conexão em paralelo sem cache de lista | `inbox.service.ts:264` |
| 7.4 | Requisições redundantes ao gate: `fetchContactPicture` rota separada do enriquecimento de `listChats` | `inbox.service.ts:201` vs `:213` |
| 7.5 | Gargalo de carregamento: merge de conversas em memória com paginação pós-merge `slice` | `inbox.service.ts:264` |
| 7.6 | Cache IndexedDB `avantcrm-inbox` sem invalidação explícita; `markRead` não invalida cache de mensagens | `inbox-cache.ts` (`MAX_MSGS_PER_CHAT=150`, `MAX_MEDIA_CACHE=120`) |
| 7.7 | `AiRunnerService.run` aborta voo anterior (gerações + `AbortController`) — correto para exclusão mútua por chat | `ai-runner.service.ts` |
| 7.8 | `CampaignsWorker`/`AiWorker` single-process sem líder-eleição; múltiplas instâncias de API duplicariam workers | `campaigns.service.ts` / `ai.worker.ts` |
| 7.9 | Webhook `@Public` protegido só por HMAC (`conn.webhookSecret` + `PUBLIC_BASE_URL`/`APP_ORIGIN`) | `ai.controller.ts:79` / `baileygate-webhook.service.ts:63` |
| 7.10 | `bulkJobs` Map em memória — perde jobs ao reiniciar a API | `campaigns.service.ts` |
| 7.11 | Migração `runCampaignStatusMigration` reconstrói `campaigns` positionalmente (risco NULL em `timezone NOT NULL`) | `database.ts:526-568` |
| 7.12 | Não há coluna de foto em `contacts` (limitação de modelo, não bug) | `schema.ts` tabela `contacts` |
| 7.13 | Não há WebSocket/SSE em nenhuma camada | grep negativo em `apps/` |

---

## 8. Testes existentes (baseline)

Vitest (api supertest; web jsdom + @testing-library/react) + Playwright E2E (7 specs). Scripts: `pnpm test` / `pnpm test:e2e`. Testes relevantes: `campaigns.service.test.ts` (origin=campaign), `CampaignsPage.test.tsx` (14 testes geração/regeneração em massa), `ai-states.test.ts` (erros pré-existentes linhas 162, 314), `ai.webhook.test.ts`, `InboxPage.test.tsx` (filtro Com IA + combinações origem×modo), `UnifiedConversationList.test.tsx`, `MessageBubble.test.tsx` (badges ai/campaign), `database.channel-connections.migration.test.ts` (`user_version` 12). Nenhuma execução feita nesta sessão → sem resultados/métricas de performance para reportar.
