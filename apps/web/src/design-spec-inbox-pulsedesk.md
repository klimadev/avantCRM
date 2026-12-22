# Spec: /inbox — réplica PulseDesk AI (3 colunas, tema escuro)

**Objetivo:** reescrever SOMENTE a view `/inbox` do avantCRM em React nativa, reproduzindo visual e funcionalidade da referência `/tmp/stitch_ref/code.html` (evidências em `.replica-evidence/reference/resumo.md`). Substitui `PulseDeskPage` (iframe `public/pulsedesk/index.html`). Não editar backend, contracts, nem outras telas.

Convenção deste documento: `[FATO]` = observado direto no HTML de referência (caminho:linha); `[INFERÊNCIA]` = recomendação de implementação não derivada direta do HTML.

---

## 1. Alvo e escopo

- Rota atual: `apps/web/src/App.tsx:78` — `/inbox` renderiza `<PulseDeskPage />` dentro de `RequireDevRoute`.
- `apps/web/src/pages/PulseDeskPage.tsx` inteiro é um `<iframe src="pulsedesk/index.html">` com `height="100dvh"`. [FATO]
- [INFERÊNCIA] Substituir `PulseDeskPage.tsx` por componente React (sugestão: `apps/web/src/pages/inbox/PulseDeskInbox.tsx`) e excluir `apps/web/public/pulsedesk/`. Manter `RequireDevRoute` e `dev-routes.ts` inalterados (não tocar guarda de rota).
- [INFERÊNCIA] `ChannelSwitcher`, `UnifiedConversationList`, `InboxPage` pertencem à view antiga do inbox e não são reutilizados nesta especificação; não excluir enquanto não houver decisão de remoção da view antiga (fora de escopo desta tarefa).
- Stack alvo (sem novas deps): React 19 + Tailwind v4 (`@tailwindcss/vite` já em `apps/web/package.json`), Material Symbols Outlined para ícones, Google Fonts Red Hat Text / Instrument Sans / Red Hat Mono.

---

## 2. Tokens exatos (todos de `code.html:16-90`, config Tailwind embutida)

### Cores (modo escuro)

| Token | Valor | Uso na referência |
|---|---|---|
| `dark-background` | `#0F0F11` | fundo body e coluna 2 (conversa) |
| `dark-surface` | `#131315` | colunas 1 (lista) e 3 (painel direito) |
| `dark-surface-container-lowest` | `#0E0E10` | inputs de busca, composer/note-input, criar tag |
| `dark-surface-container-low` | `#1B1B1D` | formulário do composer, cards rápidos, inputs cadastro CRM |
| `dark-surface-container` | `#201F21` | chip padrão, pílula "Sem CRM", tag não selecionada |
| `dark-surface-container-high` | `#2A2A2C` | linha da conversa ativa, chip ativo, tag selecionada, popover |
| `dark-surface-container-highest` | `#353437` | avatar inicial (lista/header/conversa), fallback avatar, hover, bolha enviada |
| `dark-outline` | `#929093` | bordas gerais |
| `dark-outline-variant` | `#303032` | bordas de linhas, divisores, inputs focados/borda padrão |
| `dark-on-surface` | `#E5E1E4` | texto primário |
| `dark-on-surface-variant` | `#C8C6C8` | texto secundário, rótulos inativos, metadados |
| `dark-primary` | `#FFB690` | ícones de acento (IA, anexo, copilot) |
| `dark-primary-container` | `#F97316` | botão primário, pílula ativa, badge não lidas |
| `dark-on-primary-container` | `#341100` | texto sobre primário |
| `dark-secondary` | `#4EDEA3` | ponto "online", ícone switcher quando IA ativa |
| `dark-secondary-container` | `#00A572` | badge "CRM Sincronizado", botão "Enviar áudio" |
| `dark-tertiary` | `#93CCFF` | ícone fluxo "Agendamento Comercial" |
| `dark-error` | `#FFB690`-vizinho (ler no CSS do token) | ponto de gravação de voz (`bg-dark-error`), erro |

