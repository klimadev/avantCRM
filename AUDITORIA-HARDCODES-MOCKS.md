# Checklist de Auditoria — Hardcodes, Mocks e Fakes

> Auditoria de runtime (API + Web). Itens abaixo auditados e corrigidos. Falsos positivos preservados (reavaliados): `apps/api/src/database/seed.ts` (seed dev-only, agora com guard de produção), `scripts/release/build-feed.ts`/`release-feed.json` (changelog gerado), preview cosmético de campanha (`wa-meta 14:32 ✓✓`), texto default de `CampaignWizardSheet`, provedores `(em breve)` desabilitados, rascunhos/outbox/cache do inbox, `Math.random()` para variante de campanha.

Placar inicial: 0 CRÍTICOS · 16 ALTOS · 22 MÉDIOS · 13 BAIXOS · 2 observações de segurança.
Placar final: todos os itens auditados corrigidos ou reavaliados como dado real/derivado.

## ALTOS

### Financeiro (feature nova, uncommitted)
- [x] `apps/web/src/components/finance/data/financeData.ts` — `TODAY_ISO = '2026-12-31'` fixo. → `todayIso()` dinâmico.
- [x] `apps/web/src/components/finance/FinanceCalendar.tsx` — `PRESETS`/`anchorMonth` fixos em dez/2026. → derivados de `new Date()`.
- [x] `apps/web/src/components/finance/hooks/useFinanceWorkspace.ts` — `dateRange` fixo dez/2026; `undoLast` placebo; toasts fabricados no cliente. → `currentMonthRange()`, undo removido, toast usa recibo do servidor.
- [x] `apps/web/src/components/finance/FinanceBento.tsx` — `+18,4%` fixo; gauge sempre 100% (4 arcos cheios); MRR sem normalizar frequência; contadores incluíam pausados/quitados. → `netGrowthPct` das séries, gauge proporcional, `monthlyEquivalentCents`, filtros ativos/abertos.
- [x] `apps/web/src/components/finance/FinanceStatement.tsx` — placeholder `100.000+`. → texto neutro.
- [x] `apps/web/src/components/finance/FinanceToast.tsx` + `FinanceWorkspace.tsx` — botão Desfazer placebo. → removido.

### CRM / Web
- [x] `apps/web/src/pages/LeadWorkspacePage.tsx:171-174` — botões sem `onClick`. → WhatsApp/Ligação/E-mail com `href` real + `recordTouch`; Nota registra toque real.
- [x] `apps/web/src/pages/LeadWorkspacePage.tsx:385-413` — `NotasSection` renderiza deals como notas fabricadas. → notas reais de `workspace.notes` (toques canal `'Nota'`).
- [x] `apps/web/src/components/Layout.tsx` + `apps/web/src/styles/shell.css:211` — `shell-utilities-hidden` esconde `TaskDock`/`NotificationsBell`/menu da conta. → utilitários expostos no shell.
- [x] `apps/web/src/pages/contacts/ContactDetail.tsx` — follow-up e nota fabricados. → follow-up cria `TaskDto` real via `POST /api/tasks` no negócio aberto; nota registra toque real.
- [x] `apps/web/src/pages/contacts/ContactsList.tsx` — summary fallback fabricado. → removido; exibe apenas resumo real do toque.

### API
- [x] `apps/api/src/onboarding/onboarding.service.ts` — `hasInboxReply` predicado fake. → consulta real em `messageOrigins`.
- [x] `apps/api/src/platform/platform.service.ts` — faturamento sem lastro no seed. → `updateTenant` gera invoice PENDENTE real do mês corrente (idempotente por tenant+mês) ao ativar/renovar tenant `EM DIA` com `mrrCents > 0`.
- [x] `apps/api/src/crm/campaigns.service.ts` — `baseUrl` IP fixo `177.153.38.26:3000`; `resolveApiKey` cross-tenant (`serverBaileygateKey`). → `BAILEYGATE_BASE_URL`/loopback local e chave escopada ao tenant.
- [x] `apps/api/src/ai/ai-tools.service.ts` — telefone fake no funil. → telefone/contato/deal/funil resolvidos de dados reais.

## MÉDIOS

### Financeiro
- [x] `apps/api/src/finance/finance.service.ts` — `pay-installment` somava +30 dias fixo. → `addMonthsIso` de calendário.
- [x] `apps/api/src/finance/finance.service.ts` — `anticipate-installment` com fallback implícito. → `if` explícito + 400.
- [x] `financeData.ts` / `FinanceSheet.tsx` / `FinanceRecurrenceDto` — `Personalizada: 45` duplicado. → `intervalDays` custom no schema/contracts/UI, `frequencyHint`.
- [x] `FinanceActionResultDto` — retorno só `{ok:true}`. → `message` canônica do servidor nos actions.

