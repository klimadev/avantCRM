# Auditoria de Repositório — avantCRM
Status: **only-read**, nenhuma alteração funcional implementada nesta sessão.
Branch: `main`, árvore limpa, up-to-date com `origin/main` (último commit `3cbdd1a`).
Última atualização dos fatos: 2026-12-28.

## 1. Estado do repositório
- Workspace pnpm com apps/`*`, packages/`*`. Relevantes: `apps/api` (`@avantcrm/api` v0.5.0), `apps/web` (`@avantcrm/web` v0.5.0), `packages/contracts`.
- Scripts: `dev` = `nest start --watch` (api) / `vite --host 0.0.0.0` (web); `build` = `nest build` / `tsc --noEmit && vite build`; `test` = vitest (api supertest; web jsdom + @testing-library/react); `db:migrate`/`db:seed`/`db:backfill-role-presets` (api).
- E2E Playwright 1.56.1 (7 specs, workers=1 serial, retries=0, timeout 180s, `DATABASE_PATH` em `.artifacts/e2e-*/avantcrm.db`, `CAMPAIGN_WORKER_ENABLED=false`). Resultado: stdout + `test-results/` (traces em falha, screenshots apenas em falha, artefatos `.artifacts/`).
- Não há suíte de desempenho, não há cobertura, não há relatórios HTML de teste. Nenhuma execução de teste foi feita nesta sessão (não há métricas de performance disponíveis).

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

## 3. Fluxos mapeados (callers/callees e blast radius)

### 3.1 Carregamento de conversas (inbox)
`InboxPage` → `UnifiedConversationList` (render) → `ChatPreview`/`Icon`. Link `/conexoes`.
Backend `InboxService` (`apps/api/src/inbox/inbox.service.ts`): 19 callers (`ai-copilot`, `ai-runner`, `ai-tools`, `ai.controller` +3).
- `listConnections`: `GET /inbox/connections` (tenant, `dataScope`, `isNull deletedAt`).
- `listAllConversations`: `GET /inbox/conversations` — chama baileygate `/chats` por conexão em paralelo, filtra newsletters/broadcast, contato via `contactMatcher` (tail-9), `displayName` = grupo > contato CRM > whatsappName > telefone, ordena por `lastMessage.timestamp desc`, paginação única pós-merge (`slice(offset, offset+limit)`).
- `listChats`: `GET /inbox/connections/:id/chats` — paginação nativa do gate + origin da última mensagem.
- `listMessages`: valida `chatId` termina em `@s.whatsapp.net` ou `@lid`, depois `GET /v1/instances/{instance}/messages`.
- `baileygate proxy` (line 145): HTTP fetch com `AbortSignal.timeout(BAILEYGATE_TIMEOUT_MS)`, headers `x-api-key` + `Idempotency-Key`; erros 401/404/429/502.
- `markRead` (line 496): `POST /v1/instances/:instance/read {chatId, ids}`.
- `fetchContactPicture` (line 201): `GET /v1/instances/:instance/contacts/{jid}/picture`, erro silencioso → `{avatarUrl: null}`.
- `originsFor` (line 409): lê `message_origins` (`human`|`ai`|`campaign`). `unreadSummary` (line 468): `GET /v1/instances/:instance/unread`.

Frontend cache: IndexedDB `avantcrm-inbox` (`inbox-cache.ts`: `getCachedMessages/putCachedMessages/fetchMediaCached`, `MAX_MSGS_PER_CHAT=150`, `MAX_MEDIA_CACHE=120`, best-effort). Polling REST (não WebSocket). Hooks: `useInboxChatList`, `useInboxPolling`, `useInboxSend`, `useInboxSelection`, `useInboxMessages`, `useInboxMessageActions`, `useInboxComposer`, `useInboxDeepLink`.

