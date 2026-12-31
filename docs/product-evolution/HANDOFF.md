# HANDOFF — auditoria e evolução de UX/arquitetura (avantCRM)

Sessão 01 concluída: auditoria completa do repositório, mapeamento da arquitetura real (frontend, backend, Baileygate, IA, banco e campanhas) e geração da documentação-base em `docs/product-evolution/`. Nenhum código de produção foi modificado.

Próxima sessão continua **exclusivamente por estes documentos**:

- `docs/product-evolution/00-product-brief.md` — o que o produto faz, stack, arquitetura real, funcionalidades existentes, o que NÃO existe.
- `docs/product-evolution/01-repository-audit.md` — mapa de arquivos, endpoints, tabelas/entidades, fluxos, blast radius, débito técnico, testes existentes. **(atualizado 2026-12-29 com as 3 frentes: Inbox, Campanhas, Conexões/IA/Leads/Funil)**
- `docs/product-evolution/02-known-bugs-evidence.md` — **NOVO** (criado 2026-12-29): causa raiz preliminar dos bugs (mistura de conversas no inbox, latência de status, imagens pequenas/legendas, atribuição falsa de IA, `generate-bulk` zerado e contadores divergentes) com caminhos exatos e números de linha.
- `docs/product-evolution/02-architecture-and-decisions.md` — análise detalhada de UX, mapa de navegação, fluxos, componentes, alternativas avaliadas (A Campanhas / B Leads / C Fluxo-filas) e decisões pendentes D1-D7.
- `docs/product-evolution/03-inbox-correctness.md` — garantias de consistência da Inbox e isolamento de cache.
- `docs/product-evolution/04-inbox-performance.md` — otimizações de polling, reconciliação síncrona, burst de entrega e performance de envio.
- `docs/product-evolution/05-media-rendering.md` — padronização da renderização de mídia no padrão WhatsApp.
- `docs/product-evolution/06-ai-attribution.md` — especificação de atribuição de origem (`message_origin`) e filtros de IA no inbox.
- `docs/product-evolution/07-campaign-generation.md` — especificação de geração de mensagens de campanhas (Regenerar / generate-bulk / Regenerar pendentes, contratos, serviço, testes).
- `docs/product-evolution/09-campaign-workspace.md` — workspace de campanha.
- `docs/product-evolution/10-lead-workspace.md` — LeadWorkspacePage (IMPLEMENTADO: rota em `App.tsx:66`, 10 testes).
- `docs/product-evolution/11-final-qa.md` — auditoria QA de 2026-12-28 (3 P1 corrigidos, 2 P3 registrados, 8 testes novos verdes).
- `docs/product-evolution/03-design-direction.md` — **NOVO** (criado 2026-12-29): direção de arte oficial, tokens do sistema visual (cores semânticas, tipografia, espaçamentos, estados vazio/erro/loading) e arquitetura funcional detalhada para Inbox, Campanhas, Prospecção e Leads/Contatos.
- `docs/product-evolution/04-art-direction-decisions.md` — **NOVO** (criado 2026-12-29): decisões objetivas para pontos antes em aberto (tema claro único, separação Campanhas/Prospecção/Negócios, não-migração para shadcn/ui, status D1-D7).

Branch de trabalho: `main`, árvore limpa fora de `docs/product-evolution/`.
Regra do produto: NÃO migrar, NÃO reescrever módulos inteiros por preferência arquitetural, NÃO substituir funcionalidades existentes sem necessidade demonstrada.

## Mudanças recentes — Atribuição de origem de IA e filtros do Inbox (Sessão 01, já implementadas)

- `apps/api/src/crm/campaigns.service.ts` — `markSent` grava `message_origins` (`origin='campaign'`) com `connectionId`/`tenantId` via JOIN.
- `apps/web/src/pages/InboxPage.tsx` — filtro `comIA` usa `mode === 'ai'` estrito (exclui `human`/`handoff`); novas pílulas Humano, Com CRM, Sem CRM.
- `apps/web/src/components/MessageBubble.tsx` — badges "Mensagem da IA" (origin='ai') e "campanha" (origin='campaign').
- Testes: `campaigns.service.test.ts` (origin=campaign), `InboxPage.test.tsx` (filtro Com IA + combinações origem×modo), `MessageBubble.test.tsx` (badges ai/campaign).
- `apps/api/src/crm/campaigns.service.ts:1440` — `markSent` passa `link.connectionId` (não `link.id`) para `recordEvent` (FK em `channelConnections.id`).
- `apps/api/src/crm/campaigns.service.ts:1478-1489` — `recordEvent` declara `updates = {}` antes do if/else e guarda contra objeto vazio.
- `apps/api/src/database/database.ts:581` — `runCampaignStatusMigration` usa lista explícita de 24 colunas no INSERT/SELECT (evita NULL em `timezone` NOT NULL).
- `apps/web/src/pages/CampaignsPage.tsx:622` e `:1152` — cor literal `#6B7280` substituída por `var(--ink-500)`.
- `apps/api/test/database.channel-connections.migration.test.ts:45` — `user_version` atualizado de 11 para 12.

## 1. O que já funciona (evidenciado por código)

