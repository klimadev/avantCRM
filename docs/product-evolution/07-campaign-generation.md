# Geração de mensagens de campanhas (campaign-generation)

Objetivo: melhorar a experiência de geração de mensagens IA para campanhas de prospecção por WhatsApp — apresentação compacta, regeneração em lote, progresso, cancelamento e preservação de conteúdo aprovado/editado.

## 1. Contexto do problema

- Mensagens geradas ocupam espaço excessivo na lista de destinatários (texto longo expande a linha inteira).
- A apresentação em tabela larga dificulta a leitura e a edição individual.
- Algumas mensagens ficam pendentes (sem `aiMessage`) e o usuário não tem ação conveniente para regenerá-las.
- Não havia ação de regenerar todas nem apenas pendentes/faltantes.
- Não havia progresso visível nem cancelamento de geração em massa.

## 2. Fluxo de geração

### Endpoints (API)

| Método | Caminho | Body | Resposta | Descrição |
|---|---|---|---|---|
| POST | `/api/campaigns/:id/generate-bulk` | `{ scope: 'all'\|'pending', aiAgentId?, limit?, concurrency? }` | `GenerateBulkMessagesResult` | Regenera em lote mensagens IA de destinatários regeneráveis. |
| POST | `/api/campaigns/:id/generate-bulk/cancel` | — | `{ aborted: boolean }` | Cancela a regeneração em massa em andamento (best effort). |
| POST | `/api/campaigns/:id/generate-pending` | `{ aiAgentId?, limit? }` | `{ generated, failed }` | Gera apenas os destinatários ainda não gerados (fila de revisão ou auto). |
| POST | `/api/campaigns/:id/recipients/:recipientId/generate` | — | `CampaignRecipientDto` | Gera/regenera a mensagem de um único destinatário. |
| POST | `/api/campaigns/:id/recipients/:recipientId/review` | `{ action: 'approve'\|'reject'\|'edit', message? }` | `CampaignRecipientDto` | Aprova, edita ou rejeita a mensagem de um destinatário. |

### Contratos (`packages/contracts/src/index.ts`)

- `generateBulkMessagesSchema` (linha ~972): `scope` (`'all' \| 'pending'`), `aiAgentId` (opcional), `limit` (1–200, default 200), `concurrency` (1–8, default 4).
- `GenerateBulkMessagesResult` (linha ~980): `total`, `queued`, `generated`, `failed`, `skipped`, `aborted`, `results[]` com `{ recipientId, ok, error? }`.
- `CampaignRecipientDto`: `status` (`pending\|sending\|sent\|failed\|replied\|awaiting_review\|rejected\|skipped`), `reviewStatus` (`none\|awaiting\|approved\|rejected`), `aiMessage`, `renderedMessage`, `lastError`, `sentAt`, `reviewedAt`.

### Serviço (`apps/api/src/crm/campaigns.service.ts`)

- `generateBulkRecipientMessages` (linha ~1604): busca destinatários com status `pending`/`failed`/`awaiting_review` (scope `all`) ou apenas `pending` (scope `pending`). Filtra exclui `reviewStatus === 'approved'` e `status === 'sending'` (idempotência e preservação). Executa com concorrência controlada (default 4, max 8), limite default 200. Suporta cancelamento via `AbortController`.
- `generateRecipientMessage` (linha ~1128): gera/regenera a mensagem de UM destinatário. Não sobrescreve `sent`/`sending`. Define `reviewStatus` e `status` conforme `reviewMode` da campanha (`required` → `awaiting_review`, `auto` → `pending`/`approved`).
- `cancelBulkRecipientMessages` (linha ~1689): aborta o `AbortController` da campanha, se houver.

### Regras de negócio (preservação)

- Nunca sobrescreve mensagens com `reviewStatus === 'approved'` (aprovadas ou editadas manualmente).
- Nunca mexe em destinatários com `status === 'sending'` (envio em curso).
- Campanhas com `status === 'finished'` não permitem geração.
- Campanhas devem ter `sendMode === 'ai'` e `aiBriefing` preenchido.
- Operações idempotentes: `Idempotency-Key` nos envios; geração não duplica mensagens já existentes para aprovados.

## 3. Apresentação (frontend)

### Componente `RecipientRow` (`apps/web/src/pages/campaigns/campaignUtils.tsx`)

- Mensagem exibida em `rec-msg` com `white-space: pre-wrap` e `overflow-wrap: anywhere`.
- Clamp visual de 3 linhas via `.rec-msg.is-clamped` (`-webkit-line-clamp: 3`).
- Botão "ler mais"/"ler menos" alterna a classe `is-clamped`.
- Ações disponíveis quando `canAct` (`canManage && isAiCampaign && !campaignFinished && reviewStatus !== 'approved' && status not in [sent, sending, replied, rejected]`):
  - **Regenerar**: chama `onGenerate(recipient.id)` → POST `/generate`.
  - **Editar**: abre editor inline com `Salvar e aprovar` / `Cancelar`.
  - **Aprovar / Rejeitar**: quando `status === 'awaiting_review'`.
- Estado de falha: `is-failed` (borda esquerda vermelha + fundo claro), erro exibido em `rec-error` com toggle "Ver detalhes"/"Ocultar detalhes".

### Botões em massa (`apps/web/src/pages/CampaignsPage.tsx`)

- **Regenerar todas**: `handleGenerateBulk(id, 'all')` — POST `/generate-bulk` com `scope: 'all'`.
- **Regenerar pendentes**: `handleGenerateBulk(id, 'pending')` — POST `/generate-bulk` com `scope: 'pending'`.
- Renderizados apenas quando `!bulkJob?.running` e `campaign.sendMode === 'ai'`.
- **Cancelar**: `handleCancelBulk(id)` — POST `/generate-bulk/cancel`. Renderizado quando `bulkJob?.running && bulkJob.id === campaign.id`.
- Banner de progresso durante execução: `Regenerando em massa… X gerada(s) · Y falha(s) · Z ignorada(s) de W`.
- Banner de conclusão/interrupção após o fim.

## 4. Testes (`apps/web/src/pages/CampaignsPage.test.tsx`)

Cobertura:
- bulk generate all → POST `/generate-bulk` com `scope: 'all'`, banner de conclusão.
- bulk generate pending → POST `/generate-bulk` com `scope: 'pending'`.
- bulk cancel → POST `/generate-bulk/cancel`, banner de interrupção.
- **bulk generate none pending** → `generated: 0`, total 0, mensagem "Nenhuma mensagem gerada.".
- **bulk generate partial failure** → `generated: 2, failed: 1`, banner "Concluída: ... 1 falha".
- **bulk generate total failure** → `generated: 0, failed: 3`, banner "Concluída: ... 3 falha".
- **não mostra Regenerar para aprovado/editado manualmente** → `reviewStatus === 'approved'` oculta o botão.
- **não mostra Regenerar para já enviado** → `status === 'sent'` oculta o botão.

Excluído (pré-existente, não causado por esta feature): `wires approve-all, generate and review recipient endpoints` — falha de timing no botão `Regenerar` da linha do destinatário após aprovação em lote.

## 5. Idempotência e concorrência

- `bulkJobs` (Map em memória no serviço) impede múltiplas execuções concorrentes por campanha (lança 409 se já houver job ativo).
- Cancelamento via `AbortController` interrompe a fila entre itens.
- Resultados parciais são retornados mesmo em caso de falhas individuais ou aborto.
- Mensagens aprovadas (`reviewStatus === 'approved'`) e enviando (`status === 'sending'`) são excluídas da fila de regeneração em massa.
