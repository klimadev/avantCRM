# Product Brief — avantCRM

## 1. Produto
avantCRM é um CRM multi-tenant com sistema de prospecção por WhatsApp. Combina gestão de contatos/empresas/funis/negócios/tarefas com envio de campanhas em massa, atendimento conversacional assistido por IA e painel de administração de plataforma (tenants, usuários, papéis, convites, faturas, auditoria, quotas).

Evidence: `apps/api/src/database/schema.ts` (36 tabelas Drizzle), `apps/api/src/app.module.ts` (19 módulos de feature + DatabaseModule/CommonModule globais).

## 2. Stack e arquitetura real
| Camada | Tecnologia | Arquivo de config |
|---|---|---|
| Backend | NestJS ^11.1.8, TypeScript, ESM | `apps/api/nest-cli.json`, `apps/api/package.json` |
| Banco | SQLite único (arquivo) via better-sqlite3 ^12.4.1 + drizzle-orm ^0.44.7 | `apps/api/drizzle.config.ts` (`DATABASE_PATH ?? ./data/avantcrm.db`), `apps/api/src/database/database.ts` |
| Frontend | Vite ^7.2.2, React ^19.2.0, react-router-dom ^7.9.5, Tailwind v4 (`@tailwindcss/vite`), sem shadcn/ui | `apps/web/vite.config.ts`, `apps/web/package.json` |
| Contratos compartilhados | Zod schemas | `packages/contracts` |
| Comunicação web→api | `apiRequest()` (fetch, `credentials:'include'`, cookies), Vite proxy `/api → http://127.0.0.1:3000` | `apps/web/src/lib/api.ts`, `apps/web/vite.config.ts` |
| Prefixo API | `/api` | `apps/api/src/main.ts` |

Portas padrão: API `:3000` (`PORT ?? 3000`), Web `:5173`, gate WhatsApp "baileygate" `:3000` (`BAILEYGATE_BASE_URL=http://127.0.0.1:3000`), LLM local `:3102/v1` (`http://127.0.0.1:3102/v1`).

## 3. Integrações externas (baileygate e IA)
- **baileygate** (gate WhatsApp local): `/v1/instances`, `/qr`, `/pairing-code`, `/messages`, `/read`, `/contacts/{jid}/picture`, `/unread`, `/v1/webhooks`. Chave: `BAILEYGATE_DEFAULT_API_KEY` ou descriptografada da conexão (`apps/api/src/crm/baileygate-pairing.ts`).
- **IA**: cliente OpenAI-compatível `createOpenAiClient()` base `http://127.0.0.1:3102/v1`, key `avantcrm-local`, modelo default `gemini/gemini-3.5-flash-lite` (sobrescrito por `AI_MODEL`). Telemetria em `ai_llm_calls` (nunca lança exceção). Fonte: `apps/api/src/ai/ai-runner.service.ts` (line ~136).
- Criptografia de API keys: AES-256-GCM via `scryptSync(process.env.CAMPAIGN_ENCRYPTION_SECRET, 'avantcrm-campaign-salt', 32)` — exige env `CAMPAIGN_ENCRYPTION_SECRET`. Fonte: `apps/api/src/common/crypto.ts`.

## 4. Domínio de dados (tabelas-chave do schema)
`tenants`, `teams`, `roles`, `users`, `companies`, `contacts`, `contactTouches`, `funnels`, `stages`, `deals`, `products`, `tasks`, `taskSubtasks`, `invites`, `invoices`, `auditLogs`, `tenantUsage`, `channelConnections`, `campaigns`, `campaignRecipients`, `campaignDailyUsage`, `aiAgents`, `aiChatState`, `messageOrigins`, `followUps`, `webhookDeliveries`, `aiLlmCalls`.

Pontos de atenção no modelo:
- `contacts` tem `type` (`Lead` | `Cliente`), `documentType` (`CNPJ` | `CPF`), `origin` (default `'Direto'`). **Não há coluna de foto no CRM** — foto de perfil vem apenas do gate WhatsApp (`GateChat.avatarUrl`).
- `campaignRecipients.status`: `pending` | `sending` | `sent` | `failed` | `replied` | `awaiting_review` | `rejected` | `skipped`; `reviewStatus`: `none` | `awaiting` | `approved` | `rejected`; unique `(campaignId, phone)`.
- `aiChatState.mode`: `off` | `ai` | `human` | `handoff`.
- `messageOrigins.origin`: `human` | `ai` | `campaign`.

