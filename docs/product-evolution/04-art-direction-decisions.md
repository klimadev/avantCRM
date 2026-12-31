# 04 — Decisões de direção de arte (avantCRM)

**Produto:** avantCRM — CRM multitenant + prospecção WhatsApp.
**Sessão:** 02 — registro de decisões objetivas para pontos antes em aberto.
**Relacionado:** `03-design-direction.md` (especificação completa), `DESIGN.md` (tema escuro legado, decisão usuário 2026-12-14), `design-spec.md` (DECIDIRs fechados), `02-architecture-and-decisions.md` (D1-D7 pendentes).

---

## 1. Tema visual: claro vs escuro

### 1.1 Conflito identificado

| Fonte | Tema | Escopo | Status |
|---|---|---|---|
| `apps/web/src/styles.css` (tokens reais, rodando) | **Claro** `#FDFCFB` canvas, `#FFFFFF` superfície, acento `#FA541C` | Todo o app (Inbox, Campanhas, Campanha-details, Dashboard, Contacts, etc.) | Implementado e em execução |
| `DESIGN.md` (decisão de usuário, 2026-12-14) | **Escuro** "Noite de Operação" `#0E0E10` canvas, acento `#FF6A2B` | Shell + Contatos apenas (aplicado parcialmente) | Decisão de design, não refletida na maior parte do código |
| `design-spec.md` (DECIDIR fechado) | "dark: Tailwind removido (app light-only tokens)" | Todo o app | Decisão técnica fechada |

### 1.2 Decisão

**Tema único oficial: claro (light).**

Razões:
1. O código rodante já é todo claro; os tokens reais em `styles.css` são claros (`--bg-canvas #FDFCFB`, `--bg-surface #FFFFFF`, `--ink-950 #111315`, `--orange-500 #FA541C`).
2. `design-spec.md` fechou o item DECIDIR: "dark: Tailwind removido (app light-only tokens)".
3. O tema escuro de `DESIGN.md` foi aplicado apenas a shell + Contatos; aplicá-lo a todo o app seria um redesenho não autorizado (regra do produto: não reescrever módulos inteiros por preferência arquitetural).
4. O `goal` da sessão pede preservar a identidade atual: base clara `#f8fafc`, superfícies brancas, bordas sutis, acento laranja/coral — exatamente o que `styles.css` já implementa (`#FDFCFB` é próxima de `#f8fafc`).

### 1.3 O que acontece com o tema escuro

- `DESIGN.md` permanece como registro histórico da decisão de 2026-12-14.
- O tema escuro **não** é removido do código (não há código de produção a tocar nesta sessão), mas não é estendido a novas telas.
- **Revisão humana necessária:** se o usuário quiser retomar o tema escuro como tema único, deve ser uma decisão separada com aprovação explícita e redesenho de todas as telas (fora do escopo desta sessão).

---

## 2. Separação/integração entre Campanhas, Prospecção e Negócios

### 2.1 O que cada módulo faz (com base em código real)

| Módulo | Rota | Responsabilidade | Dados reais |
|---|---|---|---|
| **Campanhas** | `/campanhas` | Criação, agendamento, disparo em massa de mensagens WhatsApp via CSV ou contatos do CRM; aprovação de variantes; worker de disparo. | `campaigns`, `campaignRecipients`, `campaignDailyUsage`, `channelConnections`, `messageOrigins` (origin='campaign') |
| **Prospecção (Funil)** | `/funnel` | Acompanhamento dos 5 estágios de prospecção (Revisão → Enviados → Entregues → Visualizados → Respondidos) com taxas de conversão. | `campaignFunnel`, `campaignEvents`, `campaignRecipients.status` |
| **Negócios (Deals)** | `/funnel` (side) + DealDrawer/CreateDealDrawer | Gestão de pipeline de vendas: estágios de negócio, produtos, tarefas, timer. | `deals`, `dealStages`, `products`, `tasks` |

### 2.2 Decisão de separação

**Três módulos separados, com integração por dados, não por fusão de telas.**

- **Campanhas** e **Prospecção** compartilham o mesmo funil de dados (`campaignRecipients` flui de Campanhas para Prospecção via status da mensagem). Prospecção é a **visão de acompanhamento** do que Campanhas dispara.
- **Negócios** é um módulo independente (pipeline de vendas B2B), sem dependência de Campanhas ou Prospecção. Pode estar no mesmo `/funnel` visual como área lateral, mas com dados e navegação próprios.
- **Não existe** fusão de Campanhas + Prospecção em uma única tela. Cada uma mantém sua rota e seu componente (`CampaignsPage`, `FunnelPage`).

### 2.3 Fluxo de dados entre módulos

```
Campanhas (cria/despar) 
    → campaignRecipients (status: pending→sending→sent→delivered→viewed→replied)
    → Prospecção /funnel (lê campaignRecipients + campaignEvents, mostra 5 estágios + taxas)
    → Inbox /inbox (respostas chegam como mensagens WhatsApp, origin='campaign' se da campanha)
```

Negócios não entra neste fluxo. Um negócio pode ser criado a partir de um lead que respondeu a uma campanha, mas essa ligação é manual/operacional, não automática por sistema (não inventar automação sem endpoint).

