# Copilot IA no inbox — desenho aprovado (Abordagem A)

## Intenção
Dar ao atendente humano um copiloto dentro do inbox que sugere respostas, analisa a conversa e melhora o texto digitado — sem nunca enviar nada sozinho — e tornar a presença da IA legível e minimalista: o composer morfa entre estados e a chat list mostra só um ponto de estado.

## Reuso (provado por mapeamento, não suposto)
- Cliente OpenAI + retry com teto dobrado + telemetria `ai_llm_calls`: `apps/api/src/ai/ai-runner.service.ts` (`createOpenAiClient`, `createWithRetry` privado).
- Contexto dinâmico (contato/deal aberto/follow-up): `AiToolsService.dynamicContext` (`ai-tools.service.ts:461`).
- Histórico rotulado `[cliente]/[humano]/[IA]`: `InboxService.listMessages` + `originsFor` (`inbox.service.ts:356,409`), limite 40.
- Agente do chat: estado `aiChatState` via `AiChatsService.getState` (modo, agentId, contactId, processing, handoffReason).
- Front: `setDraft(texto)` já habilita envio e persiste rascunho (`useInboxComposer`); `PATCH .../mode` assume a conversa; `aiStates` em lote alimenta a lista; `Icon name="spark"` já é o glifo da IA; tokens/easing em `inbox.css`/`ai.css`.

## O que é novo (mínimo)
1. `packages/contracts`: `aiCopilotActionSchema` (`suggest|analyze|rewrite`), `AiCopilotResultDto` (`{ action, text, summary?, intent?, sentiment?, nextStep? }`). `text` é sempre o rascunho utilizável; para `analyze`, `text` = resumo.
2. `AiCopilotService` (novo, fino): monta system prompt de copiloto (assistant-side, sem tools, sem envio) + instruções/KB do agente vinculado + `dynamicContext` + histórico; chama o LLM **uma vez** via cliente exportado pelo runner; devolve texto puro. Reusa o retry exportando-o.
3. Endpoint `POST /ai/chats/:connectionId/:chatId/copilot` (`ia.use` + OriginGuard), body validado por Zod.

## Comportamento
- `suggest`: rascunho de resposta à última mensagem do cliente, na voz do agente.
- `analyze`: `text`=resumo (2-3 frases), `intent`/`sentiment` curtos, `nextStep` acionável. Formato JSON estrito no prompt; parse defensivo com fallback para texto puro.
- `rewrite`: melhora o `draft` enviado (exige texto não vazio).
- Nunca envia mensagem, nunca executa tool de CRM, nunca altera `mode`. Sem agente vinculado ao chat: usa o agente habilitado do dono (`getEnabledAgent` via owner do actor quando houver agente único) e, sem nenhum, instruções genéricas curtas (system prompt cobre).
- Erro do provedor → `502` com mensagem amigável (não vaza detalhe do provedor).

## Frontend
- **Composer morph** (`InboxComposer`): nova prop opcional `aiPresence?: { processing: boolean; agentName: string | null; onTakeOver?: () => void }`. Quando presente **e** `draft` vazio **e** sem anexos/citação, o composer vira barra única: `spark` + “IA aguardando nova mensagem” (ou “IA respondendo…” com três pontos quando `processing`), botão “Assumir conversa” (1 clique → `PATCH mode=human` via callback da página). Qualquer digitação/anexo devolve o composer normal na hora. Transição CSS: crossfade+blur 220ms simultâneo (saída e entrada juntas), `prefers-reduced-motion` sem movimento.
- **Chat list minimalista** (`UnifiedConversationList`/`ChatPreview`): sai o texto do chip; fica ponto 8px sobre o avatar, cor por estado (processing pulsa com accent; aguardando neutro; handoff alerta), `aria-label` completo preservado, `title` com o texto.
- **Header da thread**: texto de `inbox-thread-ai-state` some; fica ponto + `sr-only` com o label (o `role="status"` continua anunciando). O select de modo permanece (controle, não indicador).
- **Bolha**: badge “IA” vira só o `spark` (10px, `aria-label="Mensagem da IA"`), sem texto.
- **Painel Copilot** (`components/ai/CopilotPanel.tsx`, montado no `InboxContactPanel`): três ações — Sugerir resposta / Analisar conversa / Melhorar meu texto — com loading, erro inline e resultado. “Usar no rascunho” = `onUseSuggestion(text)` → `setDraft` na página. Análise mostra resumo + chips intenção/sentimento + próximo passo; em handoff, exibe `handoffReason`.
- **Pílula de sugestão**: acima do composer, quando chega mensagem nova do cliente em modo `human`/`off` com IA disponível, mostra “IA pode sugerir uma resposta” com botão que dispara `suggest` e injeta no rascunho. Some ao trocar de conversa ou ao digitar. (Poll já existente entrega as mensagens; nenhum canal novo.)

## Fora de escopo
Streaming SSE (sem infra; custo alto, ganho baixo), novas libs de animação, tocar no loop ReAct, no worker ou em `inbox.css` global além das classes do inbox.

## Restrições do repo
Sem `motion`/radix/shadcn — CSS transitions apenas. `pnpm lint` com `timeout 20s` (nunca `pnpm eslint`); gates `pnpm typecheck` e `pnpm test` no escopo. Não commitar `backups/`, `*.db`, dumps, `.env`.
