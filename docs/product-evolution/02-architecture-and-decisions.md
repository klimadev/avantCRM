# 02 — Arquitetura e Decisões de Evolução do Produto

> **Status:** RASCUNHO em definição — aguarda aprovação humana. Nenhuma implementação foi autorizada nesta sessão.
> **Data:** 2026-12-28 · **Sessão:** Product Architect / UX Director (only-read + definição)
> **Entradas:** `00-product-brief.md`, `01-repository-audit.md`, `HANDOFF.md`, inventários de UI/navegação e fluxos (Scouts), mapeamento CodeGraph, avaliação de interface com a skill `impeccable` (Avaliações A + B, see §2).
> **Escopo desta sessão:** SOMENTE definição — arquitetura funcional, mapa de navegação, alternativas A/B/C, análise de unidade de navegação, dependências técnicas, riscos e decisões pendentes.

---

## 1. Arquitetura funcional atual

### 1.1 Módulos e responsibility centers

Backend (NestJS 11 + SQLite/better-sqlite3 + Drizzle, `apps/api`): 19 módulos feature com guards globais (`RequirePermissionGuard`, `QuotaService`, `OriginGuard`, `AuditInterceptor`). Frontend (React 19 + Vite 7 + Tailwind v4, `apps/web`): SPA sem shadcn/ui — componentes são classes CSS próprias (`styles.css` ~2.5k linhas de tokens). Contratos compartilhados em `packages/contracts` (zod).

Módulos relevantes para os 5 fluxos em avaliação:

| Módulo | Responsabilidade | Superfície UI |
|---|---|---|
| `campaigns` | Ciclo de vida de disparo em massa (CSV/contatos), fila de revisão IA, ritmo/janela, bloqueio | `/campanhas` |
| `crm` (contacts/deals/base) | Lead/Cliente, negócios, etapas/funil, toques, empresas/produtos | `/contacts`, `/funnel` |
| `inbox` | Conversas WhatsApp via proxy baileygate, envio otimista + outbox, mídia | `/inbox` |
| `ai` | Agentes ReAct (7 tools), copilot, modos de chat (ai/human/handoff), follow-ups | transversal (inbox, campanhas, contatos) |
| `channel-connections` | Conexões WhatsApp (baileygate), QR/pairing, chave API | `/conexões` |

### 1.2 Modelo de dados — entidades dos fluxos avaliados

```mermaid
erDiagram
  TENANTS ||--o{ TEAMS : ""
  TEAMS ||--o{ CAMPAIGNS : ""
  CHANNEL_CONNECTIONS ||--o{ CAMPAIGNS : ""
  CAMPAIGNS ||--o{ CAMPAIGN_RECIPIENTS : ""
  CAMPAIGN_RECIPIENTS }o..o| CONTACTS : "join por telefone (frágil)"
  CONTACTS ||--o{ DEALS : ""
  STAGES ||--o{ DEALS : ""
  CONTACTS ||--o{ FOLLOW_UPS : ""
  CHANNEL_CONNECTIONS ||--o{ AI_CHAT_STATE : ""
  AI_CHAT_STATE }o..o| CONTACTS : "resolveContactId"
```

Fatos estruturais relevantes (de `01-repository-audit.md` + schema):

- `contacts.type` ∈ `Lead | Cliente`; **não há coluna foto** (`avatarUrl` é derivado no inbox service).
- `campaign_recipients.status` ∈ `pending|sending|sent|failed|replied|awaiting_review|rejected|skipped` + `review_status` ∈ `none|awaiting|approved|rejected`; `unique(campaignId, phone)` — o vínculo com `contacts` é **por telefone**, não por FK.
- Estado de IA distribuído em **três** lugares: `channelConnections.aiAgentId`, `campaigns.replyAiAgentId`, `aiChatState.mode` (`off|ai|human|handoff`) — débito known do audit.
- `campaigns.status` ∈ `generating|awaiting_review|running|paused|finished`; bloqueio é **flag** (`blockedUntil`), não status.

### 1.3 Fluxo de campanha (ciclo de vida)

