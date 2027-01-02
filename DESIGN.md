---
name: avantCRM
description: Sistema visual Operação Limpa: light mobile-first sobre branco-stone, hero laranja, cards brancos amplos para operação comercial B2B multi-tenant.
colors:
  primary: "#C2410C"
  primary-strong: "#B03309"
  accent-metric: "#FA541C"
  hero-from: "#C2410C"
  hero-to: "#9C2A04"
  canvas: "#FAFAF9"
  sidebar: "#F5F5F4"
  surface: "#FFFFFF"
  subtle: "#F5F5F4"
  border: "#E7E5E4"
  border-strong: "#D6D3D1"
  ink-title: "#1C1917"
  ink-value: "#44403C"
  ink-muted: "#716D67"
  ink-faint: "#8A857F"
  tile-orange-bg: "#FFE9D9"
  tile-orange-fg: "#C2410C"
  tile-amber-bg: "#FEF0D3"
  tile-amber-fg: "#92580A"
  tile-coral-bg: "#FFE3DE"
  tile-coral-fg: "#B3372A"
  tile-sand-bg: "#F3EAD9"
  tile-sand-fg: "#6F5B33"
  tile-green-bg: "#E3F6E9"
  tile-green-fg: "#067A44"
  tile-blue-bg: "#E3EDFF"
  tile-blue-fg: "#1D4FA3"
  success: "#05603A"
  warning: "#8A4503"
  danger: "#B3261E"
  info: "#1E40AF"
  bubble-read: "#2563EB"
typography:
  headline:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: "normal"
  data:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "normal"
  scale:
    micro-caps: "7px"
    badge: "8px"
    caption: "9px"
    meta: "10px"
    label-size: "11px"
    data-size: "12px"
    body-size: "13px"
    composer: "14px"
    lead: "15px"
    title-size: "16px"
    section: "17px"
    display-sm: "18px"
    headline-size: "20px"
    display-md: "21px"
    display-lg: "22px"
    display-xl: "23px"
    hero-sm: "24px"
    hero-md: "27px"
    hero-lg: "28px"
    hero-xl: "30px"
    score: "38px"
rounded:
  micro: "1px"
  chip-sm: "2px"
  chip: "3px"
  field: "4px"
  tag: "5px"
  sm: "6px"
  input-sm: "7px"
  md: "8px"
  input: "9px"
  lg: "11px"
  control: "12px"
  sheet-sm: "12px"
  sheet: "13px"
  card: "14px"
  sheet-lg: "14px"
  panel: "20px"
  card-lg: "20px"
  xl: "20px"
  hero: "24px"
  modal: "24px"
  sheet-bottom: "28px"
  pill: "999px"
  circle: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#FFFFFF"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "9px 14px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-title}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  input:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink-title}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
---

# Design System: avantCRM

## 1. Overview

**Creative North Star: "Operação Limpa"**

O avantCRM é usado em ciclos frequentes de triagem comercial no desktop do escritório e, cada vez mais, no celular entre um cliente e outro. Por isso o sistema é **light e mobile-first** (decisão do usuário, 2027-01-01, substituindo a direção dark "Noite de Operação" de 2026-12-14): canvas branco-stone `#FAFAF9` (o creme/bege inicial foi removido no QA visual — sujava a tela e pesava o laranja), cards brancos amplos, neutros stone dessaturados e **laranja como cor de marca** — primária `#C2410C`, hero em degradê para `#9C2A04`, métrica viva `#FA541C`. Cada tela é desenhada primeiro para o celular (uma coluna, toque, ação principal ao alcance do polegar); o desktop não é a versão encolhida, e sim a mesma tarefa com as propriedades que a largura libera: colunas do kanban, três painéis do inbox, tabela densa de contatos.

A referência visual é o fintech limpo de telas empilhadas (hero saturado, card de ações rápidas sobreposto, grade de atalhos, bottom-nav dockada com recorte côncavo central e FAB encaixado nele) — com o roxo trocado pelo laranja da marca. A interface deve transmitir clareza e proximidade (*"Precisa, direta e confiável"* — PRODUCT.md) sem virar promoção: o laranja comanda regiões inteiras onde há identidade (hero, FAB), e é contido no resto.