### Web
- [x] `apps/web/src/components/UnifiedConversationList.tsx` — filtro/favoritos fabricados. → filtro real com chips (Tudo/Não lidas/Favoritas/Grupos) + contagens e persistência de favoritos.
- [x] rota `/sandbox/composer` / `ComposerSandboxPage.tsx` — página sandbox. → remover página, rota e entradas do Layout.
- [x] `apps/web/src/components/shell/TaskDock.tsx` — teto fixo de 4h. → progresso baseado em `durationHours` real da tarefa.
- [x] `apps/web/src/components/tasks/TasksViews.tsx` — Gantt com datas fixas. → janela e grade derivadas de `startHour`/`durationHours` das tarefas.
- [x] `apps/web/src/components/ai/AiAgentModal.tsx` — campo Modelo fabricado. → seleção removida; modelo vem do servidor (`AI_MODEL`) ou do agente, exibição somente leitura.
- [x] `apps/web/src/pages/campaigns/CampaignWizardSheet.tsx` — `14:32` e fallbacks de campos. → reavaliado: `14:32 ✓✓` é preview cosmético; fallbacks são defaults seguros de formulário/amostra vazia, sem fabricar dados de cliente/servidor.
- [x] `apps/web/src/components/base/CompanyFormModal.tsx` — BrasilAPI / `razao_social`. → usa `razao_social ?? nome`.
- [x] `apps/web/src/components/team/RolesPanel.tsx` — 4 permissões faltando. → adicionadas `campaigns.view`, `campaigns.manage`, `ia.manage`, `ia.use`.

### API
- [x] `apps/api/src/ai/ai-chats.service.ts` — stub `taskContactsByIds`. → join real tasks→deals.
- [x] `apps/api/src/ai/ai.worker.ts` — `void failed`. → código morto (`webhookDeliveries`) removido.
- [x] `apps/api/src/ai/ai-runner.service.ts` — defaults LLM. → removidos; modelo via `AI_MODEL`/agente e cliente só com `OPENAI_API_KEY`+`OPENAI_BASE_URL`.
- [x] `apps/api/src/ai/ai-tools.service.ts` — funil default. → usa funil/etapa reais do tenant.
- [x] `apps/api/src/onboarding/onboarding.service.ts` — `hasCampaign` status. → condicionado a `canWhatsApp` e consulta real de campanhas.
- [x] `apps/api/src/common/audit.interceptor.ts` — lista fixa + logs de seed. → `deriveAction` dinâmico para mutações não mapeadas.
- [x] `apps/api/src/notifications/notification.service.ts` + `apps/api/src/tasks/tasks.service.ts` — notify. → notificações reais `TASK_ASSIGNED`/`TASK_COMPLETED`; subtarefas filtradas por `taskIds`.

## BAIXOS
- [x] `apps/api/src/auth/registration.service.ts` / `auth.service.ts` — limites fixos. → `planDefaults`/`defaultTrialDays` em contracts.
- [x] `apps/api/src/inbox/inbox.service.ts` — catches silenciosos. → `Logger.warn` com contexto.
- [x] `apps/api/src/ai/ai-agents.service.ts` — email fake. → derivado do domínio do owner (`ai-${userId}@${domain}`); `model` opcional com validação de `AI_MODEL`.
- [x] `apps/api/src/ai/ai-runner.service.ts` — `result ?? { ok: true }`. → lança erro se tool retornar `undefined`.
- [x] `apps/web/src/components/CreateDealDrawer.tsx` / `FunnelConfigDrawer.tsx` — etapas hardcoded. → `defaultFunnel` compartilhado em contracts.
- [x] `apps/api/src/releases/releases.service.ts` — fallback versão / `COMMIT_SHA`. → reavaliado/preservado: `feed.currentVersion` e `COMMIT_SHA null` cobertos por teste de contrato do release feed.
- [x] `apps/api/src/dashboard/dashboard.service.ts` — `score = conversionRate`. → reavaliado: derivado real da taxa de conversão (não é dado fabricado).
- [x] `apps/api/src/finance/finance.service.ts` — fallback de antecipação no workspace. → `installmentNumbers` valida e lança 400 se inválido.
- [x] `apps/api/src/database/seed.ts` — guard de produção. → bloqueia `NODE_ENV=production` salvo `SEED_ALLOW_PRODUCTION=true`.
- [x] `apps/web/src/pages/contacts/ContactsList.tsx` — seleção em massa morta + filtro "Sem retorno 7d". → botão "Excluir selecionados" ligado a `onDeleteMany`; `isStale` trata nunca tocado como sem retorno.
- [x] `apps/web/src/pages/ContactsPage.tsx` — `recordTouch` catch/timeout. → usa timestamp/canal reais do servidor e mostra erro via toast.
- [x] `apps/web/src/pages/LeadWorkspacePage.tsx` — botões sem `onClick` (detalhe adicional). → ações reais com registro de toque.

## Segurança
- [x] `apps/api/src/tasks/tasks.service.ts:295-297` — filtro de tenant em subtarefas. → subtarefas filtradas por tenant + `taskIds`.
- [x] `apps/api/src/cnpj-integration/cnpj-integration.controller.ts` — `AuthGuard` ausente. → `@UseGuards(AuthGuard)` adicionado.
