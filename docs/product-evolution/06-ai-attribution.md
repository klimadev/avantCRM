# 06 — Atribuição de Origem de Mensagem e Filtros de IA no Inbox

Este documento detalha a melhoria de atribuição de origem (`message_origin`) das mensagens do inbox e os novos filtros de conversa por modo de atendimento (IA / Humano / CRM).

---

## 1. Diagnóstico e Problemas Observados

| Problema observado | Causa técnica anterior | Melhoria aplicada |
|---|---|---|
| **Campanha nunca recebe badge "campanha"** | `CampaignsService.markSent` não gravava linha em `message_origins` ao confirmar o envio pelo provider. A origem da mensagem ficava sem registro. | `markSent` agora faz JOIN `campaignRecipients → campaigns → channelConnections` para obter `connectionId` + `tenantId` e insere linha em `message_origins` com `origin = 'campaign'` (onConflictDoNothing). |
| **Filtro "Com IA" vazia chats humanos/handoff** | Predicato usava `mode !== 'off'`, que inclui `human` e `handoff`. | Predicato agora usa `mode === 'ai'` estrito. |
| **Sem filtro "Humano" dedicado** | Não existia pílula para isolar chats em atendimento humano/handoff. | Adicionada pílula "Humano" com pred `mode === 'human' || mode === 'handoff'`. |
| **Sem filtros CRM** | Não existia pílula para separar contatos com/sem registro no CRM. | Adicionadas pílulas "Com CRM" (`!!contact`) e "Sem CRM" (`!contact`). |

---

## 2. Modelo de Dados (mantido, sem novos campos)

Quatro dimensões independentes, já existentes no contrato:

- `message_origin` (`InboxMessageDto.origin`): `'human' \| 'ai' \| 'campaign'` — fonte da mensagem.
- `message_author`: quem assina a mensagem (contato, usuário da equipe, IA).
- `conversation_handling_mode` (`AiChatMode`): `'off' \| 'ai' \| 'human' \| 'handoff'` — modo atual da conversa.
- `campaign_origin`: se a mensagem veio de campanha.

Tabela `message_origins` (banco SQLite): `id, tenantId, connectionId, providerMessageId, origin, actorId, createdAt`, com índice único `(connectionId, providerMessageId)`.

---

## 3. Mudanças de Código

### Backend (`apps/api/src/crm/campaigns.service.ts`)

`markSent(recipientId, providerMessageId, chosenVariant, renderedMessage, origin = 'campaign')`:
1. `const now = new Date().toISOString();`
2. `select` em `campaignRecipients` joinado com `campaigns` e `channelConnections` para obter `connectionId` e `tenantId`.
3. `update` do recipient para `status = 'sent'`, `providerMessageId`, `chosenVariant`, `renderedMessage`, `sentAt`, `lastError = null` (condicional a `status = 'sending'`).
4. Se `providerMessageId` e `link` existirem: `insert` em `message_origins` com `origin` (default `'campaign'`), `onConflictDoNothing`.

### Frontend (`apps/web/src/pages/InboxPage.tsx`)

- `listFilter` tipo: `'todas' \| 'naoLidas' \| 'comIA' \| 'humano' \| 'comCRM' \| 'semCRM'`.
- Contadores: `comIACount` (`mode === 'ai'`), `humanoCount` (`human` ou `handoff`), `semCRMCount` (`!contact`), `comCRMCount` (`!!contact`).
- `filteredChats` switch atualizado com os 5 casos + default.
- Pílulas renderizadas: Todas, Não lidas, Com IA, Humano, Com CRM, Sem CRM.

---

## 4. Testes

| Arquivo | Teste | O que valida |
|---|---|---|
| `apps/api/test/campaigns.service.test.ts` | registra origin=campaign em message_origins ao enviar mensagem de campanha | `markSent` grava `message_origins` com `origin='campaign'` e `connectionId` correto após envio de campanha via worker. |
| `apps/web/src/pages/InboxPage.test.tsx` | filtro Com IA mostra apenas chats com modo ai e exclui humano/handoff | Pílula "Com IA" exibe só chat com `mode='ai'`; exclui `mode='human'`. Pílula "Humano" exibe só o chat humano. |
| `apps/web/src/components/MessageBubble.test.tsx` | mostra badge "Mensagem da IA" quando origin é ai | Renderiza `<span aria-label="Mensagem da IA">`. |
| `apps/web/src/components/MessageBubble.test.tsx` | mostra badge "campanha" quando origin é campaign | Renderiza `<span>campanha</span>`. |

---

## 5. Cenários de Validação

- **Envío de campanha:** após o worker confirmar o provider, a mensagem aparece no inbox com badge "campanha" e uma linha em `message_origins` (`origin='campaign'`).
- **Filtro Com IA:** só exibe conversas com `aiState.mode === 'ai'`; `human`/`handoff`/`off` ficam de fora.
- **Filtro Humano:** exibe só `human` e `handoff`.
- **Filtro Com CRM / Sem CRM:** separa por presença/ausência de `contact` na conversa.
- **Mensagem de IA:** bolha exibe badge "Mensagem da IA" (ícone spark).
- **Mensagem de campanha:** bolha exibe badge "campanha".

---

## 6. Arquivos Tocados

- `apps/api/src/crm/campaigns.service.ts` — `markSent` grava `message_origins`.
- `apps/api/test/campaigns.service.test.ts` — teste de `origin='campaign'`.
- `apps/web/src/pages/InboxPage.tsx` — filtros comIA/humano/comCRM/semCRM + pílulas.
- `apps/web/src/pages/InboxPage.test.tsx` — teste do filtro Com IA.
- `apps/web/src/components/MessageBubble.tsx` — badges de origem (já existiam, cobertos por teste novo).
- `apps/web/src/components/MessageBubble.test.tsx` — testes de badge ai/campaign.
- `docs/product-evolution/06-ai-attribution.md` (este arquivo).