**Key Characteristics:**
- Neutros stone dessaturados (`#FAFAF9` → `#F5F5F4`), hairlines claras; nada de bege/creme saturado nem slate azulado — o calor da tela é só o laranja.
- Laranja em três papéis nomeados: primária verificada, hero/FAB, métrica sem texto pequeno.
- Mobile-first com bottom-nav dockada (recorte central + FAB de Chat encaixado na linha do topo); desktop mantém rail + painéis.
- Ícones SVG autorais em tiles tintados por domínio (Fase 1); traço monocromático atual é o estado legado.
- Motion de estado apenas (150–250ms, ease-out), nunca coreografia de entrada.

**Status das fases:** Fases 0–4 **entregues** — tokens; primitivos; shell mobile; piloto Dashboard/Lead; rollout completo (Negócios, Inbox, Campanhas, Conexões, Auth; Agenda/Tarefas/Financeiro/Equipe/Novidades/Console herdam pelos tokens/primitivos). O sistema está em manutenção: telas novas nascem sobre estes tokens e primitivos.

## 2. Colors

Um laranja sobre branco-stone limpo. A estrutura é neutra e quieta; o laranja aparece onde há marca, ação ou estado — e ocupa a região inteira do hero e do FAB.

### Primary
- **Laranja Primária** (`#C2410C`, `--primary-bg`): fundo de botão primário com texto branco — **5.18:1** (AA para texto pequeno, calculado). Hover `--primary-bg-hover` `#B03309` (6.32:1).
- **Laranja Métrica** (`#FA541C`, `--orange-500`): gráficos, dots, ícones, trilho de assinatura, preenchimentos **sem texto pequeno por cima**. Branco sobre ele dá só 3.31:1 — texto sobre `#FA541C` só com tinta escura quente (ex.: `#1A0E00`, ≥5.26:1).
- **Hero** (`linear-gradient(135deg, #C2410C, #9C2A04)`, `--hero-gradient`): regiões de identidade (cabeçalho do Dashboard, cards de próxima ação). Branco ≥5.13:1 nos dois stops; texto suave `#FFF3E8` ≥4.70:1. Em Forced Colors o degradê some — a informação nunca pode depender dele.

### Neutral (stone)
- **Canvas** (`#FAFAF9`): fundo da app. **Sidebar** (`#F5F5F4`). **Superfície** (`#FFFFFF`): cards e painéis. **Sutil** (`#F5F5F4`): inputs, hover, chips. **Hover** (`#E7E5E4`).
- **Título** (`#1C1917`, 17.49:1 sobre branco). **Valor** (`#44403C`, 10.27:1). **Muted** (`#716D67`, 5.14:1 sobre branco, 4.71:1 sobre sutil) — piso de texto. **Faint** (`#8A857F`, 3.66:1) só ícones/dots/bordas, nunca texto.
- **Hairlines**: `#E7E5E4` padrão, `#D6D3D1` forte, `#F0EEEC` entre linhas.

### Semantic
- **Sucesso/WhatsApp** (`#05603A` sobre `#E6F7EE`, 6.90:1): conectado, recebido. Verde é exclusivo do canal WhatsApp e de sucesso — nunca decoração.
- **Warning** (`#8A4503` sobre `#FEF3E2`, 6.52:1). **Danger** (`#B3261E` sobre `#FBE7E6`, 5.50:1). **Info** (`#1E40AF` sobre `#EFF6FF`).
- **Lido** (`#2563EB`): tick duplo de leitura (ícone, não texto).

### Tiles por domínio
Pares fechados (fundo/ícone, todos ≥4.42:1): laranja `#FFE9D9/#C2410C`, âmbar `#FEF0D3/#92580A`, coral `#FFE3DE/#B3372A`, areia `#F3EAD9/#6F5B33`, verde (só WhatsApp) `#E3F6E9/#067A44`, azul (só informação) `#E3EDFF/#1D4FA3`. Fora destes pares, cor de tile nova é decisão de sistema, não improviso por tela.