```mermaid
stateDiagram-v2
  [*] --> generating : cria (sendMode=ai)
  [*] --> running : cria (template/auto)
  generating --> awaiting_review : mensagens IA geradas
  awaiting_review --> running : aprovar fila / approve-all
  running --> paused : pause
  paused --> running : resume
  running --> finished : fila esgotada
  awaiting_review --> finished : tudo revisado+enviado
  note right of running : flag blockedUntil (blockCampaign) interrompe envios sem sair de running
```

Pontas do fluxo: entrada por CSV (`POST /api/campaigns/csv-preview` + `POST /api/campaigns`, até 50k linhas) ou contatos do CRM; envio pelo worker (`CampaignsWorker`, desabilitável via `CAMPAIGN_WORKER_ENABLED`); respostas sincronizadas via `POST /api/campaigns/:id/sync-replies` e chegam no `/inbox` como conversas comuns; lead pode virar contato a partir do chat (`POST /api/ai/chats/:conn/:chat/contact`).

### 1.4 Fluxo de lead/CRM

`/contacts` carrega 6 endpoints em paralelo (`contacts`, `companies`, `deals`, `funnels`, `equipe`, `products`). Perfil é split-view inline (`ContactDetail`, sem rota própria): Dados / Empresa / Negócios (link `/funnel?deal=`) / Histórico (último toque + `deal.history`, máx. 8 itens) / Próximo follow-up / Follow-ups automáticos. Ações rápidas registram toque (`POST /api/contacts/:id/touches`); reatribuição de dono (`PATCH`); mover negócio (`PATCH /api/deals/:id/stage`).

### 1.5 Fluxo de prospecção (estado atual)

**Não existe área própria de prospecção.** A prospecção está distribuída: entrada de leads via campanha (CSV/contatos) + criação de contato a partir do chat do inbox + lista de contatos com `type=Lead`. A fila de revisão IA vive **dentro** do detalhe da campanha (aba "Revisão" + banner "Aprovar todas" + KPI "Fila de revisão IA" na lista). Não há página "atividades recentes": o histórico está fragmentado em threads do inbox, histórico do contato, follow-ups agendados (`/api/ai/follow-ups`), `/tasks` e `/agenda`.

### 1.6 Mapa de navegação atual

```mermaid
graph LR
  subgraph Rail ["Rail (232px / 64px colapsado)"]
    direction TB
    G1[principal: Dashboard · Funil · Contatos · Campanhas]
    G2[rotina: Agenda · Tarefas · Financeiro]
    G3[sistema: Equipe · Conexões · Inbox · Novidades]
    G4[superadmin: Platform]
  end
  Contatos --> CD["ContactDetail (aside 360px, split)"]
  Campanhas --> CAD["Detalhe inline (mesma rota) + abas de destinatários"]
  Campanhas --> W["CampaignWizardSheet (5 etapas, Sheet)"]
  Inbox --> CP["InboxContactPanel (aside ≥1280px)"]
  Inbox --> TH["Thread + composer + AiChatControl"]
```

Três padrões de detalhe coexistem (inconsistência estrutural conhecida):

| Padrão | Onde | Observação |
|---|---|---|
| Detalhe inline split (mesma rota) | `/campanhas` | `selectedId` troca lista↔detalhe sem rota; estado não compartilhável/linkável |
| Lista + aside | `/contacts` (360px), `/inbox` (≥1280px) | aside some em mobile (<768-900px) sem equivalente de rota |
| Sheet (gaveta/bottom-sheet) | wizard, edição, painéis inbox mobile | `Sheet.tsx` responsivo por breakpoint |

Shell: `AppLayout` (`components/Layout.tsx:57`) = Rail + topbar (h1 + scope-pill + ações) + `TaskDock`/`NotificationsBell` + `CommandPalette` (Ctrl+K). Contagens no Rail via poll 30s (`/api/funnels`, `/api/contacts`, `/api/inbox/unread`). **Sem WebSocket** em todo o produto.

### 1.7 Inventário visual (tokens)

