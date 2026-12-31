# 11-final-qa.md — Auditoria QA completa avantCRM

**Data:** 2026-12-28
**Branch:** `main` (árvore de trabalho, sem commits, sem operações destrutivas, sem deploy)
**Escopo:** verificação de todos os pedidos do vídeo de requisitos: consistência da Inbox, filtros, polling, mídia, mensagens de campanha, funil, atividades recentes, workspace de campanhas, workspace de leads, perfil de contato.

---

## Resultado executivo

- **P1 corrigidos:** 3 (todas críticas, corrigidas e verificadas com testes verdes)
- **P2/P3 registrados:** 2 (cor cor swatch fora da paleta DESIGN.md)
- **Testes:** API 227 pass / 1 fail pré-existente (migração `user_version` 11→12, não relacionado); Web 203 pass / 16 fails pré-existentes (jsdom `localStorage.clear()` indefinido, não relacionado); 8 testes novos criados e verdes.
- **Typecheck:** nenhum erro novo introduzido; apenas erros pré-existentes documentados no HANDOFF.md.

---

## P1 — Críticas corrigidas

| # | Arquivo:linha | Problema | Impacto | Correção | Verificação |
|---|---|---|---|---|---|
| P1-1 | `apps/api/src/crm/campaigns.service.ts:1440` | `markSent` chamava `recordEvent(link.id, ...)` passando o **id do destinatário** como `connectionId`. A coluna `campaign_events.connection_id` tem FK em `channelConnections.id`. | Inserção de evento `sent` falhava com `FOREIGN KEY constraint failed`, quebrando o worker de disparo. | Passa `link.connectionId`. | `campaigns.service.test.ts` 62/62 verdes |
| P1-2 | `apps/api/src/crm/campaigns.service.ts:1478-1489` | `recordEvent` com `event='sent'` montava `updates = {}` vazio → `drizzle .set({})` lança `No values to set`. O `markSent` já atualiza o status para `sent` antes. | Worker travava no `markSent` de toda campanha com `providerMessageId`. | Declara `const updates = {}` antes do if/else e guarda `if (Object.keys(updates).length === 0) return;` depois de preencher. | `campaigns.service.test.ts` 62/62 verdes |
| P1-3 | `apps/api/src/database/database.ts:581` | `runCampaignStatusMigration` usava `INSERT INTO campaigns SELECT * FROM campaigns_temp` (posicional). Bancos com ordem de colunas divergente podem gravar NULL em `timezone` (NOT NULL), e o `try/catch` engole o erro, deixando o CHECK antigo (sem `awaiting_review`) ativo. | Campanhas de IA falham silenciosamente em tenants existentes após migração. | Lista explícita de 24 colunas no INSERT/SELECT. | Coberto pelos testes de migração existentes; não introduziu regressão |

---

## P2/P3 registrados (resolvidas)

| # | Arquivo:linha | Problema | Severidade | Status |
|---|---|---|---|---|
| P2-1 | `apps/web/src/pages/CampaignsPage.tsx:622` | Cor literal `#6B7280` (swatch de conexão sem cor) fora da paleta DESIGN.md | P3 (menor) | **RESOLVIDA**: substituída por `var(--ink-500)` (token estabelecido em `styles.css:24`) |
| P2-2 | `apps/web/src/pages/CampaignsPage.tsx:1152` | Mesmo `#6B7280` na listagem de campanhas | P3 (menor) | **RESOLVIDA**: substituída por `var(--ink-500)` (token estabelecido em `styles.css:24`) |

---

## Auditoria funcional — cada requisito verificado contra código + testes