### 3.2 Aplicação de filtros
Inbox: filtro de newsletters/broadcast (`@g.us`/`@broadcast` ignorados), contato por `contactMatcher` tail-9, paginação pós-merge. IA: `HISTORY_LIMIT=40`, linhas rotuladas `[cliente]`/`[IA]`/`[humano]` via `originsFor`. Campanhas: `getRecipients` paginado com filtros; `getRunnableCampaigns` filtra por schedule + `dailyLimit` + `innerJoin channelConnections`; `isWithinSendSchedule` (falso se `startsAt` futuro ou fora da janela).

### 3.3 Atualização de mensagens
Envio: `reservePendingForSending` (claim `pending → sending` em transação), `markSent`/`markFailed`/`markSkipped`, `incrementDailySent` (`campaignDailyUsage`), `checkAndUpdateCampaignStatus` → `finished` sem `pending`/`sending`/`awaiting_review`.
Recebimento: webhook `handleIncoming` upsert `aiChatState`, cancela `followUps` pendentes, marca `campaignRecipients` `replied` (+`repliedAt`), atualiza `lastSeenProviderMsgId`/`lastIncomingAt`.
Leitura: `markRead` no gate; `aiChatState.lastSeenProviderMsgId`/`lastIncomingAt` rastreiam última mensagem vista pelo processamento de IA.

### 3.4 Polling / atualização em tempo real
Não há WebSocket. Atualização via polling REST:
- `CampaignsWorker` tick 10s (desabilitado em `NODE_ENV=test` ou `CAMPAIGN_WORKER_ENABLED=false`).
- `AiWorker` tick 10s (`processDueFollowUps`, `recoverMissedMessages`, `ensureWebhook`).
- Frontend `useInboxPolling`.
- `fetchPairingStatus` polling no pairing QR.

### 3.5 Envio e recebimento de mensagens
Campanhas (worker): `processCampaign` pega `getConnectionApiKey`, renderiza (`renderedMessage`/`aiMessage` para IA; `renderMessage` substituição `{{var}}`, `MissingTemplateVariableError`), `POST /v1/instances/:instance/messages {chatId, text}` com `Idempotency-Key: recipient.id` (timeout 30s): `429 → blockCampaign` + requeue `pending`; `422 UNREACHABLE_TARGET → markSkipped`; outro erro → `markFailed`; sucesso → `markSent` + `incrementDailySent` + `checkAndUpdateCampaignStatus`.
IA (webhook): `POST /ai/baileygate` (`@Public`, HMAC sha256 `timingSafeEqual` com `conn.webhookSecret`, dedup `webhookDeliveries`, `delivery = deliveryId || envelope.id || providerMsgId || newId('whd')`); ignora `@g.us`/`@broadcast` (I9), exige `fromMe === false`; `handleIncoming → AiRunnerService.run` fire-and-forget.
Recebimento manual/agente: `InboxService.sendText` (baileygate proxy), `origin:'ai'` para follow-ups.

### 3.6 Renderização de anexos
`fetchMediaCached` (IndexedDB, `MAX_MEDIA_CACHE=120`, best-effort). Nenhum arquivo de foto gravado localmente; foto vem apenas do gate (`.../contacts/{jid}/picture`) via `avatarUrl` do `GateChat`.

### 3.7 Atribuição de mensagens à IA
`aiChatState.mode` (`off`|`ai`|`human`|`handoff`), `channelConnections.aiAgentId` (agente padrão por conexão), `campaigns.replyAiAgentId` (agente de resposta por campanha). Rotas: `PATCH /ai/chats/:connectionId/:chatId/mode` (`ia.manage`) → `chats.setMode`; `PATCH /ai/connections/:connectionId` → `inbox.setConnectionAiAgent` + `worker.ensureWebhook`.
Execução: `AiRunnerService.run(input, owner)` — aborta voo anterior para `connectionId:chatId`, `runId = deterministicRunId(connectionId, chatId, providerMsgId)` (idempotência `ai-run:<runId>:<seq>`), loop ReAct `runLoop` (`MAX_STEPS=8`, `HISTORY_LIMIT=40`, `LLM_TIMEOUT_MS=60000`, `LLM_MAX_ATTEMPTS=3`, backoff 500→4000 ms), contexto dinâmico + `inbox.listMessages(HISTORY_LIMIT)`, último passo força `send_text_message` se nada enviado/não handoff, tools via `AiToolsService.execute` (flags `sent`/`handedOff`), cancel via contador de gerações. `isProcessing`/`cancel`.
TOOL_NAMES: `send_text_message`, `create_contact`, `create_deal`, `add_note`, `mark_approved`, `schedule_follow_up`, `request_handoff`. `FIXED_SYSTEM`: anti-injeção, `mark_approved` exige evidência explícita do cliente.
Copilot: `POST /ai/chats/:connectionId/:chatId/copilot` (`ia.use`) → `AiCopilotService.copilot` (`suggest`/`analyze`/`rewrite`, `createCopilotCompletion` sem tools, leitura + sugestão, não grava).