`apps/web/src/styles.css` `:root` = **tema claro** (canvas `#FDFCFB`, sidebar `#F7F4F0`, marca laranja `#FA541C`, Plus Jakarta Sans, body 13px/1.45, JetBrains Mono para dados). Existe bloco `dark` adicional e o inbox usa classes `dark-*` (canvas `#0E0E10`, primário `#F97316`). `DESIGN.md` autoriza o dark "Noite de Operação" **somente para shell e Contatos** (decisão do usuário 2026-12-14); demais páginas ficam no look legacy. Divergência token↔spec a confirmar na inspeção visual (§2) e resolver (§7, decisão pendente).

Componentes reutilizáveis reais: `Sheet.tsx` (gaveta/bottom-sheet, 4 larguras, snap), `Ui.tsx` (`LoadingSkeleton`, `ErrorState`, `EmptyState`, `Tooltip`), `Icon.tsx` (~55 ícones stroke), `DataTable` (variantes, densidade, seleção, paginação 10-100, column visibility), KPI strip (padrão repetido em campanhas/dashboard), `page-header-context` (`usePageHeader`). **Não existem primitivas** `Button`/`Input`/`Select`/`Dialog`/`Badge`/`Toast` — tudo é classe CSS direta.

---

## 2. Diagnóstico de interface (avaliação `impeccable` — Avaliações A + B)

<!-- PREENCHER APÓS RETORNO DE CritiqueA (design review + Nielsen + personas Alex/Sam)
     E CritiqueB (detector CLI + varredura a11y). Incluir: design health score,
     achados P0-P3 consolidados com evidência, scores heurísticos, cognitive load,
     divergência tema claro/dark confirmada, e referência do snapshot persistido. -->

---

## 3. Alternativas de direção (definição — sem escolha implícita)

As três alternativas respondem às mesmas perguntas ("o que estou enviando?", "com quem falo?", "o que precisa de mim agora?") com unidades de navegação diferentes. Nenhuma é "certa" isoladamente; a escolha depende do **modo diário dominante do operador** (disparo em lote vs. relacionamento vs. triagem de pendências) — ver §4 e perguntas em §7.

### Alternativa A — Campanhas como unidade ("Centro de Operações")

**Conceito:** a campanha é a entidade-hero; o produto se organiza em torno de operações em andamento. Leads, inbox e follow-ups são contexto vinculado à campanha de origem.

- **Navegação:** `/campanhas` sobe a principalidade do Rail (ou vira landing); detalhe da campanha vira workspace completo (destinatários + revisão + respostas + métricas) com links para perfis; inbox ganha filtro "origem: campanha"; perfil do contato ganha seção "Campanhas"; dashboard vira resumo operacional.
- **Mudanças de código:** reorganização majoritariamente frontend (`CampaignsPage` já é centro; separar/incrementar detalhe em vez de novas rotas); filtro inbox↔campanha (campaign_recipients ↔ chat match já existe via telefone); seção campanhas no `ContactDetail`. Backend: baixo impacto.
- **Prós:** alinhado ao código existente (wizard, detalhe, KPIs, fila de revisão já moram aí); coerente com o modelo de envio em lote; ROI claro por campanha; menor risco técnico imediato.
- **Contras:** lead **sobrevive à campanha** — resposta→inbox→CRM fica órfão de contexto; prospectar lead novo exige criar campanha primeiro (fricção); modelo mental = "marketer de lote", não "CRM de relacionamento"; risco de duplicar contexto do lead (detalhe da campanha vs. contatos).
- **Dependências técnicas:** nenhuma nova obrigatória; não resolve débitos de estado IA.
- **Riscos:** `CampaignsPage.tsx` (~1.2k linhas) e `CampaignWizardSheet.tsx` (1.389 linhas) já pressionam manutenibilidade — crescer mais esse arquivo exige split prévio.

### Alternativa B — Leads como unidade ("CRM de Relacionamento")

**Conceito:** o lead/contato é a entidade-hero; campanhas são **uma ferramenta** de alcance do lead. O produto é um CRM de relacionamento com disparo em massa acoplado.