---

## 3. shadcn/ui vs componentes customizados

### 3.1 Decisão

**Manter componentes customizados (CSS próprio). Não migrar para shadcn/ui.**

Razões:
1. O app não usa shadcn/ui hoje (confirmado em `00-product-brief.md` e `HANDOFF.md`: "Não há shadcn/ui; componentes são classes CSS próprias").
2. Regra do produto: não migrar stack/framework/provedor; não reescrever módulos inteiros por preferência arquitetural.
3. Já existe um sistema de componentes maduro: `Sheet.tsx` (contrato visual único de gavetas), `DataTable.tsx` (variantes, densidades, paginação), `Ui.tsx` (LoadingSkeleton, ErrorState, EmptyState, Tooltip), `Icon.tsx` (~55 nomes), primitivas CSS (`.button`, `.badge`, `.text-input`, `.search-box`, etc.).
4. Migrar para shadcn/ui seria um reescrito de UI sem benefício funcional demonstrado — fora do escopo e contra a regra do produto.

### 3.2 O que fica como está

- Todas as telas continuam usando classes CSS existentes em `styles.css` e `styles/*.css`.
- Novos componentes (se houver) seguem as mesmas convenções: classes CSS, variáveis de token, Sheet.tsx para gavetas, DataTable para tabelas.
- Não criar pasta `components/ui` no estilo shadcn.

---

## 4. Status das decisões abertas D1–D7

Fonte: `02-architecture-and-decisions.md` e `HANDOFF.md` (Sessão 01, instruções para Sessão 02).

| Decisão | Pergunta | Status nesta sessão | Resultado |
|---|---|---|---|
| **D1** | Unidade de navegação: A Campanhas / B Leads / C Fluxo-filas | Fora do escopo de design (decisão de produto/arquitetura) | **Pendente aprovação humana** — não é decisão de direção de arte |
| **D6** | Corrigir bug de migração `runCampaignStatusMigration` (`database.ts:526-568`) antes de tocar campanhas | Fora do escopo de design | **Pré-requisito técnico** — não é decisão de direção de arte |
| **D7** | Consolidar estado de IA (`channelConnections.aiAgentId` vs `campaigns.replyAiAgentId` vs `aiChatState.mode`) se direção for C | Fora do escopo de design | **Pendente** — depende de D1 |
| D2-D5 | Outras decisões de arquitetura/nav | Não listadas explicitamente como pendentes | Não aplicáveis a esta sessão |

**Conclusão:** nenhuma das decisões D1-D7 é uma decisão de direção de arte. Todas permanecem pendentes de aprovação humana / pré-requisitos técnicos, fora do escopo dos entregáveis de design desta sessão.

---

## 5. Decisões tomadas nesta sessione (registro objetivo)

| # | Decisão | Justificativa | Arquivo onde fica especificado |
|---|---|---|---|
| AD-1 | Tema único claro (light), tokens de `styles.css` | Código rodante já é claro; design-spec fechou "app light-only tokens"; goal pede preservar identidade clara | `03-design-direction.md` §1.1, §2.1 |
| AD-2 | Não migrar para shadcn/ui | Não existe no app; regra do produto proíbe reescrita sem necessidade | `04-art-direction-decisions.md` §3 |
| AD-3 | Campanhas, Prospecção, Negócios = 3 módulos separados, integração por dados | Cada qual tem rota e componente próprios; regra do produto | `04-art-direction-decisions.md` §2 |
| AD-4 | Padrão WhatsApp para Inbox: bolhas, mídia, legendas, badges IA/Humano, dropdowns | Componente `MessageBubble` já implementa; `05-media-rendering.md` define mídia | `03-design-direction.md` §3 |
| AD-5 | Funil de 5 estágios de prospecção (Revisão→Enviados→Entregues→Visualizados→Respondidos) | `CampaignFunnel.tsx` e `/funnel` rota já existem | `03-design-direction.md` §5 |
| AD-6 | Nunca "Indisponível" como rótulo padrão; só quando denominador zero | Bug conhecido em `02-known-bugs-evidence.md`; `CampaignFunnel.tsx:65` já usa "indisponível" apenas quando rate === null | `03-design-direction.md` §7 (regra 1) |
| AD-7 | Componentes existentes (Sheet, DataTable, Ui, Icon) são a base; não inventar novos | App já tem sistema de componentes maduro | `03-design-direction.md` §1.3 |

---

## 6. Pendentes de aprovação humana (não decidir aqui)

1. **Retomada do tema escuro** como tema único (se o usuário quiser, é decisão separada com redesenho de todas as telas).
2. **D1** — unidade de navegação (A/B/C).
3. **D6** — correção de migração antes de qualquer trabalho em campanhas.
4. **D7** — consolidação de estado de IA (se direção C).

---

## 7. Critério de conclusão deste documento

- [x] Decisão sobre tema claro vs escuro registrada com justificativa.
- [x] Separação/integração Campanhas/Prospecção/Negócios registrada.
- [x] Decisão shadcn/ui vs custom registrada.
- [x] Status D1-D7 registrado com indicação de quais são de design vs produto/técnico.
- [x] Todas as decisões têm justificativa e arquivo de especificação.