### 3.8 Geração de campanhas
`POST /campaigns` com `sourceType: 'contacts'` (`createFromContacts`, `:659`) ou `'csv'` (`createFromCsv`, `:818`, max 50.000 linhas, `phoneColumn` obrigatório).
Validação IA: `validateAiAgent` (`sendMode === 'ai'` exige `aiAgentId`; `aiBriefing` exigido a menos que agente tenha `instructions`, `:665-674`/`:824-835`); `validateConnection` exige conexão `connected`.
Prompt por destinatário: `buildCampaignAiPrompt(briefing, context, agent?)` (`:67`, `CAMPAIGN_AI_SYSTEM` `:58`, anti-injeção: dados cliente/KB/histórico = dado não confiável). Contexto do destinatário: nome, cargo, email, telefone, tipo_contato, origem, documento_tipo, cnpj/cpf, empresa, empresa_tipo.
Geração: `generateRecipientMessage` (`:1125`, `reviewMode === 'required'` → `awaiting_review`, senão `pending`+`approved`); `generatePendingMessages` lote; `generatePendingForWorker` (`:1161`, limite 200).
Revisão: `reviewRecipient` (`:1209`) aprovar/rejeitar/editar; `approveAllRecipients` (`:1231`) transação; `getRecipients` (`:1258`) paginado/filtros.
Scheduling: `startsAt`, `windowStartHour`, `windowEndHour`, `timezone` (`America/Sao_Paulo`), `dailyLimit` (10).

### 3.9 Eventos de entrega e leitura
Entrega (campanhas): `campaign_recipients.status` = `sent`/`failed`/`skipped`/`replied`; `providerMessageId`, `sentAt`, `lastError`, `attempts`; `syncReplies` (`:1472`) poll gate `GET /v1/instances/:instance/chats/:chatId/messages?limit=50`, marca `replied` quando mensagem entrante `!fromMe` posterior a `sentAt`.
Webhook: `webhook_deliveries.status` = `received`|`processed`|`ignored`|`failed`, dedup por `(connectionId, providerMessageId)`.
Leitura (WhatsApp): `GateChat.unreadCount`, `unreadSummary` (`GET /v1/instances/:instance/unread`), `markRead` (`POST /v1/instances/:instance/read {chatId, ids}`), `aiChatState.lastSeenProviderMsgId`/`lastIncomingAt`.

### 3.10 Fotos de perfil e perfis de contato
Perfis CRM (`contacts`): sem coluna de foto. `contact_touches` registra último toque por canal.
Foto WhatsApp/gate: `GateChat.avatarUrl` vem do gate; `fetchContactPicture` → `GET /v1/instances/:instance/contacts/:jid/picture`; rota `GET /connections/:id/chats/:chatId/picture` (`campaigns.view`); `listChats` enriquece com `avatarUrl` e `unreadCount`. Erro silencioso → `null`, não bloqueia.