- **Navegação:** `/contacts` como home; perfil do lead vira **página** (não aside) e hub: Dados / Negócios / Histórico / Campanhas em que participou / Follow-ups; campanhas migram para seção "Disparos"; toda conversa do inbox resolve para um card de lead; audiência do wizard passa a priorizar **segmentos salvos** de leads (CSV vira importação).
- **Mudanças de código:** `ContactDetail` aside→rota (`/contacts/:id`); lista ganha filtro `Lead|Cliente` (hoje **inexistente**); wizard troca prioridade da etapa Público (segmentos > CSV); `ContactProfileDto` ganha agregados de campanha; dashboard refeito em torno de saúde do pipeline.
- **Prós:** modelo de longo prazo coerente (lead→cliente→negócio); resolve "de onde veio essa resposta" (tudo ancorado no lead); alinhado ao multi-tenant + deals/funnel existentes; estado de IA por lead já existe (`aiChatState` + `resolveContactId`) — casa bem com agente por relacionamento.
- **Contras:** prospecção em volume vira secundária (CSV parece utilitário de importação); operador de disparo intenso perde a visão "campanha como hero"; refatoração frontend média/grande (split→rota, paginação do perfil); agregados por lead exigem backend novo.
- **Dependências técnicas:** **vínculo lead↔recipiente hoje é por telefone** (`unique(campaignId, phone)`) — para "campanhas em que o lead participou" de forma confiável precisa de FK `contactId` em `campaign_recipients` (migração + backfill por telefone, ambígua); `ContactProfileDto` tem 8 callers (contrato compartilhado).
- **Riscos:** migração de schema (regra do repo: nunca sem migração equivalente); telefone como join é frágil (mudanças de formato E.164, ramais, DDD).

### Alternativa C — Fluxo como unidade ("Filas de Trabalho / Zero-Inbox")

**Conceito:** o trabalho **vem até o operador**: filas unificadas (revisão IA, novas respostas, follow-ups vencendo, envios falhos) como navegação primária; campanhas e contatos são fontes/gerenciadores atrás das filas.

- **Navegação:** nova área "Prospecção" (ou "Fila"): workspace de triagem lista→ação rápida (aprovar/editar/rejeitar mensagem IA, criar contato, agendar follow-up, reenviar falha); Rail ganha contadores por fila (padrão já comprovado com `inboxUnread`); `/campanhas` vira gestão (config, pausar/retomar, métricas); inbox permanece para conversa 1:1; contatos permanece como base.
- **Mudanças de código:** endpoint de agregação novo (filas cross-entity: `campaign_recipients` + inbox + `follow_ups` + falhas); nova página de triagem (reusa `DataTable` + `Sheet`); dedup de estado IA pré-requisito para contagens confiáveis; freshness via polling (sem WebSocket).
- **Prós:** alinhado ao trabalho diário real (triagem); elimina o salto de contexto atual (revisar mensagem IA = campanha→detalhe→aba→filtro→card); melhor suporte ao fluxo com IA (a fila de revisão é o gargalo do produto); contadores no Rail já provam o padrão de UX.
- **Contras:** mais código novo (agregação + página); filas dependem de consistência de estado entre `campaign_recipients`/inbox/follow-ups — o débito de duplicação de estado IA **prejudica exatamente aqui**; "onde está esse lead?" fica mais difícil (item de fila ≠ lar da entidade); risco de inbox genérico competindo com o inbox de campanha.
- **Dependências técnicas:** **pré-requisito:** consolidar estado IA (débito do audit: `channelConnections.aiAgentId` vs `campaigns.replyAiAgentId` vs `aiChatState.mode`) e invalidação do cache IndexedDB `avantcrm-inbox` (hoje sem invalidação); worker single-process sem líder-eleição afeta freshness.
- **Riscos:** maior custo imediato; agregações cross-entity com paginação pós-merge em memória já são um ponto known (inbox.service); se as filas nascerem incompletas, viram "mais um inbox" sem dono claro.

---

## 4. Análise: campanha vs. lead vs. fluxo como unidade de navegação