- Build e dev: API NestJS (porta `:3000`), web Vite + React 19 + Tailwind v4 (porta `:5173`).
- Multitenant, segurança (`OriginGuard`, `RequirePermissionGuard`, criptografia AES de API keys), auditoria e quotas.
- CRM: contatos (`Lead|Cliente`), empresas, funis/estágios, negócios, produtos, tarefas e subtarefas com timer.
- Inbox unificado: conversas WhatsApp, thread, split-screen, chat states, IA (modo `off|ai|human|handoff`), follow-ups.
- Campanhas e prospecção: criação via CSV ou contatos do CRM, destinatários com status/review, aprovação individual/lote, agendamento, fuso horário, limite diário, sync de respostas, worker de disparo.
- Conexões WhatsApp: pareamento QR/código, sincronização.
- IA de atendimento: loop ReAct (`MAX_STEPS=8`, `HISTORY_LIMIT=40`, `LLM_TIMEOUT_MS=60000`, `LLM_MAX_ATTEMPTS=3`), 7 tools, copilot, follow-ups, webhook HMAC.
- Fotos de perfil apenas via gate (`GET /v1/instances/:instance/contacts/:jid/picture`).

## 2. Não existe (não inventar na Sessão 02)

- Não há WebSocket/SSE; atualização é polling REST (chats 5s / mensagens 4s, backoff teto 30s).
- Não há shadcn/ui; componentes são classes CSS próprias.
- Não há coluna de foto em `contacts`; não há upload/local de arquivo de foto.
- Não há suíte de desempenho, nem cobertura de testes, nem relatórios HTML de teste.
- Não há migração em andamento.

## 3. Instruções objetivas para a Sessão 02

1. Ler `01-repository-audit.md`, `02-known-bugs-evidence.md` e `02-architecture-and-decisions.md` como base.
2. Escolher a unidade de navegação (D1: A Campanhas / B Leads / C Fluxo-filas) com aprovação humana — nenhuma é implícita.
3. Corrigir o bug de migração (`runCampaignStatusMigration`, `database.ts:526-568`) como pré-requisito (D6) antes de qualquer coisa que toque campanhas.
4. Consolidar estado de IA (`channelConnections.aiAgentId` vs `campaigns.replyAiAgentId` vs `aiChatState.mode`) se a direção for C (D7).
5. Corrigir débitos de inbox: paginação pós-merge (`inbox.service.ts:264`), cache IndexedDB sem invalidação (`inbox-cache.ts`), código duplicado `listChats` (~250/252 e ~328/330).
6. Manter todos os testes existentes verdes (7 specs Playwright + vitest api/web).
7. Não migrar stack/framework/provedor; manter Baileygate e estrutura existente.

## 4. Critério de conclusão da Sessão 01 (verificado)

- [x] Todos os arquivos criados citam caminhos reais verificados via leitura/LSP/CodeGraph.
- [x] Nenhuma linha de código de produção modificada (`git status` limpo fora de `docs/product-evolution/`).
- [x] Sem inventar funcionalidades fora do código real; sem migrar stack/framework/provedor.
## Sessão 02 — Direção de design concluída (2026-12-29)

Entregáveis de especificação (sem modificar código de produção):

- `docs/product-evolution/03-design-direction.md` — direção de arte oficial e arquitetura funcional para Inbox, Campanhas, Prospecção e Leads/Contatos.
- `docs/product-evolution/04-art-direction-decisions.md` — decisões objetivas para pontos antes em aberto.

Decisões registradas nesta sessão:

1. **Tema único oficial: claro (light).** Tokens reais de `apps/web/src/styles.css` (`--bg-canvas #FDFCFB`, `--bg-surface #FFFFFF`, `--ink-950 #111315`, `--orange-500 #FA541C`, fonte `Plus Jakarta Sans`). O tema escuro de `DESIGN.md` (decisão de usuário 2026-12-14, "Noite de Operação") foi aplicado apenas a shell + Contatos e não é estendido; requer decisão humana separada se for retomado.
2. **Não migrar para shadcn/ui.** O app já tem componentes customizados maduros (`Sheet.tsx`, `DataTable.tsx`, `Ui.tsx`, `Icon.tsx`, primitivas CSS). Regra do produto: não reescrever módulos inteiros por preferência arquitetural.
3. **Campanhas, Prospecção e Negócios = 3 módulos separados**, integração por dados (não fusão de telas). Rotas: `/campanhas`, `/funnel`, `/contacts` + `/leads/:contactId`.
4. **Padrão WhatsApp para Inbox:** bolhas (entrada/saída), mídia com zoom, legendas, badges IA vs Humano, dropdowns de ação.
5. **Funil de 5 estágios de prospecção:** Revisão → Enviados → Entregues → Visualizados → Respondidos.
6. **Nunca "Indisponível" como rótulo padrão** (só quando denominador é zero); número nunca sozinho em KPIs; sem `confirm()` nativo; IDs de sheet via `useId()`; foco visível; alvos de toque ≥44px.

Pré-requisitos técnicos pendentes (não são decisões de design):
- Corrigir `runCampaignStatusMigration` (`database.ts:526-568`, D6) antes de qualquer trabalho em campanhas.
- Escolher unidade de navegação D1 (A/B/C) com aprovação humana.
- Consolidar estado de IA D7 (se direção C).

Critério de conclusão da sessão 01 ainda vigente: nenhum código de produção modificado; árvore limpa fora de `docs/product-evolution/`.