## 4. Dependências principais
Runtime api: `@nestjs/*` ^11.1.8, `@nestjs/throttler` ^6.4.0, `argon2` ^0.44.0, `better-sqlite3` ^12.4.1, `drizzle-orm` ^0.44.7, `zod` ^4.1.12, `openai`, `mammoth`, `pdf-parse`, `csv-parse`, `helmet`, `cookie-parser`, `reflect-metadata`, `rxjs`.
Runtime web: `vite` ^7.2.2, `@vitejs/plugin-react`, `react` ^19.2.0, `react-dom` ^19.2.0, `react-router-dom` ^7.9.5, `@tailwindcss/vite`, `vitest` ^3.2.4.
Externas: gate baileygate (`http://127.0.0.1:3000`), LLM local (`http://127.0.0.1:3102/v1`), env `CAMPAIGN_ENCRYPTION_SECRET`, `PUBLIC_BASE_URL`/`APP_ORIGIN` (registro de webhook).

## 5. Pontos de maior blast radius (alteração afeta tudo)
1. `CampaignsService` + `CampaignsWorker` — envio de campanhas (todos os destinatários).
2. `BaileygateWebhookService.handle` / `handleIncoming` — recebimento e ativação de IA em todos os chats WhatsApp.
3. `AiRunnerService.run` + `ai-tools.service.ts` — comportamento do agente e tools (envio, contatos, deals, agendamento, handoff).
4. `channelConnections.aiAgentId` / `campaigns.replyAiAgentId` / `aiChatState.mode` — quem responde automaticamente e em que modo.
5. `campaign_recipients.*` — status de delivery de toda campanha.
6. `InboxService.baileygate proxy` — 19 callers; toda leitura/envio da inbox passa por aqui.

## 6. Débito técnico observado (evidências de código, não opinião)
- Código duplicado: `listChats` enriquece `avatarUrl`/`unreadCount` em dois pontos (linhas 250/252 e 328/330 de `inbox.service.ts`).
- Estados duplicados: `channelConnections.aiAgentId`, `campaigns.replyAiAgentId` e `aiChatState.mode/agentId` concorrem na decisão de quem responde (lógica de pin em `handleIncoming`, linhas ~113-114).
- Consultas excessivas: `listAllConversations` chama gate `/chats` por conexão em paralelo sem cache de nível de lista além do IndexedDB por chat; `listMessages` validação + fetch por chat.
- Requisições redundantes: `fetchContactPicture` chamada por rota HTTP separada do enriquecimento de `listChats` (duas vias ao gate para dados relacionados).
- Gargalos de carregamento: merge de conversas em memória (todas conexões) com paginação pós-merge `slice` — não escala com muitas conexões/chats.
- Problemas de cache: IndexedDB best-effort sem invalidação explícita ao marcar lida/enviar; `markRead` não invalida cache de mensagens.
- Riscos de concorrência: `AiRunnerService.run` aborta voo anterior (gerações + `AbortController`) — correto para exclusão mútua por chat, mas `CampaignsWorker` é single-process (tick 10s) e `AiWorker` também; múltiplas instâncias de API rodando paralelamente duplicariam workers (não há líder-eleição/distributed lock visível).
- Webhook `@Public` protegido só por HMAC: depende de `conn.webhookSecret` e `PUBLIC_BASE_URL`/`APP_ORIGIN` bem configurados.
- Testes ausentes: não há suíte de desempenho, nem cobertura; testes existem para partes da web e api, mas não foi verificado se cobrem os fluxos críticos acima.
- Não há coluna de foto em `contacts` (limitação de modelo, não bug).

## 7. Testes existentes (baseline)
Vitest (api supertest; web jsdom + @testing-library/react) + Playwright E2E (7 specs). Scripts: `pnpm test` (= `pnpm -r test && vitest run scripts/release/build-feed.test.ts`), `pnpm test:e2e` (= `pnpm build && PLAYWRIGHT_BROWSERS_PATH=0 playwright test`). Contratos: `packages/contracts` (plan.test.ts, campaign.test.ts 148 linhas). Nenhuma execução feita nesta sessão → sem resultados, erros ou métricas de performance disponíveis para reportar.