`[FATO]` valores acima estão literais em `code.html:24-77`.

### Raízes
- `sm` 4px, `DEFAULT` 8px, `md` 12px, `lg` 16px, `full` 9999px — `code.html:79-83`

### Espaçamentos
- `gutter-xs` 4px, `gutter-sm` 8px, `gutter-md` 12px, `gutter-lg` 16px, `gutter-xl` 24px, `section` 32px, `page-margin` 16px — `code.html:84-90`

### Tipografia
| Categoria | Família | Pesos | Tokens (tamanho/lineHeight/letterSpacing/weight) |
|---|---|---|---|
| headline / title | Red Hat Text | 600 | `headline-lg` 22/28/-0.25/600; `headline-md` 18/24/-0.15/600; `title-md` 15/20/0/600; `title-sm` 13/18/0/600 |
| body | Instrument Sans | 400 | `body-md` 14/20/0/400; `body-sm` 12/17/0.1/400 |
| label | Instrument Sans | 600 | `label-lg` 13/18/0.1/600; `label-sm` 12/14/0.25/600 |
| mono | Red Hat Mono | 500 | `mono-sm` 12/14/0/500 |

`[FATO]` `code.html:91-106`. Fontes carregadas via Google Fonts em `code.html:6-9`; ícones Material Symbols Outlined em `code.html:10`.

### Motion
- `state-change` 100ms `ease-out`; `surface-enter` 200ms `cubic-bezier(0.2,0,0,1)`; `surface-exit` 150ms `cubic-bezier(0.3,0,1,1)` — `code.html:107-114`

[INFERÊNCIA] Declarar como variáveis CSS `:root` em `apps/web/src/styles.css` (mesmo padrão dos outros `design-spec-*.md`) e/ou `@theme` do Tailwind v4, consumindo via classes utilitárias existentes (`bg-dark-surface`, `text-dark-on-surface-variant`, etc.).

---

## 3. Grid desktop e layout

Wrapper externo: `min-h-[1024px] flex flex-col bg-dark-background` — `[FATO] code.html:52` (altura fixa do host; no React corresponder ao contêiner de rota da aplicação).

`<main>`: `flex-1 flex flex-col lg:flex-row min-w-0 bg-dark-background` — `[FATO] code.html:53`

| Coluna | Classes (trecho) | Largura |
|---|---|---|
| 1 — Lista de conversas | `w-full lg:w-72 xl:w-80 shrink-0 min-w-0 bg-dark-surface border-b lg:border-b-0 lg:border-r border-dark-outline-variant flex flex-col` | lg: 288px (`w-72`), xl: 320px (`w-80`); mobile: 100% (empilhada) |
| 2 — Conversa ativa | `flex-1 min-w-0 bg-dark-background flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-dark-outline-variant` | restante |
| 3 — Painel contato/CRM | `w-full lg:w-72 xl:w-80 shrink-0 min-w-0 bg-dark-surface p-gutter-md xl:p-gutter-lg flex flex-col gap-gutter-md` | lg: 288px / xl: 320px; mobile: 100% (empilhada) |

`[FATO]` `code.html:54-70`.

### Header da conversa (coluna 2, topo)
`bg-dark-surface px-gutter-md xl:px-gutter-lg py-gutter-md border-b border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm relative` — `[FATO] code.html:261-265`

### Janela 24h WhatsApp (linha acima do composer)
`inline-flex items-center gap-1.5 font-mono text-mono-sm text-dark-on-surface-variant tabular-nums` com ponto `w-1.5 h-1.5 rounded-full bg-dark-secondary` e texto "Janela 24h WhatsApp ativa • 21h restantes"; ao lado status copilot `hidden` por padrão `text-dark-primary` label-sm "Rascunho sugerido pela IA" — `[FATO] code.html:462-468`

### Composer (rodape fixo da coluna 2)
Form: `rounded-md bg-dark-surface-container-low border border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm focus-within:border-dark-primary` — `[FATO] code.html:471`. Contém: chip de anexo pendente (hidden), textarea modo texto, barra de gravação (hidden), linha de ações (anexar / Sugerir resposta / mic / Enviar). `[FATO] code.html:471-512`.