## 5. Funcionalidades existentes (evidenciadas por código)
- **Multitenant + admin de plataforma**: tenants, equipes, papéis (role-presets idempotentes), usuários, convites, faturas, logs, notificações, `auditLogs` (interceptor global `AuditInterceptor` com rastreio de impersonação), `QuotaService` (402 `QUOTA_EXCEEDED`, `tenantUsage` por dia).
- **CRM**: contatos, empresas, funis/estágios com catálogo de checklist e requisitos de estágio, negócios, produtos, tarefas e subtarefas com timer.
- **Inbox unificado**: lista de conversas mesclada entre conexões WhatsApp (paginação única pós-merge), thread por chat, busca rápida, seleção de contato, trabalho split-screen (fila de leads à esquerda, workbench imersivo à direita com balão estilo WhatsApp, chips de variáveis dinâmicas, atalhos de ação rápida).
- **Campanhas/prospecção**: criação a partir de contatos (`createFromContacts`, `campaigns.service.ts:659`) ou CSV (`createFromCsv`, `:818`, max 50.000 linhas); destinatários com status e review; aprovação individual (`reviewRecipient`, `:1209`) e em lote (`approveAllRecipients`, `:1231`, transação `pending`+`approved`, campanha `awaiting_review → running`); agendamento (`startsAt`, `windowStartHour`, `windowEndHour`, `timezone` default `America/Sao_Paulo`, `dailyLimit` default 10); envio com `Idempotency-Key`, bloqueio por `429` (`blockCampaign`, `:1446` + requeue), `422 UNREACHABLE_TARGET → skipped`, recuperação de `sending` travado (`recoverStuckSending`, `:1461`), sync de respostas (`syncReplies`, `:1472`).
- **Conexões WhatsApp**: criar instância, pareamento QR/código (`BaileygateTransport`, `baileygate-pairing.ts`), sincronizar telefone, status, QR com versão (`qrVersion` = sha256 slice 16), `QR_WAIT_MS=20000`, `QR_FRESH_MS=25000`.
- **IA de atendimento**: modo `off|ai|human|handoff` por chat; agentes com knowledge base (KB ≤ 120.000 chars, PDF/DOCX/TXT via `knowledge.ts`); shadow user `ai-<uuid>@avantcrm.local`; loop ReAct (`AiRunnerService`, `MAX_STEPS=8`, `HISTORY_LIMIT=40`, `LLM_TIMEOUT_MS=60000`, `LLM_MAX_ATTEMPTS=3`, backoff 500→4000 ms); 7 tools (`send_text_message`, `create_contact`, `create_deal`, `add_note`, `mark_approved`, `schedule_follow_up`, `request_handoff`); copilot `suggest/analyze/rewrite` (leitura + sugestão, sem gravação); follow-ups agendados; recuperação de mensagens perdidas; agenda (tarefas + follow-ups na janela).
- **Webhook WhatsApp**: `POST /ai/baileygate` (`@Public`), HMAC sha256 `timingSafeEqual` com `conn.webhookSecret`, dedup em `webhookDeliveries`, roteamento `handleIncoming → AiRunnerService.run` (fire-and-forget, erro logado). Registro do webhook no gate via `AiWorker.ensureWebhook` (requer `PUBLIC_BASE_URL`/`APP_ORIGIN`).
- **Entrega e leitura**: `campaign_recipients` (`providerMessageId`, `sentAt`, `lastError`, `attempts`); `webhook_deliveries` (`received|processed|ignored|failed`); `markRead` (`POST /v1/instances/:instance/read {chatId, ids}`); `unreadSummary`; `aiChatState.lastSeenProviderMsgId` / `lastIncomingAt`.
- **Fotos de perfil**: apenas via gate (`GET /v1/instances/:instance/contacts/:jid/picture`), rota `GET /connections/:id/chats/:chatId/picture` (`campaigns.view`), enriquece `listChats` com `avatarUrl`. Erro silencioso → `avatarUrl: null` (não bloqueia).
- **Segurança**: `OriginGuard` global (403 origem não permitida contra `APP_ORIGIN`/`CORS_ORIGIN`/host), `RequirePermissionGuard` por ação, `AuthGuard`, webhook `@Public` protegido só por HMAC.

## 6. O que NÃO existe (não inventar)
- Não há WebSocket; atualização da inbox é polling REST.
- Não há shadcn/ui; componentes são feitos à mão (`Sheet`, `Ui`, `DataTable`, `Icon`).
- Não há coluna de foto em `contacts` (CRM); não há upload/local de arquivo de foto.
- Não há suíte de desempenho, nem cobertura de testes, nem relatórios HTML de teste.
- Não há migração em andamento; a regra do produto é NÃO reescrever módulos inteiros por preferência arquitetural.