### Named Rules
**The Warm Neutral Rule.** Todo neutro (texto, borda, sombra, scrollbar, scrim) é tintado de calor. Cinza frio de qualquer tipo é bug visual, mesmo com contraste aprovado.
**The Primary Pair Rule.** Texto pequeno branco só sobre `--primary-bg`/`--hero-*`. Sobre `--orange-500`, só tinta escura quente ou nenhum texto.
**The AA Floor Rule.** Nenhum texto abaixo de `--ink-500` (`#716D67`, 5.14:1 branco / 4.71:1 subtle). `--ink-400` (`#8A857F`) é ícone/dot; `--ink-300` (`#D6D3D1`) é decorativo (glifos), nunca letra.
**The Tile Rule.** Cor de domínio vive no tile e sempre acompanha ícone + rótulo textual; verde fora do WhatsApp e azul fora de informação não entram. Cor nunca carrega o significado sozinha.

## 3. Typography

**Display Font:** Plus Jakarta Sans (com system-ui de fallback) — mantida deliberadamente: é a face já estabelecida do produto e a geométrica amigável da categoria da referência; trocá-la seria um exercício de identidade separado.
**Body Font:** Plus Jakarta Sans (com system-ui de fallback)
**Label/Mono Font:** JetBrains Mono (apenas dados: IDs, valores tabulares)

**Character:** Uma família só, sem pares decorativos. Escala atual densa de ferramenta (13px desktop); telas redesenhadas mobile-first (Fases 3+) sobem o corpo para ~15px e os títulos para 20–24px no celular, mantendo a densidade no desktop por layout, não por encolher letra.

### Hierarchy
- **Headline** (700, 20px, 1.3, −0.02em): título de página/gaveta.
- **Title** (700, 16px, 1.35, −0.01em): cabeçalho de painel e conversa.
- **Body** (400, 13px, 1.5): texto corrido; composer a 14px por legibilidade de digitação.
- **Label** (600, 11–12.5px): rótulos, abas, botões. Sentence case, sem tracking largo.
- **Data** (JetBrains Mono, 12px): IDs, contadores, valores numéricos. Números tabulares sempre que comparáveis.

### Named Rules
**The One Family Rule.** Sem display font em label, botão ou dado. Hierarquia vem de peso e tamanho, não de fonte nova.

## 4. Elevation

Sombras **quentes e difusas** (offset + blur, tingidas de laranja/marrom): `--shadow-warm-card` em repouso elevado pontual, `--shadow-warm-float` em flutuantes (menus, sheets); a bottom-nav dockada usa sombra quente **para cima** a partir da borda com recorte (`shell.css`), nunca sombra flutuante de card solto. Em repouso vale **borda OU sombra**, nunca as duas fortes juntas (o "card fantasma"). Legado `--shadow-rest/pop/raised/sheet` permanece como alias aquecido enquanto as telas não migram.

### Shadow Vocabulary
- **Rest** (`0 1px 2px rgba(60,38,20,.04)`): único relevo de repouso permitido nos legados.
- **Warm Card** (`0 1px 2px rgba(90,45,5,.05), 0 12px 32px -12px rgba(154,62,10,.12)`): cards da nova linguagem.
- **Warm Float** (`0 4px 12px rgba(154,62,10,.08), 0 24px 48px -16px rgba(154,62,10,.18)`): popovers, sheets. A bottom-nav dockada não usa esta sombra: usa `0 -14px 28px -14px rgba(154,62,10,.22)` projetada para cima a partir do topo recortado.
- **Sheet** (`-8px 0 32px -4px rgba(70,40,10,.14), -1px 0 0 var(--border)`): gavetas à direita; bottom-sheets mobile usarão Warm Float.

### Named Rules
**The Border-or-Shadow Rule.** Um elemento declara a elevação uma vez: ou hairline, ou sombra. Sombra sem offset (halo) é decoração e não entra.
**The Focus Rule (foco clean, 2027-01-01 — substitui o anel em tudo).** Nunca `outline` nem halo `box-shadow` ao redor do elemento focado, em nenhuma superfície: o anel clipa em containers com `overflow` e vira moldura cortada. Foco visível = fundo sutil (`--focus-bg` via `:focus-visible` global); campos = só a borda (`--focus-border`/`--orange-600`, `--danger-fg` quando inválido); regiões roláveis focáveis (`.datatable-scroll`) = inset 1px discreto ou nenhum foco. Tokens `--focus-outline`/`--focus-ring*`/`--danger-ring` foram removidos — reintroduzi-los é bug.

## 5. Components