[INFERÊNCIA] Mobile (<lg): colunas empilhadas em ordem lista → conversa → painel; sem botão "voltar" na referência (não especificado).

---

## 4. Inventário de componentes visuais por coluna

### Coluna 1 — Lista de conversas (`code.html:92-259`)

1. Header: "Conversas" (`font-headline text-headline-md text-dark-on-surface truncate`) + badge numérico `inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-dark-surface-container-high text-dark-on-surface font-mono text-mono-sm tabular-nums` com valor "5". `[FATO] code.html:96-106`
2. Busca: `<input id="chat-search" type="search" oninput="filterChats(this.value)" placeholder="Buscar conversas (⌘K)...">` com lupa `search` absoluta `left-3`; classes `w-full pl-9 pr-3 py-gutter-sm rounded bg-dark-surface-container-lowest border border-dark-outline-variant text-dark-on-surface placeholder-dark-outline font-body text-body-sm focus:outline-none focus:border-dark-primary focus:ring-1 focus:ring-dark-primary`. `[FATO] code.html:113-119`
3. Pílulas (tablist, `role="tablist"`): Todas (5), Não lidas (2), Com IA (1), Sem CRM (3). Ativa: `bg-dark-primary-container text-dark-on-primary-container`; inativas: `bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface`. Todas `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-label text-label-sm transition-colors duration-state-change`. Contadores `font-mono text-mono-sm tabular-nums`. `[FATO] code.html:125-149`
4. Botão "Etiquetas" que abre popover (`#tag-filter-popover`, `hidden`, `w-64`, `z-30`, `shadow-xl`) com: limpar, opções de tag (`#tag-filter-options`), formulário criar tag (`input#filter-new-tag-input` + botão Criar `bg-dark-primary-container`) e seletor de cor (5 dots: primary/secondary/tertiary/error/neutral, `w-4 h-4 rounded-full`, anel `ring-2 ring-dark-on-surface ring-offset-1 ring-offset-dark-surface-container-high` na selecionada). `[FATO] code.html:151-211`
5. Lista (`#chat-list-items`, `flex-1 flex flex-col divide-y divide-dark-outline-variant`): itens são `<button onclick="selectChat('id')">` com avatar iniciais `w-9 h-9 rounded-full bg-dark-surface-container-highest border border-dark-outline-variant font-title text-title-sm`, nome `title-sm text-dark-on-surface truncate`, hora `mono-sm text-dark-on-surface-variant tabular-nums`, preview `body-sm text-dark-on-surface-variant truncate`, pílula CRM ("Sem CRM" com borda, ou estágio em `bg-dark-secondary-container text-dark-on-secondary-container` quando sincronizado), até 2 chips de tag (`bg-dark-surface-container-high text-{cor}` com dot `w-1.5 h-1.5 rounded-full {meta.dot}`) e badge de não lidas `min-w-5 h-5 px-1.5 rounded-full bg-dark-primary-container text-dark-on-primary-container`. Linha ativa: `bg-dark-surface-container-high`; inativa: `bg-dark-surface hover:bg-dark-surface-container-low`. `[FATO] code.html:213-260`
6. Estados vazios: "Nenhuma conversa encontrada" (ícone `forum`); rodapé "Sem mais conversas" (`border-t`). `[FATO] code.html:263-277`

### Coluna 2 — Conversa ativa (`code.html:261-512`)