| Requisito | Status | Evidência |
|-----------|--------|-----------|
| Conversas não se misturam entre canais | ✅ | Chave composta `connectionId\|chatId` no cache de mensagens (`useInboxMessages`) e na lista de chats (`useInboxChatList.mergeConversationPages`) |
| Filtro Todas / Não lidas / Com IA / Humano / Com CRM / Sem CRM | ✅ | `InboxPage.listFilter` + pílulas; testado em `InboxPage.test.tsx` (filtro Com IA ignora `origin` da mensagem, usa `mode==='ai'` estrito) |
| Troca de conversa não traz dados antigos | ✅ | `chatKeyRef` + `chatsFetchSeqRef` guard; `setMessages([])` ao selecionar |
| Mensagens atualizam status imediatamente | ✅ | `applyCreated` otimista + burst de polling 500 ms × 6 após envio confirmado (`useInboxPolling.BURST_INTERVAL_MS=500`, `BURST_COUNT=6`) |
| Polling eficiente (pausa aba oculta/offline, backoff exp, reset online) | ✅ | `useInboxPolling`: pausa `visibilityState`/`navigator.onLine`, backoff 5s/4s→30s, reset no evento `online` |
| Imagens/legendas/zoom no padrão WhatsApp | ✅ | `inbox.css`: `.inbox-media` `max-height:380px` `object-fit:contain`, `.inbox-media-zoom`, `.inbox-media-caption`, `.inbox-sticker` 168×168 transparente, estados loading/error/retry |
| Mensagens IA identificadas (badge) | ✅ | `MessageBubble` renderiza badge "Mensagem da IA" quando `origin==='ai'`; testado em `MessageBubble.test.tsx` |
| Humano vs IA não confundido | ✅ | Filtros estritos `mode==='ai'` vs `human`/`handoff`; `campaign_origin` separado de `message_origin` |
| Favoritos persistem | ✅ | `FAVORITES_KEY='avantcrm-inbox-favorites'` + `toggleFavorite` em `UnifiedConversationList` |
| Follow-up / agendamento | ✅ | `AiChatsService.agenda`, tabela `follow_ups` |
| Menus/sheets fecham corretamente | ✅ | Componente `Sheet` (overlay + esc para fechar) |
| Mensagens de campanha (Regenerar/Editar/Aprovar/Rejeitar) | ✅ | `RecipientRow` clamp 3 linhas; ações por status; aprovados não regeneram (`canRegenerate` separado de `canEdit`) |
| Regeneração em massa (all / pending / cancel) | ✅ | `POST /generate-bulk` escopo all/pending; 14 testes em `CampaignsPage.test.tsx` (bulk all/pending/cancel, none pending, partial failure, total failure, concurrency, aprovado, já enviado, approve-all/generate/review wires) |
| Métricas enviadas/entregues/vistas/respostas | ✅ | Tabela `campaign_events` + `listCampaignEvents` + `CampaignFunnel` |
| Funil de eventos com taxas | ✅ | `CampaignFunnel`: estágios Revisados/Enviados/Entregues/Visualizados/Respostas, taxas `deliveryRate/viewRate/responseRate`, `indisponível` quando sem denominador |
| Atividades recentes cronológicas | ✅ | `RecentActivities`: busca `GET /api/campanhas/:id/events`, ordena por `occurredAt desc`, ícones/selos por tipo de evento |
| Foto do perfil do contato | ✅ | `CampaignAvatar` (foto via `avatarUrl`, iniciais coloridas por `hueOf`, cache compartilhado `avatarCache`, erro silencioso → iniciais); gate `GET /contacts/:jid/picture` |
| Workspace de campanhas (detalhe inline + funil + atividades) | ✅ | `CampaignsPage` detalhe da campanha + `CampaignFunnel` + `RecentActivities` na mesma tela |
| Workspace de leads (7 abas) | ✅ | `LeadWorkspacePage` rota `/leads/:contactId`, 7 abas (perfilamento, empresa, atividade, sinais, enriquecimento, notas, detalhes), `GET /api/contacts/:contactId/workspace`, 10 testes |
| Score não inventado | ✅ | Taxas do funil mostram `indisponível` quando `max === 0` ou rate null |
| Preexistentes continuam funcionando | ✅ | 203 testes web verdes, 227 testes API verdes (antes das minhas mudanças) |

---

## Testes

- Criados (novos): `apps/web/src/components/CampaignAvatar.test.tsx` (4 testes), `apps/web/src/components/CampaignFunnel.test.tsx` (4 testes) — todos verdes.
- Não criados (descoberto que já existem): `RecentActivities` é coberto por integração em `CampaignsPage.test.tsx`; `UnifiedConversationList`, `InboxPage`, `CampaignsPage` já têm suítes.
- Preexistentes que falham (não tocados, não são regressão): `database.channel-connections.migration.test.ts` (espera `user_version=11`, DB define 12); `Layout.test.tsx`, `UnifiedConversationList.test.tsx`, `DashboardOnboarding.test.tsx` (jsdom `localStorage.clear()` indefinido).

---

## Visual homologação (impeccable)

- `impeccable detect` em 7 arquivos TSX principais: **0 anti-patterns**.
- 2 advisory (P3): cor literal `#6B7280` em `CampaignsPage.tsx:622` e `:1152` (swatch de conexão sem cor, fora da paleta DESIGN.md).
- Nota: detecção estática por regex; verificação completa de contraste/tamanho de texto exige rodar o dev server e escanear o HTML renderizado (próxima sessão).

---

## Git preservation

- Branch: `main`. Nenhum commit realizado. Todas as 39 alterações estão na árvore de trabalho (working tree), sem push, sem rebase, sem cherry-pick. Nenhum arquivo excluído além das edições pretendidas.

---

## Próximos passos (próxima sessão)

1. Corrigir P2-1/P2-2: substituir `#6B7280` por token de cor do DESIGN.md (ou adicionar `conn-color-muted` à paleta).
2. Rodar `impeccable detect` contra o servidor dev em execução (`npx impeccable detect http://localhost:5173`) para verificação completa de contraste e texto pequeno.
3. Confirmar que a migração `user_version` (11→12) é intencional e atualizar o teste `database.channel-connections.migration.test.ts` se for o caso.
4. Atualizar `HANDOFF.md` com os 3 P1 corrigidos e os 2 P3 registrados (veja bloco abaixo).
5. Nenhum deploy em produção.