### Buttons
- **Shape:** raio `--radius-control` (12px) no botão denso; `.button-pill` (Fase 1) é a forma mobile-first: altura `--touch-min` (44px) e raio pill.
- **Primary:** fundo `--primary-bg` (`#C2410C`), texto branco 11px/600 (5.18:1), padding 9px 14px. Hover `--primary-bg-hover`.
- **Secondary/Ghost:** fundo `--bg-surface`, texto título, hairline `--border-strong`; ghost sem fundo.
- **Danger:** `--danger` com tint `--danger-bg`.
- **States:** hover escurece a primária; foco **sem anel** (ver regra); disabled sem affordance de clique; loading com spinner no botão.

### Chips & Tabs (filtros de lista e canal)
- **Style:** texto simples, sem pill cheia nem fundo colorido. Inativo em `--ink-500`; ativo em `--ink-950` com sublinhado de 2px na cor do contexto (laranja ou cor da conexão).
- **Counts:** só não-lidas ganha contador (pequeno, sobre o sublinhado); demais filtros sem contador.
- **Channel switcher:** mesmo regime — aba de texto sublinhada na cor da conexão, ponto indicador da cor, badge de não-lidas do canal sempre visível.

### Cards / Containers
- **Corner Style:** card 14px, painel 20px; hero 24px, card amplo 20px e bottom-sheet 28px no topo são a escala nova (Fases 1+).
- **Background:** degraus `--bg-canvas`/`--bg-surface`/`--bg-subtle`; nunca card dentro de card.
- **Border:** hairline quente 1px — ou sombra quente, não as duas fortes (ver Elevation).
- **Internal Padding:** escala de 4px (4/8/12/16/20); mobile-first usa respiro maior (16–20px) na primeira dobra.

### Inputs / Fields
- **Style:** fundo `--bg-input` (`#FFFBF6`), hairline, raio `--radius-control`, texto título, placeholder em `--ink-500` (AA sobre o fundo do campo).
- **Focus:** clean em tudo — campos só com borda (`--focus-border`), controles com fundo sutil; nunca outline/halo (ver The Focus Rule).
- **Error:** mensagem textual em `--danger` além da cor; nunca só o vermelho.

### Navigation
- **Desktop:** rail clara (`--bg-sidebar`) retrátil 232px → 64px; marca em degradê laranja; item ativo em **pill laranja-clara** com tile branco e ícone preenchido na primária (sem trilho lateral). Busca global Ctrl+K na rail; título mora na página.
- **Mobile (<768px, Fases 2 + ajuste 2027-01-01):** bottom-nav **dockada** como na referência fintech — branca, encostada em `left/right/bottom: 0`, altura `--bottomnav-h` (66px) + `env(safe-area-inset-bottom)`, raio `--radius-hero` só nos cantos superiores e sombra quente para cima. Itens: `Início · Negócios · [Chat FAB] · Contatos · Mais` (ícone `filled` 22px + rótulo; ativo na primária). O **corte dinâmico**: uma máscara radial (`radial-gradient(circle var(--bottomnav-notch) at 50% 0, …)`) cava um recorte côncavo semicircular (`--bottomnav-notch` 38px) no centro do topo, em qualquer largura <768px; o FAB do Chat (`--bottomnav-fab` 60px, degradê hero, anel `var(--bg-surface)` de 4px) senta com o **centro exatamente na linha do topo** (`translate(-50%, -50%)`) — metade sobre o conteúdo, metade dentro do recorte, deixando um canal de ~8px entre o anel e o arco onde a página aparece. O FAB abre o Inbox com badge de não-lidas real (mesmo `/api/inbox/unread` da rail). O "Mais" continua: são muitos módulos — a sheet (bottom-sheet com grade de `IconTile`) leva Novo negócio, Campanhas, Conexões, Agenda, Tarefas, Financeiro, Equipe & IA, Novidades e Console SaaS conforme permissões. Busca global ganhou botão visível no topo mobile. A bottom-nav **some** nas rotas full-bleed (`/inbox`, `/contacts`) para não cobrir composer/lista; a rail-drill/drawer continua como alternativa pelo botão de menu.
- **The Docked Notch Rule:** recorte e FAB são um par nomeado (`--bottomnav-notch`/`--bottomnav-fab`) — nunca FAB solto sobre barra reta nem recorte sem FAB. Mudar um diâmetro exige recalcular o canal entre anel e arco (~8px) e o respiro de conteúdo (`--bottomnav-h` + metade do FAB + safe-area).