**Header (contact header):**
- Avatar `id="active-avatar"` `w-10 h-10 rounded-full bg-dark-surface-container-highest border border-dark-outline-variant flex items-center justify-center font-title text-title-sm` com iniciais "CF". `[FATO] code.html:270`
- Nome `title-md text-dark-on-surface truncate` + ponto online `w-2 h-2 rounded-full bg-dark-secondary`; meta `body-sm text-dark-on-surface-variant` "WhatsApp • Veloce Tech". `[FATO] code.html:271-276`
- Agent Mode Switcher: botão `#agent-switcher-btn` (`aria-expanded`, ícone `person`, label "Modo Humano" `label-lg`, `expand_more`), classes `inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-dark-surface-container-high border border-dark-outline-variant text-dark-on-surface hover:bg-dark-surface-container-highest`. `[FATO] code.html:284-292`
- Dropdown IA (`#ai-delegation-dropdown`, `hidden`, `absolute right-0 top-12 w-80 rounded-md bg-dark-surface-container-high border border-dark-outline-variant p-gutter-sm z-40 shadow-xl`): header "Delegar para Agente de IA" + "3 fluxos" `text-dark-primary`; 3 menu items (Qualificação de Leads IA com chip "Recomendado" `bg-dark-primary-container`, Suporte Técnico N1 `text-dark-secondary`, Agendamento Comercial `text-dark-tertiary`, todos `p-gutter-sm rounded hover:bg-dark-surface-container-highest`, borders `border-dark-primary/40` apenas no recomendado); separador + "Manter em Modo Humano" (`setWorkflowState(1)`). `[FATO] code.html:294-329`
- Botão "Vincular CRM" `#header-crm-btn` (`setWorkflowState(4)`, ícone `person_add`). `[FATO] code.html:331-333`
- Badge sincronizado `#header-crm-synced-badge` (`hidden` inicialmente): `bg-dark-secondary-container text-dark-on-secondary-container`, ícone `check_circle`, "CRM Sincronizado". `[FATO] code.html:335-338`

**Thread (`#message-thread`, `p-gutter-md xl:p-gutter-lg flex flex-col gap-gutter-lg`):**
- Dividor de evento: `flex items-center justify-center my-1` > chip `inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-dark-surface-container-low border border-dark-outline-variant font-body text-body-sm text-dark-on-surface-variant` com ícone e texto; opcionalmente botão ação (`text-dark-primary hover:underline font-label text-label-sm ml-1`, ex.: "Cadastro rápido" → `setWorkflowState(4)`, "Assumir agora" → `takeoverToHuman()`). `[FATO] code.html:320-333` e `code.html:1006-1012`
- Bolha recebida (customer): `flex flex-col items-start gap-1 max-w-xl`; autor+hora `label-sm`/`mono-sm text-dark-outline tabular-nums`; balão `p-gutter-md rounded-md bg-dark-surface-container border border-dark-outline-variant text-dark-on-surface`, texto `body-md text-pretty`. `[FATO] code.html:991-999`
- Bolha IA (ai): `self-end max-w-xl`; chip `Resposta IA • {autor}` `bg-dark-primary-container text-dark-on-primary-container` com ícone `smart_toy`; balão `bg-dark-surface-container-high border border-dark-primary/50`. `[FATO] code.html:999-1006`
- Bolha enviada (human): `self-end max-w-xl`; balão `bg-dark-surface-container-highest border border-dark-outline-variant`; pode conter chip de anexo (`bg-dark-surface-container border border-dark-outline-variant`, ícone + nome + tamanho) e player de áudio (botão `play_arrow`/`pause` `w-8 h-8 rounded-full bg-dark-primary-container`, barrinhas `bg-dark-primary`/`bg-dark-outline`, duração `mono-sm text-dark-on-surface-variant tabular-nums`). `[FATO] code.html:1014-1060`