| Critério | Campanha (A) | Lead (B) | Fluxo/Filas (C) |
|---|---|---|---|
| Alinhamento ao modelo mental do operador | Lote/campanha | Relacionamento | Trabalho do dia |
| Custo frontend | Baixo (reorganizar) | Médio (aside→rota, filtros) | Alto (página nova + agregados) |
| Custo backend | Baixo | Médio-alto (FK contactId + agregados) | Alto (agregação cross-entity + dedup estado IA) |
| Continuidade do lead (sobrevive à origem) | **Fraca** (órfão pós-campanha) | **Forte** | Média (fila ≠ lar) |
| Descoberta de pendência ("o que precisa de mim?") | Média (KPI fila por campanha) | Fraca (follow-up por lead, sem fila global) | **Forte** (contadores no Rail) |
| Suporte a workflow com IA | Médio | Forte (estado por lead já existe) | **Forte** (revisão é fila de 1ª classe) |
| Prospecção em volume (CSV/lote) | **Forte** | Fraca (vira importação) | Média (falhas/revisão viram fila) |
| Mobile | Detalhe inline já quebrado em <768px | Aside→rota melhora mobile | Fila é o padrão mais mobile-friendly |
| Risco principal | Lead órfão; arquivo-gigante | Migração frágil por telefone | Débito prévio + inbox genérico sem dono |
| Débito técnico que **pré-existe e atrapalha** | — | join por telefone | estado IA triplicado, cache IndexedDB, worker sem líder |

**Leitura honesta (sem escolha arbitrária):** o produto já é **campanha-first no código**, **inbox-first no uso diário** (contadores no Rail) e **lead-centro no modelo de dados**. As três alternativas formalizam, respectivamente, esses três centros. Não há dominância técnica clara: A é a de menor risco imediato e a de pior continuidade de longo prazo; B é a de melhor modelo de dados e a pior para operação em lote; C é a de melhor alinhamento ao trabalho com IA e a que exige resolver débito primeiro.

---

## 5. Componentes reutilizáveis (inventário para qualquer alternativa)

| Componente | Arquivo | Reuso nas alternativas |
|---|---|---|
| `Sheet` (gaveta/bottom-sheet, snap, 4 larguras) | `components/Sheet.tsx:50` |wizard/edição em A; painel de lead em B; triagem rápida em C |
| `DataTable` (variantes, seleção, paginação, column visibility) | `components/DataTable/DataTable.tsx:80` | lista de campanhas (A); leads (B); filas (C) |
| `Ui` (`LoadingSkeleton`/`ErrorState`/`EmptyState`/`Tooltip`) | `components/Ui.tsx` | estados vazios/carregando/erro em todas |
| `Icon` (~55 ícones) | `components/Icon.tsx` | todas |
| KPI strip | padrão inline (`CampaignsPage.tsx:856-889`, dashboard) | métricas por campanha (A) / pipeline (B) / contadores de fila (C) |
| Rail + contadores poll 30s | `components/shell/Rail.tsx:38-54` | base de contadores de fila (C) |
| `CommandPalette` (Ctrl+K) | `components/shell/CommandPalette.tsx` | busca global em todas |
| `usePageHeader` | `components/page-header-context.tsx` | títulos/subtítulos por rota |

**Lacuna estrutural:** não existem primitivas `Button`/`Input`/`Select`/`Dialog`/`Badge`/`Toast` (classes CSS diretas). Qualquer direção visual séria precisa decidir antes: (a) construir primitivas mínimas, ou (b) continuar com classes CSS e documentar o sistema no `styles.css`. Isso é decisão pendente (§7).

---

## 6. Dependências técnicas e riscos