### Signature Components
- **Thread de conversa:** bolhas alinhadas pelo lado (entrada branco/texto `--ink-950`; saída verde-WhatsApp claro `--wa-out`/texto `--ink-950`), meta hora+tick por mensagem (enviando/enviado/recebido/lido), mídia cacheada no dispositivo (IndexedDB) com viewer, ações de editar/apagar por bolha.
- **Composer:** pill clara de borda hairline, clipe + campo 14px + enviar circular; colar (Ctrl+V) anexa na hora; Enter envia, Shift+Enter quebra linha. O chat de teste da IA usa o mesmo composer (anexos dentro da pílula, auto-resize até 130px, Enter IME-safe com `isComposing`/keyCode 229, hint ligado via `aria-describedby`).
- **Avatar de header:** 40px (md), `display: grid; place-items: center; line-height: 1` — nunca herdar `inline-flex` de outra classe (ícone de presença), que rouba o centramento e desloca a inicial para o canto do círculo.
- **Contact detail (gaveta):** cabeçalho fixo (avatar, nome, empresa), ações em círculos, edição inline no mesmo painel (salva via PATCH), responsável trocável inline na grade.
- **Hatched Analytics / Arc Gauge:** SVG puro autoral, barra/arco laranja sobre trilho neutro quente, valores textuais no DOM (nunca só no SVG). Acento sempre via token (`--orange-500`/`--primary-bg`) — nunca hex solto; paleta categórica: `#FA541C`, `#C2410C`, areia `#A98A68`, info `#2563EB`, sucesso `#0F8A4F`.
- **Stage Guard:** avanço bloqueado nomeia os requisitos ausentes; shake de 280ms reforça (reduced-motion troca por feedback instantâneo).

### Primitivos entregues na Fase 1
- **IconTile** (`Ui.tsx`): tile dos pares da seção 2 + ícone `filled`/`duotone` autoral; com `label`, vira célula de grade (tile + rótulo). Já usado nos resultados do Ctrl+K. Verde só para Chat/Conexões.
- **SearchPill** (`Ui.tsx`): busca pill 48px com limpar embutido; foco = borda do campo.
- **BottomSheet:** o `Sheet` atual já é bottom-sheet no mobile (snap + alça, desktop continua gaveta lateral); na Fase 1 ganhou raio `--radius-sheet-bottom` (28px) e `--shadow-warm-float`.

### Piloto entregue na Fase 3
- **HeroCard (Dashboard):** bloco `--hero-gradient` 24px com avatar, saudação, rótulo suave e receita do período; card branco de **QuickActions** (Novo negócio, Novo contato, Chat com badge, Campanha) sobreposto à base por margem negativa, como na referência.
- **Atalhos + NextActionCard (Dashboard):** grade 2-col (3-col desktop) de atalhos com tiles e contadores reais (valor em andamento, leads sem retorno 7d+); próxima ação em hero laranja calculada de dado real — lead esquecido > chat não lido — sem sinal, sem card. Métricas/gráficos seguem depois, intocados.
- **Lead hero + mover:** workspace abre com hero em degradê (avatar branco, ações WhatsApp/Ligar/E-mail/Nota em contorno branco) e **barra de etapa sobreposta** mostrando negócio + etapa atual; “Mover de etapa” abre bottom-sheet reusando `stage-move-*` e o mesmo contrato do funil (`PATCH /stage` + 422 `STAGE_GUARD` nomeando faltantes). Lista de Contatos vira cards só no mobile via CSS (desktop mantém a grade densa).

### Rollout entregue na Fase 4
- **Negócios:** kanban mobile com `scroll-snap` (1 etapa por vez com peeking); desktop mantém o board arrastável. Drawer continua bottom-sheet no mobile.
- **Inbox:** bloco local `--ds-*` eliminado — os tokens apontam para a raiz quente; o degradê arco-íris do estado “IA processando” virou tons de laranja; pilha mobile lista→conversa com a regra que faltava para `.sidebar-hidden`.
- **Campanhas:** sheet mobile alinhado à régua de 28px (já era bottom-sheet; tabela já virava cards).
- **Conexões:** herda cards mobile da `DataTable` (raio/sombra da régua nova); botão “Nova conexão” virou pill.
- **Auth (Login/Setup):** split hero laranja no desktop (`--hero-gradient`), submit pill 44px; loading de sessão sobre o degradê.