**Composer:**
- Linha de ações: `attach_file` (`w-8 h-8 rounded hover:bg-dark-surface-container-high`), "Sugerir resposta" (`px-2 py-1 rounded text-dark-primary hover:bg-dark-surface-container-high font-label text-label-sm`, ícone `auto_awesome`), mic `w-8 h-8` (oculto quando há texto ou anexo pendente), Enviar primário `bg-dark-primary-container text-dark-on-primary-container font-label text-label-lg hover:bg-dark-primary` com ícone `send`. `[FATO] code.html:486-504`
- Textarea `#composer-input` `rows="2" placeholder="Enviar mensagem..." font-body text-body-md resize-none`, bg transparente, sem focus ring. `[FATO] code.html:480-484`
- Chip anexo pendente `#composer-attachment-chip` (`hidden` por padrão): `inline-flex items-center justify-between gap-2 px-gutter-sm py-1.5 rounded bg-dark-surface-container border border-dark-outline-variant self-start max-w-full`; ícone, nome `label-sm truncate`, tamanho `mono-sm`, botão remover (`close`). `[FATO] code.html:474-484`
- Barra de gravação `#composer-recording-bar` (`hidden`): dot `bg-dark-error animate-pulse`, "Gravando áudio" `label-lg`, timer `mono-sm text-dark-primary tabular-nums`; botões Cancelar e Enviar áudio (`bg-dark-secondary-container text-dark-on-secondary-container hover:bg-dark-secondary`). `[FATO] code.html:506-512`
- Popover anexos (`#attachment-popover`, `hidden`, `w-72`, `z-30`): 2 amostras (PDF `description` text-dark-primary; imagem `image` text-dark-secondary) com nome `title-sm truncate` + tipo/tamanho `body-sm`; opção "Escolher do computador..." (`upload_file`, `border-t`) que aciona `<input id="local-file-input" type="file" hidden onchange="handleLocalFileSelected(event)">`. `[FATO] code.html:433-460`

### Coluna 3 — Detalhes do Contato e CRM (`code.html:513-803`)

Container: `bg-dark-surface p-gutter-md xl:p-gutter-lg flex flex-col gap-gutter-md` — `[FATO] code.html:513`

**Card do contato (`#contact-profile-card`, oculto no state 4):**
- Avatar: `img#drawer-avatar-img src="images/image_1.png"` `w-14 h-14 rounded-full object-cover border border-dark-outline-variant` + fallback `#drawer-avatar-fallback` (`hidden` quando há imagem) `w-14 h-14 rounded-full bg-dark-surface-container-highest border border-dark-outline-variant font-title text-title-md` com iniciais; ponto online absoluto `bottom-0 right-0` `w-3 h-3 bg-dark-secondary border-2 border-dark-surface-container`. `[FATO] code.html:544-549`
- Nome `title-md text-dark-on-surface truncate`; telefone `mono-sm text-dark-on-surface-variant tabular-nums` ("+55 (11) 98432-1904"); canal `body-sm text-dark-secondary` ("WhatsApp Business • Online"). `[FATO] code.html:550-554`
- Ações: "Copiar nº" (`content_copy`, `copyContactPhone()`, label troca para "Copiado!" por 1500ms) e "Editar dados" (`edit_note`, `setWorkflowState(4)`), `inline-flex ... px-2 py-1.5 rounded bg-dark-surface-container-low hover:bg-dark-surface-container-high border border-dark-outline-variant font-label text-label-sm`. `[FATO] code.html:557-572`
- Etiquetas: rótulo "Etiquetas" + botão adicionar (`add`, `toggleTagPickerPopover()`); chips de tag com botão remover `close` (`toggleContactTag(t)`); popover `#tag-picker-popover` com tags disponíveis (selecionadas `bg-dark-primary-container text-dark-on-primary-container`, dot `bg-dark-on-primary-container`) e formulário criar tag com seletor de cor. `[FATO] code.html:574-613`