1. **Bug de migração ativo (pré-existente, evidenciado no startup de 2026-12-28):** `runCampaignStatusMigration` (`apps/api/src/database/database.ts:526-568`) reconstrói `campaigns` via `CREATE TABLE campaigns_temp AS SELECT *` + `INSERT INTO campaigns SELECT *` **posicional**. Em bancos com ordem de colunas divergente (ALTERs condicionais), o INSERT mapeia NULL em `timezone NOT NULL` → falha silenciosa (try/catch) → a CHECK constraint antiga **sem `awaiting_review`** permanece → campanhas IA (`awaiting_review`) podem falhar na inserção em bancos já existentes. Correção: migração idempotente com lista explícita de colunas (`INSERT INTO campaigns (cols...) SELECT cols... FROM campaigns_temp`) ou rebuild com `ALTER TABLE RENAME`. **Qualquer alternativa que toque campanhas deve corrigir isso primeiro.**
2. **Estado de IA triplicado** (`channelConnections.aiAgentId` / `campaigns.replyAiAgentId` / `aiChatState.mode`) — pré-requisito da Alternativa C; dor de B se agregados por lead forem inconsistentes.
3. **Join lead↔recipiente por telefone** (`unique(campaignId, phone)`, sem FK) — pré-requisito de B; frágil a formatação.
4. **Sem WebSocket:** Rail poll 30s; inbox polling com backoff; sync-replies manual. Filas (C) herdam latência de poll; tempo real exigirria infra nova (fora do escopo atual).
5. **Cache IndexedDB `avantcrm-inbox` sem invalidação** + merge de conversas em memória com paginação pós-merge `slice` (`inbox.service`) — afeta frescor de filas e do inbox.
6. **Worker single-process sem líder-eleição** — se a API escalar horizontalmente, workers duplicam; hoje ok, restrição de arquitetura.
7. **Divergência visual:** `:root` claro vs `DESIGN.md` dark "somente shell+Contatos" vs inbox com classes `dark-*` — confirmar na inspeção (§2) e unificar via decisão (§7).
8. **`PRODUCT.md` desatualizado:** afirma "não inclui IA, automações complexas nem omnichannel" — falso (o produto tem IA ReAct, campanhas, WhatsApp). Corrigir antes de usar como fonte de onboarding de novos devs/designers.
9. **Arquivos-gigantes:** `CampaignsPage.tsx` ~1.2k linhas, `CampaignWizardSheet.tsx` 1.389 linhas, `InboxPage.tsx` 883 — splits são pré-requisito natural de qualquer alternativa que os toque.
10. **Testes existentes cobrem a superfície alterada:** 7 specs Playwright + `campaigns.service.test.ts`, `CampaignsPage.test.tsx`, `ai-states.test.ts`, `ai.webhook.test.ts`, `InboxPage.test.tsx`, `UnifiedConversationList.test.tsx` — qualquer implementação deve mantê-los verdes (regra do HANDOFF).

---

## 7. Decisões pendentes (para aprovação humana — ver HANDOFF.md)

| # | Decisão | Opções | Recomendação da sessão |
|---|---|---|---|
| D1 | Unidade de navegação | A Campanhas / B Leads / C Fluxo-filas | Nenhuma (escolha do usuário; §4 é a base) |
| D2 | Prospecção como área própria? | Sim (C) / Não (fica embutida em A ou B) | Decorre de D1 |
| D3 | Tema visual unificado | Dark "Noite de Operação" geral / Claro geral (reescrever DESIGN.md) / Fases (DESIGN.md atual) | Confirmar divergência (§2) antes; fases é o default documentado |
| D4 | Primitivas de design system | Construir Button/Input/Badge/Toast/Dialog / Manter classes CSS | Se houver redesign visual amplo, primitivas mínimas primeiro |
| D5 | Feed unificado de atividades? | Sim (página nova) / Não (manter fragmentado) | Decorre de D1 (C resolve parcialmente) |
| D6 | Corrigir bug de migração (#6.1) antes de qualquer coisa? | Sim / Sim, como primeiro commit de implementação | **Sim** — pré-requisito de qualquer alternativa que toque campanhas |
| D7 | Consolidar estado de IA antes de features de fila? | Sim (pré-requisito C) / Não (aceitar frescor ruim) | Sim se D1=C |

---

## 8. Evidências

- Inventários completos (Scouts): componentes/navegação/tokens e fluxos/endpoints — transcript das sessões de 2026-12-28 (agentes ScoutUi, ScoutFlows).
- Mapeamento CodeGraph: blast radius de `reviewRecipient`, `createFromCsv`, `AiChatStateDto` (29 callers), `aiChatState` (schema.ts:453, 6 callers) — salvo em `docs/product-evolution/.codegraph-inbox-flow.txt` (temporário, pode ser removido após revisão).
- Avaliação `impeccable`: §2 (preencher após A/B) + snapshot persistido via `critique-storage`.
- Startup da API com erro de migração: log de 2026-12-28 01:36:57 (`NOT NULL constraint failed: campaigns.timezone`).