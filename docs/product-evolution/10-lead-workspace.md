# 10 — Espaço de trabalho do lead (workspace individual)

## Objetivo

Nova página `/leads/:contactId` — um espaço de trabalho individual do lead que consolida em abas a visão completa de um contato: perfilamento, empresa associada, atividade cronológica, sinais comerciais, enriquecimento, notas e detalhes estruturados. Motivação: o operador não precisa abrir múltiplas telas para varrer o perfil de um lead de manhã; tudo fica em uma única visão com navegação por abas.

## Escopo do MVP

- Nova página `LeadWorkspacePage` (`apps/web/src/pages/LeadWorkspacePage.tsx`): busca `GET /api/contacts/:contactId/workspace`, monta a visão com 7 abas.
- Estilização em `apps/web/src/styles/workspace.css` (cores via variáveis CSS do tema `--fg`, `--muted`, `--surface`, `--border`, `--accent`, consistente com `.impeccable/design.json` schema v2 — "Noite de Operação": dark canvas #0E0E10, acento laranja #FF6A2B, abas de texto sublinhadas, sem glass/gradiente/neon/blur).
- Rota `/leads/:contactId` registrada em `apps/web/src/App.tsx` dentro do grupo autenticado (`RequireAuth`).
- Header da página sobrescrito via `usePageHeader` (título "Workspace do lead", subtítulo descritivo).
- Estados: loading, error (com retry), vazio ("Lead não encontrado" / "não possui empresa associada" / "Sem atividade registrada").
- **7 abas:** Perfilamento, Empresa, Atividade, Sinais, Enriquecimento, Notas, Detalhes.
- Perfilamento: dados do contato + empresa associada; avatar por iniciais quando não há foto (o contrato `ContactDto` não tem campo `foto`/`avatar`); cargo; documento; origem; responsável; ações (WhatsApp, Ligação, E-mail, Nota) como placeholders visuais.
- Empresa: dados empresariais (razão social, CNPJ/CPF, segmento) + contatos associados (excluindo o próprio lead).
- Atividade: linha do tempo cronológica construída a partir de `recipients` + `events` + `contact.lastTouch`, ordenada do mais recente para o mais antigo; `fmtDateTime` formata cada item em pt-BR; lista de campanhas com status (sent/delivered/viewed/replied/failed/skipped/awaiting_review).
- Sinais: cards de sinais comerciais (`kind: 'positive' | 'neutral' | 'negative'` com badges verde/cinza/vermelho).
- Enriquecimento: lista de campos/fonte/estado (`available` | `pending` | `unavailable`).
- Notas: negócios vinculados com valor formatado como moeda BRL (anotações de texto livre ainda não existem no contrato).
- Detalhes: dados estruturados do lead, relacionamentos (contatos associados), valor total no pipeline.
- Linha do tempo por tipo de item (campaign/touch/event) com ícones da `Icon`: `whatsapp`, `phone`, `mail`, `file` (todos existem em `IconName`).
- Botões de ação do perfil (WhatsApp, Ligação, E-mail, Nota) são placeholders visuais sem fio a endpoints ainda (ação primária de disparo ainda não existe no escopo deste MVP).

## Contratos (packages/contracts/src/index.ts)

| DTO | Campos relevantes | Linha |
|-----|-------------------|-------|
| `ContactWorkspaceDto` | contact, profile, recipients[], events[], signals[], enrichment[], associatedContacts[] | ~482 |
| `ContactDto` | id, name, roleTitle, email, phone, origin, ownerName, documentType, cnpj, cpf, type, lastTouch {at, channel, summary}, nextFollowUp {date}, company | ~226 |
| `ContactCampaignRecipientDto` | id, campaignId, campaignName, contactId, phone, status, reviewStatus, sentAt, deliveredAt, viewedAt, repliedAt, lastError | ~497 |
| `ContactCampaignEventDto` | id, campaignId, campaignName, event, source, occurredAt | ~509 |
| `ContactSignalDto` | key, label, value, kind ('positive'|'neutral'|'negative') | ~517 |
| `ContactEnrichmentDto` | source, field, value, state ('available'|'pending'|'unavailable') | ~524 |
| `CompanyDto` | id, razao, documentType, cnpj, cpf, segment | ~209 |
| `ContactProfileDto` | contact, deals[], totalCents | ~471 |

`formatDocument(type, raw)` é usado para formatar CPF/CNPJ (importado de `@avantcrm/contracts`).

## Arquivos alterados / criados

### Criados

- `apps/web/src/pages/LeadWorkspacePage.tsx` — página do workspace do lead, 7 abas, busca `/api/contacts/:contactId/workspace`.
- `apps/web/src/styles/workspace.css` — estilos da página (cores por variáveis CSS, grid responsivo, abas, timeline, cards, badges).
- `apps/web/src/pages/LeadWorkspacePage.test.tsx` — 10 testes: lead completo, sem empresa, sem foto (avatar por iniciais), várias campanhas, histórico extenso (10 itens), incompleto (dados mínimos), loading, erro, navegação entre abas, timeline vazio.
- `docs/product-evolution/10-lead-workspace.md` — esta especificação.

### Alterados

- `apps/web/src/App.tsx` — import de `LeadWorkspacePage` e rota `<Route path="/leads/:contactId" element={<LeadWorkspacePage />} />` (linha 66).

## Padrões visuais (workspace.css)

- Cores via variáveis CSS do tema (`--fg`, `--muted`, `--surface`, `--border`, `--accent`); sem cores fixas exceto badges de sinal (good #15803d, warning #d97706, danger #b91c1c, neutral #6b7280).
- Header de perfil com avatar (iniciais do nome em fundo `--accent`), nome, cargo, meta (documento, origem, responsável) e ações (WhatsApp, Ligação, E-mail, Nota).
- Abas horizontais com scroll nativo; aba ativa com fundo `--surface` e borda `--border`.
- Cada seção em card com título + subtítulo; grid 2 colunas (desktop) / 1 coluna (mobile) para perfilamento e detalhes.
- Timeline: hora à esquerda (120px, `tabular-nums`), título e subtítulo à direita; borda inferior entre itens; itens por tipo (campaign/touch/event).
- Badges de status de campanha (`ws-badge-*`) com cores por status (sent/delivered/viewed/replied/failed/skipped/awaiting_review).
- Estados vazios (`ws-empty`) em itálico; `ws-empty-page` centralizado quando lead não encontrado.

## Testes

- 10 testes unitários em `LeadWorkspacePage.test.tsx`, todos passando.
- TypeScript: `LeadWorkspacePage.tsx` e `LeadWorkspacePage.test.tsx` compilam com zero erros. Erros remanescentes em `tsc --noEmit` são todos pré-existentes (App.tsx `TeamPage`/`ComposerSandboxPage` não importados, `TasksPage` não usado, `campaignUtils.tsx` e `CampaignsPage.test.tsx` sem campos `delivered`/`viewed`).

## Riscos / pendências

- Endpoint `GET /api/contacts/:contactId/workspace` assumido existente no backend (contrato `ContactWorkspaceDto` já está em `packages/contracts`). Se não houver rota, a página exibe `ErrorState` com retry.
- Botões de ação do perfil ainda sem fio a endpoints (disparo WhatsApp/ligação/e-mail/nota fora do escopo deste MVP).
- Seção "Notas" exibe negócios vinculados (`profile.deals`); anotações de texto livre ainda não existem no contrato.
- Página não tem link de entrada automático das listas existentes; os pontos de entrada são: (1) botão "Ver workspace" em `ContactDetail.tsx` (linha 74, `navigate(`/leads/${encodeURIComponent(contact.id)})`), (2) item "Ver workspace" no menu de linha de cada contato em `ContactsList.tsx` (linha 335).

## Navegação

A página é acessível pela rota `/leads/:contactId` (ex: `/leads/abc-123`). Entrada via `ContactDetail` → botão "Ver workspace", ou via `ContactsList` → menu de linha → "Ver workspace".