**Painéis de CRM (máquina de estados):**
- State 1/2/3 — não vinculado (`#crm-panel-unlinked`): cabeçalho "Registro no CRM" + badge aviso `link_off` "Não vinculado" (`bg-dark-surface-container-high text-dark-primary border border-dark-outline-variant`); card-action com texto e botão "Adicionar ao CRM" (`person_add`, `setWorkflowState(4)`, `bg-dark-primary-container`). `[FATO] code.html:616-642`
- State 4 — cadastro rápido (`#crm-panel-quickadd`, `hidden`): header "Cadastro Rápido CRM" + "09. Dados extraídos pela IA" `text-dark-primary`, botão fechar `close` → `setWorkflowState(3)`; form `handleSaveCrm` com campos Nome ("Camila Ferreira"), Empresa ("Veloce Tech"), E-mail ("camila.ferreira@velocetech.com.br"), Telefone (`font-mono text-mono-sm tabular-nums`), Estágio do Funil (`select`: Qualificação • Enterprise / Proposta Enviada / Novo Lead), Notas da IA (textarea pré-preenchida); botão "Salvar no CRM" primário `w-full`. `[FATO] code.html:645-709`
- State 5 — sincronizado (`#crm-panel-synced`, `hidden`): cabeçalho + badge sucesso `check_circle` "Sincronizado"; registro vinculado com Empresa, E-mail (`truncate`), Estágio (`text-dark-secondary`), Valor estimado `mono-sm tabular-nums` "R$ 18.400/ano". `[FATO] code.html:712-745`

**Tabs secundárias (`#drawer-secondary-tabs`, `role="tablist"`, `grid grid-cols-2`):** Anotações (count `mono-sm text-dark-primary`, "2") e Mídias ("6 itens"); ativa `bg-dark-surface-container-high text-dark-on-surface`, inativa `text-dark-on-surface-variant hover:text-dark-on-surface`. `[FATO] code.html:748-766`

**Anotações (`#contact-notes-section`, oculto no state 4 ou tab ≠ notes):** "Anotações" + "IA & Equipe"; lista (`#contact-notes-list`): cada nota `p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant`; autor chip IA `bg-dark-surface-container-high text-dark-primary` ícone `auto_awesome` ou Você `text-dark-secondary` ícone `person`; hora `mono-sm text-dark-on-surface-variant`; texto `body-sm text-pretty`. Vazio: "Nenhuma anotação ainda." Form `handleAddNote`: `input#note-input` placeholder "Adicionar anotação..." + botão Salvar. `[FATO] code.html:769-803` e `code.html:1064-1092`

**Mídias (`#contact-media-section`, `hidden` quando tab ≠ media):** "Mídias e arquivos" + "6 itens" `mono-sm`; grid `grid-cols-3 gap-gutter-sm`: thumbnail `w-full h-16 object-cover` (`images/image_2.png`), segundo thumb base64 inline (placeholder de evidência — não reutilizar), chip overflow `+4` `bg-dark-surface-container-high`; lista de arquivos recentes (`p-gutter-sm rounded bg-dark-surface-container-low border border-dark-outline-variant flex items-center gap-gutter-sm`): ícone `description`/`mic` em `w-8 h-8 rounded bg-dark-surface-container-high`, nome `label-sm truncate`, meta `mono-sm text-dark-on-surface-variant tabular-nums` ("1.4 MB • Hoje", "0:42 • 14:19"). `[FATO] code.html:772-803`

---

## 5. Estados interativos e handlers JS (função:linha em `code.html`)

Máquina de estados `setWorkflowState(stateNum)` (`code.html:989`): `1` = humano, CRM não vinculado; `2` = dropdown IA aberto; `3` = IA ativa (workflow selecionado); `4` = cadastro rápido CRM aberto; `5` = CRM sincronizado. Inicializa em `1` ao carregar (`code.html:1550`).