## 6. Do's and Don'ts

### Do:
- **Do** usar o par primária verificado (`#C2410C` + branco) e os stops do hero para qualquer texto branco sobre laranja.
- **Do** manter todo texto em `--ink-500` (`#716D67`) ou mais forte — AA ≥4.5:1 sobre surface e subtle.
- **Do** tintar todo neutro de calor (texto, borda, sombra, scrim, scrollbar) e declarar elevação uma vez (borda OU sombra quente).
- **Do** desenhar mobile-first: uma ação principal por tela ao alcance do polegar; desktop ganha colunas, não encolhe o mobile.
- **Do** desenhar gráficos, gauges e ícones como SVGs autorais (preenchidos nos tiles) com valores e descrições no DOM.
- **Do** apresentar motivo e requisitos ausentes em todo bloqueio de Stage Guard.
- **Do** respeitar `prefers-reduced-motion`, dar alternativa textual a todo estado por cor e alvos de toque ≥44px no mobile.
- **Do** usar abas de texto sublinhadas para filtro/canal, com contador só onde há não-lidas.

### Don't:
- **Don't** usar cinza frio/slate (`#6B7280`, `#111315`, halos pretos frios) em qualquer superfície — é a dissonância original do sistema.
- **Don't** pôr texto pequeno branco sobre `#FA541C` (3.31:1) nem inventar tom de laranja fora da escala nomeada.
- **Don't** usar dashboards SaaS genéricos, glassmorphism ou métricas sem hierarquia; gradiente só no hero nomeado, nunca texto em degradê nem fundo decorativo difuso.
- **Don't** usar Lucide, Heroicons, icon fonts ou imagens no lugar dos SVGs autorais.
- **Don't** introduzir telas de IA, automações complexas ou omnichannel fora do escopo — o chat é WhatsApp via Baileygate, sem inventar canais.
- **Don't** fazer cor (ou gradiente) carregar sozinho o significado de um estado.
- **Don't** redesenhar anel de foco: foco clean é fundo sutil/borda (ver The Focus Rule); outline com offset em região full-bleed focável clipa e vira linha cortada.
- **Don't** usar pills cheias com fundo claro para troca de canal/filtro — é texto sublinhado, sempre. (Pill é para botão; bottom-nav é dockada com recorte central, não pill flutuante.)
- **Don't** usar texto abaixo do piso AA (`--ink-300` só para glifo decorativo, nunca letra).

## 7. Dívida de hardcodes (auditoria da Fase 0)

Contagem na auditoria: 154 ocorrências de hex em `apps/web/src` (68 em `styles.css`, a fonte de tokens). O que sobrou fora dos tokens, por destino:

- `styles/inbox.css:7-24` — bloco local `--ds-*` que redefine a paleta dentro do inbox com valores frios (`#111315`, `#4B5563`): vence a raiz quente enquanto existir. Unificar na raiz na Fase 4 e apagar a duplicação.
- `styles/inbox.css:1584,1635` — borda em degradê arco-íris (`#8b5cf6/#3b82f6/#f59e0b`) do estado de IA: dissonante com a paleta; retematizar na Fase 4.
- `styles/contacts.css:119` — `.contact-test-badge` roxo hardcoded `#7C3AED`.
- `styles/campaigns.css:1082` — meta `#54656F` (cinza-esverdeado frio) em texto.
- `styles/conexoes.css:6-11` — cores-preset por conexão (azul/vermelho/verde/roxo/âmbar): **intencionais**, são a identidade escolhida pelo usuário para cada conexão, não a marca. Manter.
- Fallbacks do tipo `var(--token, #hex)` espalhados (ex.: `styles/ai.css`, `styles/inbox.css`): inofensivos hoje, mas duplicam valores e apodrecem; remover quando a tela for migrada, nunca antes do token existir na raiz.
- Literais soltos em `styles.css` fora da paleta (hover de danger `#961F18`, `#262A30`, `#FF8E63`): virar token ou remover na passada da tela dona.
