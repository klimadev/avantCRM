# 09 — Espaço de trabalho de campanhas e prospecção

## Objetivo

Evoluir a tela de Campanhas (`apps/web/src/pages/CampaignsPage.tsx`) em um espaço de trabalho unificado para prospecção por WhatsApp, mostrando para cada campanha aberta:

1. **Caixa de entrada de atividades recentes** — linha do tempo de eventos de envio/entrega/leitura/resposta da campanha.
2. **Funil de conversão** — revisados → enviados → entregues → vistos → responderam, com barras e taxas.
3. **Prospecção** — lista de destinatários já existente (RecipientRow) mantida intacta.
4. **Perfil/detalhe dos leads** — nome, empresa, telefone via `CampaignAvatar` + contexto do destinatário.
5. **Atividades recentes** — mesmo que (1), dentro do detalhe da campanha.

## Escopo do MVP

- Novo componente `RecentActivities` (`apps/web/src/components/RecentActivities.tsx`): linha do tempo de `campaign_events`, dedup de eventos iguais por destinatário, estados de loading/error/vazio.
- Novo componente `CampaignFunnel` (`apps/web/src/components/CampaignFunnel.tsx`): barra horizontal do funil a partir de `CampaignFunnelMetricsDto`, taxas nunca inventadas (`'indisponível'` quando sem denominador).
- Novo componente `CampaignAvatar` (`apps/web/src/components/CampaignAvatar.tsx`): foto do WhatsApp quando existe, iniciais coloridas como fallback, cache compartilhado `avatarCache`, loading/erro silencioso.
- Ambos os componentes são importados e renderizados no **detalhe inline** de `CampaignsPage.tsx`, após a seção `detail-metrics`, em grid 2 colunas (desktop) / 1 coluna (mobile).
- Endpoints de backend já existentes: `GET /api/campanhas/:id/events` e `GET /api/campanhas/:id/funnel`.

## Contratos (packages/contracts/src/index.ts)

| DTO | Campos relevantes | Linha |
|-----|-------------------|-------|
| `CampaignEventDto` | id, tenantId, connectionId, campaignId, recipientId, providerMessageId, event ('sent'|'delivered'|'viewed'|'replied'|'failed'|'skipped'|'reviewed'|'rejected'), occurredAt, source ('webhook'|'worker'|'manual'), payload | ~850 |
| `CampaignFunnelMetricsDto` | reviewTotal, sentTotal, deliveredTotal, viewedTotal, repliedTotal, deliveryRate?, viewRate?, responseRate? | ~865 |
| `CampaignRecipientDto` | id, contactId, phone, chatId, context (Record<string,string>), status, deliveredAt, viewedAt, repliedAt, ... | ~922 |
| `CampaignDto` | id, name, status, connectionId, stats (CampaignStatsDto), today {attempts,sent,limit,remaining}, sendMode, reviewMode, createdAt, ... | ~888 |
| `CampaignStatsDto` | total, pending, sending, sent, delivered, viewed, failed, replied, awaitingReview, rejected, skipped | ~860 |

## Arquivos alterados / criados

### Criados

- `apps/web/src/components/CampaignAvatar.tsx` — avatar com foto do WhatsApp ou iniciais, cache compartilhado `avatarCache`, props `{ name, avatarUrl?, connectionId?, jid?, phone?, size?, className? }`.
- `apps/web/src/components/RecentActivities.tsx` — linha do tempo de eventos da campanha, props `{ campaignId, limit? }`, busca GET `/api/campanhas/:id/events` + campanha + destinatários para nome/empresa do lead.
- `apps/web/src/components/CampaignFunnel.tsx` — funil de conversão, props `{ campaignId }`, busca GET `/api/campanhas/:id/funnel`.

### Alterados

- `apps/web/src/styles/campaigns.css` — adicionados `.campaign-funnel`, `.recent-activities`, `.campaign-avatar*` ( já existentes), `.empty-box`/`.spinner` reutilizados de styles.css.
- `apps/web/src/pages/CampaignsPage.tsx` — import de `RecentActivities` e `CampaignFunnel`; renderizados no detalhe inline após `detail-metrics` (linha ~784).
- `apps/api/src/crm/campaigns.controller.ts` — rotas `GET /:id/events` e `GET /:id/funnel` (adicionadas na Wave 1).
- `apps/api/src/crm/campaigns.service.ts` — `listCampaignEvents` e `getFunnelMetrics` (adicionadas na Wave 1).

## Padrões visuais (campaigns.css)

- Canvas claro `#FDFCFB`, destaque laranja `#FA541C`, badge `.badge is-sent/is-failed/is-replied/is-skipped/is-awaiting_review/is-rejected` (definidos em styles.css).
- Linha do tempo: cada evento = linha com avatar do lead, ícone do tipo, label, hora, chip de estado.
- Funil: grid de estágios com barra de progresso, contagem e taxa abaixo; mobile empilha em 1 coluna (640px).
- Estados: spinner (`.spinner`) durante carga, `empty-box` quando sem atividades, banner de erro em `is-danger`.

## Testes

- `apps/web/src/pages/CampaignsPage.test.tsx` — 24/24 passam (não modificados; componentes novos não são importados pelos testes existentes).
- Nenhum teste novo criado para os componentes `RecentActivities`/`CampaignFunnel`/`CampaignAvatar` nesta sessão (escopo: integração; testes unitários dos componentes podem ser adicionados em seguida).

## Riscos / pendências

- Componentes novos ainda não cobertos por testes unitários próprios.
- Erros TypeScript pré-existentes em `campaignUtils.tsx` (`delivered`/`viewed` ausentes em `RECIPIENT_STATUS_LABELS`) e `CampaignsPage.test.tsx` (fixtures sem `deliveredAt`/`viewedAt`) — não causados por esta sessão; documentados em HANDOFF.md.

## Navegação

O detalhe inline de uma campanha (abertura por clique na linha da lista) agora inclui a caixa de entrada de atividades e o funil. Não há rota separada; o workspace existe dentro do detalhe da campanha.