| Interação | Handler (linha) | Comportamento |
|---|---|---|
| Busca conversas | `filterChats(val)` :1323 | `oninput` de `#chat-search`; filtra nome/empresa (case-insensitive); ⌘K foca o input (listener `keydown`, `code.html:1540`) |
| Filtros pílula | `setInboxTab(btn, filter)` :1310 | Todas / Não lidas / Com IA / Sem CRM; re-render lista |
| Filtro etiquetas (popover) | `toggleTagFilterPopover()` :1203, `setTagFilter(tag)` :1212, `handleCreateCustomTag(event,'filter')` :1254, `selectNewTagColor(color)` :1192 | abrir/fechar, aplicar/limpar filtro, criar tag com cor selecionada |
| Abrir conversa | `selectChat(id)` :1299 | zera não lidas; state 5 se `crmLinked`, senão state 1; re-render tudo |
| Dropdown IA | `toggleDelegationDropdown()` :1286 | alterna state 1 ↔ 2 (abre/fecha dropdown via `setWorkflowState`) |
| Escolher fluxo IA | `selectBotWorkflow(name)` :1294 | `Qualificação de Leads IA` / `Suporte Técnico N1` / `Agendamento Comercial` → state 3; adiciona evento + bolha IA na thread |
| Manter humano | (dentro do dropdown) `setWorkflowState(1)` | state 1 |
| Vincular CRM / cadastro rápido | `setWorkflowState(4)` (header :332 e card :640) | abre painel state 4 |
| Salvar no CRM | `handleSaveCrm(e)` :1328 | espelha nome/telefone/empresa/e-mail/estágio no header e registro sincronizado; grava nota "IA" se houver texto de notas; `chat.crmLinked = true` → state 5 |
| Assumir (takeover) | `takeoverToHuman()` :1350 | switcher → "Modo Humano (Assumido)", ícone `person`, foco no composer |
| Tabs contato | `setDrawerTab(tab)` :1360 | Anotações ↔ Mídias (mostra/esconde seções) |
| Copiar telefone | `copyContactPhone()` :1276 | `navigator.clipboard.writeText`; label "Copiado!" → "Copiar nº" após 1500ms |
| Etiquetas do contato | `toggleTagPickerPopover()` :1230, `toggleContactTag(tag)` :1239, `handleCreateCustomTag(event,'drawer')` :1254 | picker, adicionar/remover tag do contato ativo, criar tag |
| Anexo amostra | `attachSampleFile(name, size, icon)` :1397 | define `pendingAttachment`, fecha popover, render chip, foco input |
| Anexo local | `triggerLocalFilePicker()` :1404, `handleLocalFileSelected(e)` :1408 | clique programático no `<input type=file hidden>`; lê tamanho e tipo, mapeia ícone (`image` vs `description`) |
| Remover anexo | `clearPendingAttachment()` :1418 / `renderPendingAttachment()` :1424 | esconde/mostra chip |
| Voz (placeholder) | `startVoiceRecording()` :1443, `cancelVoiceRecording()` :1456, `sendVoiceRecording()` :1467, `toggleAudioPlayback(btn)` :1486, `formatDuration(sec)` :1437 | gravação simulada (timer, sem mic real), envia áudio com `audioDuration`, play/pause só troca ícone |
| Copilot | `suggestCopilotReply()` :1494 | preenche composer com sugestão por contato (mapa camila/rafael/beatriz/lucas/mariana + default), mostra status "Rascunho sugerido pela IA", foco input |
| Envio | `updateComposerActions()` :1512, `handleSendMessage(e)` :1520 | esconde mic se texto ou anexo pendente; envia texto e/ou anexo pendente, limpa, esconde status copilot, re-render lista e thread |
| Dados iniciais | `conversations` :730-788, `availableTags` :790-800 | 5 contatos (camila ativa), 4 tags com cores; state inicial `currentState = 1`, `activeChatId = 'camila'` |

Renderizadores que o componente React deve espelhar: `renderChatList` :789, `renderMessages` :856, `renderContactDrawer` :1107, `renderContactTags` :1127, `renderTagFilterOptions` :1168, `renderNotes` :1064, `renderPendingAttachment` :1424.

---

## 6. Assets e avatar no React real

| Asset | Caminho na referência | Onde aparece |
|---|---|---|
| `image_1.png` | `/tmp/stitch_ref/images/image_1.png` → referenciado como `images/image_1.png` (`code.html:546`) | Foto do perfil de Camila no card do contato (coluna 3); `alt="Foto de Camila Ferreira"` |
| `image_2.png` | `/tmp/stitch_ref/images/image_2.png` | Primeira thumbnail da grid "Mídias e arquivos" (aba Mídias, coluna 3), `alt="Captura do painel compartilhada"` (`code.html:716`) |
| (base64 inline) | embutido no HTML (`code.html:720`) | Segundo thumbnail — placeholder de evidência, não reutilizar |

