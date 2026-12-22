# Copilot IA no Inbox — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development ou superpowers:executing-plans para implementar tarefa a tarefa. Steps usam checkbox (`- [ ]`).

**Goal:** Copiloto de IA no inbox (sugerir resposta, analisar conversa, melhorar texto) reutilizando o harness existente, com composer que morfa entre estados da IA e indicadores minimalistas.

**Architecture:** Um `AiCopilotService` fino que monta contexto/histórico com as funções atuais e chama o LLM uma vez (sem tools, sem envio); um endpoint Zod-validado; front com painel no `InboxContactPanel`, morph no `InboxComposer`, ponto de estado na lista/header e `spark` na bolha.

**Tech Stack:** NestJS + Drizzle/SQLite, React + Tailwind v4 (CSS transitions, sem libs novas), Zod em `packages/contracts`.

**Spec:** `docs/superpowers/specs/2026-12-19-inbox-copilot-design.md`

## Global Constraints
- Nunca enviar mensagem automaticamente; copilot só gera texto.
- Não tocar no loop ReAct (`AiRunnerService.run`), no worker, nem em `App.tsx`/`Rail.tsx`/`lib/api.ts`.
- `pnpm lint` sempre com `timeout 20s`; nunca `pnpm eslint`.
- Reusar: `createOpenAiClient` (exportar do runner), `dynamicContext`, `listMessages`, `originsFor`, `getState`.

## Review Focus
- Agente ausente/desabilitado → fallback sem KB, sem quebrar.
- Resposta `analyze` fora de JSON → fallback texto puro, nunca 500 por parse.
- Provedor lento/fora → 502 amigável; front mostra erro inline com retry.
- Digitar durante o morph → composer normal imediato, rascunho intacto.
- `processing` alternando rápido → sem flicker de layout (barra de altura fixa).

---

### Task 1: Contratos do copiloto
**Files:** Modify `packages/contracts/src/index.ts` (após `AiChatStateDto`, ~1433)
- [ ] Adicionar `aiCopilotActions`, `aiCopilotActionSchema` (`action`, `draft?` máx 4096; `draft` obrigatório quando `rewrite`), `AiCopilotResultDto`.
- [ ] Verificar: `pnpm --filter @avantcrm/contracts build` (ou typecheck do pacote).

### Task 2: Exportar cliente + retry reutilizável
**Files:** Modify `apps/api/src/ai/ai-runner.service.ts`
- [ ] Exportar `createOpenAiClient`; extrair/exportar `createCopilotCompletion(client, messages, signal)` mínimo (1 chamada, sem tools) reusando timeout/retry existentes (`envPositiveInt`, backoff). Não alterar `run()`/`createWithRetry` além do export.

### Task 3: `AiCopilotService` + endpoint
**Files:** Create `apps/api/src/ai/ai-copilot.service.ts`; Modify `ai.controller.ts`, `ai.module.ts`
- [ ] Serviço: `copilot(actor, connectionId, chatId, input)` → monta system+instruções/KB do agente (`getState` → `resolveAgentForOwner` quando há agentId; senão agente habilitado do actor ou `null`) + `dynamicContext` + histórico 40 rotulado; prompt por ação; parse JSON p/ `analyze` com fallback.
- [ ] Controller: `POST ai/chats/:connectionId/:chatId/copilot`, `@RequirePermission('ia.use')`, `@UseGuards(OriginGuard)`, `ZodValidationPipe(aiCopilotActionSchema)`.
- [ ] Module: registrar provider.
- [ ] Teste unitário do parse/fallback (`ai-copilot.service` spec ao lado, seguindo padrão dos specs vizinhos).

### Task 4: Cliente web + painel Copilot
**Files:** Create `apps/web/src/components/ai/CopilotPanel.tsx`; Modify `aiApi.ts`, `InboxContactPanel.tsx`
- [ ] `runCopilot(connectionId, chatId, action, draft?)` em `aiApi.ts`.
- [ ] Painel: 3 botões, estados loading/erro/resultado; props `{ connectionId, chatId, draft, handoffReason?, onUseSuggestion }`; análise com chips; renderizado no `InboxContactPanel` acima de follow-ups (só com permissão via prop `canUseAi`).

### Task 5: Morph do composer + fiação na página
**Files:** Modify `InboxComposer.tsx`, `InboxPage.tsx`, `styles/inbox.css`
- [ ] Prop opcional `aiPresence` no composer; barra morfa quando IA ativa e rascunho vazio/sem anexos/citação; pontos animados em processing; botão “Assumir conversa” via callback.
- [ ] Página: passar presença a partir de `selectedAiState`; `onTakeOver` = `setChatMode('human')`; `onUseSuggestion` = `handleTextChange(texto)`; pílula “IA pode sugerir…” ao chegar mensagem do cliente em modo não-IA.
- [ ] CSS: crossfade+blur 220ms, altura fixa, `prefers-reduced-motion` sem movimento.

### Task 6: Indicadores minimalistas
**Files:** Modify `UnifiedConversationList.tsx`, `InboxPage.tsx` (header), `MessageBubble.tsx`, `styles/inbox.css`, `styles/ai.css`
- [ ] Lista: ponto 8px no avatar (processing pulsa, handoff alerta), sem texto; `aria-label`/`title` completos.
- [ ] Header: ponto + `sr-only` label.
- [ ] Bolha: só `spark` com `aria-label`, sem “IA”.

### Task 7: Gates
- [ ] `timeout 20s pnpm lint`, `pnpm typecheck`, testes do escopo (`pnpm test` filtrado se houver script), build `contracts -> api -> web` se typecheck exigir.