**Tratamento de avatar no React real (`[INFERÊNCIA]`):**
- Se o contato tiver `fotoUrl`: render `<img src={fotoUrl} alt="Foto de {nome}">` com `object-cover`, raio `full`, borda `border-dark-outline-variant`; em erro de carga (`onError`), mostrar fallback de iniciais.
- Sem foto: fallback iniciais (primeiras 2 letras maiúsculas do nome, ex. "CF", "RM"), texto `font-title text-title-sm/md`, fundo `bg-dark-surface-container-highest`, borda `border-dark-outline-variant`.
- Tamanhos: lista `w-9 h-9` (title-sm); header conversa `w-10 h-10` (title-sm); card contato `w-14 h-14` (title-md).
- Ponto de conexão online: `w-2 h-2` (header) / `w-3 h-3` (card) `bg-dark-secondary` absoluto.

---

## 7. Riscos de regressão e decisões

1. **Rota /inbox guardada:** `RequireDevRoute` + `canAccessDevRoute` (dev-routes) — manter exatamente como está; a nova view deve render sob a mesma condição de rota. Não alterar `App.tsx` além da troca do elemento da rota. `[INFERÊNCIA]`
2. **Estado compartilhado:** o Rail (`shell/Rail.tsx:102`) exibe `inboxUnread` vindo de `/api/inbox/unread`. A referência é front-end estático com dados mock (`conversations` em `code.html:730`); não tocar API nem o contador do shell. `[INFERÊNCIA]`
3. **Componentes existentes do inbox antigo** (`InboxPage`, `UnifiedConversationList`, `InboxComposer`, `InboxContactPanel`, `ChannelSwitcher`, `styles/inbox.css`) não são consumidos por esta especificação; não excluir nem refatorar nesta tarefa (escopo = só a view `/inbox`). `[INFERÊNCIA]`
4. **Sem backend/IA real:** dropdown de IA, copilot, gravação de voz e sync CRM são simulações front-end da referência (sugestões estáticas por contato, `setInterval` de timer). Qualquer integração real com `apps/api` é fora de escopo. `[INFERÊNCIA]`
5. **Mobile:** a referência não define botão de voltar nem navegação entre colunas em <lg; se o host do avantCRM tiver navbar lateral fixa, as colunas ficam empilhadas com `w-full`. Confirmar comportamento desejado com o produto antes de implementar mobile. `[INFERÊNCIA]`
6. **Acessibilidade:** a referência usa `role="tablist/tab/menu/menuitem"`, `aria-expanded`, `aria-label`, inputs com label visível, ícones `aria-hidden`. Reproduzir os mesmos atributos no React para não perder a11y da réplica. `[INFERÊNCIA]`

---

## 8. Mapeamento sugerido para implementação (não editado nesta tarefa)

- `apps/web/src/pages/inbox/PulseDeskInbox.tsx` — componente raiz da view (substitui `PulseDeskPage`), estado da máquina (`currentState`), dados mock (`conversations`, `availableTags`, `contactNotes`, `contactPhones`) e renderizadores.
- `apps/web/src/components/inbox/` — `InboxList`, `ChatRow`, `InboxThread`, `MessageBubble` (customer/ai/human/event), `InboxComposer`, `AttachmentPopover`, `VoiceBar`, `ContactDrawer`, `CrmPanel` (unlinked/quickadd/synced), `TagPopover`, `AiDelegationDropdown`.
- Tokens: `apps/web/src/styles.css` (`:root` com as cores/raios/espaçamentos da seção 2) — reaproveitar convenção dos `design-spec-*.md` existentes.
- Remover: `apps/web/src/pages/PulseDeskPage.tsx`, `apps/web/public/pulsedesk/`, rota apontando para o novo componente.

Espec baseada exclusivamente em `/tmp/stitch_ref/code.html` e `.replica-evidence/reference/resumo.md`; não houve leitura de implementação React existente do inbox para esta entrega.
