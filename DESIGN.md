---
name: avantCRM
description: Sistema visual Noite de Operação: dark neutro denso para operação comercial B2B multi-tenant.
colors:
  primary: "#FF6A2B"
  primary-strong: "#FF8A3D"
  canvas: "#0E0E10"
  sidebar: "#121214"
  surface: "#161618"
  subtle: "#1C1C1F"
  bubble-in: "#1A1A1D"
  border: "rgba(255, 255, 255, 0.08)"
  border-strong: "rgba(255, 255, 255, 0.14)"
  ink-title: "#EDEDEF"
  ink-value: "#C9C9CE"
  ink-muted: "#9C9DA1"
  ink-faint: "#8A8B90"
  accent-ink: "#1A0E00"
  success: "#3ECF8E"
  danger: "#FF7A6B"
  bubble-read: "#53BDEB"
  conn-blue: "#2563EB"
  conn-red: "#EF4444"
  accent-legacy: "#FA541C"
  accent-legacy-soft: "#FFB59D"
  accent-legacy-deep: "#FF8D7D"
  surface-deep: "#242428"
  surface-strong: "#2A2A2E"
  ink-faint-deep: "#5C5D62"
  ink-disabled: "#6E6E73"
  gantt-track: "#30343A"
  gantt-track-strong: "#4B5058"
  danger-deep: "#2A0E0B"
  success-soft: "rgba(15, 138, 79, 0.35)"
  success-faint: "rgba(15, 138, 79, 0.08)"
  warning-soft: "rgba(181, 93, 5, 0.35)"
  warning-faint: "rgba(181, 93, 5, 0.08)"
  danger-faint: "rgba(224, 67, 14, 0.15)"
  scrim-strong: "rgba(0, 0, 0, 0.75)"
  scrim: "rgba(0, 0, 0, 0.5)"
  scrim-soft: "rgba(0, 0, 0, 0.45)"
  scrim-deep: "rgba(0, 0, 0, 0.7)"
  shadow-warm: "rgba(34, 22, 7, 0.16)"
  black: "#000000"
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
  control: "9px"
  card: "10px"
  panel: "16px"
  micro: "1px"
  chip-sm: "2px"
  chip: "3px"
  field: "4px"
  tag: "5px"
  sm: "6px"
  input-sm: "7px"
  md: "8px"
  lg: "11px"
  sheet-sm: "12px"
  sheet: "13px"
  sheet-lg: "14px"
  xl: "20px"
  modal: "24px"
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
    textColor: "{colors.accent-ink}"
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

**Creative North Star: "Noite de Operação"**

O avantCRM roda em ciclos frequentes de triagem comercial em desktop, sob luz de escritório ou de madrugada — por isso o sistema é **dark neutro e denso** (decisão do usuário, 2026-12-14): canvas `#0E0E10`, superfícies em degraus de cinza (`#121214` → `#1C1C1F`), hairlines translúcidas e **um** acento laranja `#FF6A2B`. Sem neon, sem glass, sem gradiente decorativo, sem blur — a única sombra forte mora no rail flutuante. A interface deve transmitir controle operacional e clareza analítica (*"Precisa, direta e confiável"* — PRODUCT.md), nunca experiência promocional.

O sistema rejeita dashboards SaaS genéricos (glassmorphism, métricas sem hierarquia, cartões arredondados infinitos) e ícones de biblioteca: todo ícone é SVG autoral. A exceção Noite vale para shell, Contatos e Inbox; as demais páginas migram para ela ao serem redesenhadas, sem redesenho forçado em bloco.

**Key Characteristics:**
- Dark neutro em degraus de cinza frio, hairlines `rgba(255,255,255,0.06–0.14)`.
- Um acento só (`#FF6A2B`), reservado a ação primária, seleção e estado.
- Densidade alta sem ruído: linhas de 52px, texto 12.5–13px, layout full-bleed nas rotas operacionais (Inbox, Contatos).
- Nomes de token históricos (`--ink-950` etc.) são aliases: os valores são os degraus dark equivalentes.
- Motion de estado apenas (150–250ms, ease-out), nunca coreografia de entrada.

## 2. Colors

Um laranja sobre cinzas frios. O cinza carrega a estrutura; o laranja só aparece quando há ação ou estado.

### Primary
- **Laranja Operação** (`#FF6A2B`): ação primária, item ativo/selecionado, sublinhado de aba ativa, trilho de assinatura de 3px. Texto sobre ele é sempre `--night-ink-on-accent` `#1A0E00` (6.6:1).
- **Laranja Forte** (`#FF8A3D`): hover/pressão do acento e foco de campo (borda, sem halo).

### Neutral
- **Canvas** (`#0E0E10`): fundo da app.
- **Superfície** (`#161618`): painéis e thread.
- **Sutil** (`#1C1C1F`): inputs, hover, chips de fundo.
- **Bolha entrada** (`#1A1A1D`): balões recebidos, texto `#EDEDEF`.
- **Título** (`#EDEDEF`, 17.1:1 sobre surface): headings e texto primário.
- **Valor** (`#C9C9CE`, 10.9:1): corpo secundário.
- **Muted** (`#9C9DA1`, 6.7:1): meta-informação AA.
- **Faint** (`#8A8B90`, 5.3:1): metadados terciários AA — piso de texto.
- **Hairlines**: `rgba(255,255,255,0.08)` padrão, `0.14` forte, `0.06` entre linhas.

### Semantic
- **Sucesso/WhatsApp** (`#3ECF8E`): estado conectado, ticks de leitura junto do azul.
- **Danger** (`#FF7A6B`): destrutivo e erro.
- **Lido** (`#53BDEB`): tick duplo de leitura.

### Named Rules
**The One Accent Rule.** O laranja aparece em ≤10% de qualquer tela: primária, seleção, estado. Nunca como fundo decorativo nem texto sobre superfície clara.
**The AA Floor Rule.** Nenhum texto abaixo de `--ink-400` (#8A8B90, 5.3:1). `--ink-300` é decorativo (ícones/empty glyphs), nunca texto.

## 3. Typography

**Display Font:** Plus Jakarta Sans (com system-ui de fallback)
**Body Font:** Plus Jakarta Sans (com system-ui de fallback)
**Label/Mono Font:** JetBrains Mono (apenas dados: IDs, valores tabulares)

**Character:** Uma família só, sem pares decorativos — escala fixa e apertada (1.125–1.2), própria de ferramenta. O mono marca dado, nunca rótulo.

### Hierarchy
- **Headline** (700, 20px, 1.3, −0.02em): título de página/gaveta.
- **Title** (700, 16px, 1.35, −0.01em): cabeçalho de painel e conversa.
- **Body** (400, 13px, 1.5): texto corrido; composer a 14px por legibilidade de digitação.
- **Label** (600, 11–12.5px): rótulos, abas, botões. Sentence case, sem tracking largo.
- **Data** (JetBrains Mono, 12px): IDs, contadores, valores numéricos.

### Named Rules
**The One Family Rule.** Sem display font em label, botão ou dado. Hierarquia vem de peso e tamanho, não de fonte nova.

## 4. Elevation

Profundidade por luz derivada, em 3 níveis (curta/varredura + longa/ambiente): superfícies em repouso são **planas**, separadas por hairline e degrau tonal. Sombras só em resposta a estado (flutuante, sheet, hover elevado) — nunca decorativas em repouso.

### Shadow Vocabulary
- **Rest** (`0 1px 1px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.04)`): único relevo de repouso permitido.
- **Raised** (3 camadas até `0 24px 48px -24px rgba(0,0,0,.6)`): cards elevados/hover.
- **Floating** (3 camadas até `0 32px 64px -24px rgba(0,0,0,.65)`): rail flutuante, menus, popovers.
- **Sheet** (`-2px 0 8px rgba(0,0,0,.4), -16px 0 40px -16px rgba(0,0,0,.55)`): gavetas ancoradas à direita (projeta para a esquerda).

### Named Rules
**The Flat-By-Default Rule.** Elemento estático não recebe sombra decorativa; sombra é resposta a estado.
**The No Ring Rule (Noite de Operação).** Nas superfícies night (shell, Contatos), foco não ganha anel/outline/halo decorativo: o estado de foco de campo é só a borda (`--night-accent-strong`); em botões e linhas, o hover/clique já comunica. (Decisão do usuário, 2026-12-15.)
**The Focus Rule (foco clean, atualizada 2027-01-01 — substitui o anel em tudo).** Nunca `outline` nem halo `box-shadow` ao redor do elemento focado, em nenhuma superfície (light, inbox ou night): o anel clipa em containers com `overflow` e vira moldura cortada atravessando a tela. Foco visível = fundo sutil (`--focus-bg`/`--bg-subtle`/`--ds-surface-high` via `:focus-visible` global); campos = só a borda (`--focus-border`/`--orange-600`, `--danger-fg` quando inválido); regiões roláveis focáveis (`.datatable-scroll`) = inset 1px discreto ou nenhum foco (`tabIndex` removido de regiões puramente roláveis, ex.: `.inbox-messages`). Tokens `--focus-outline`/`--focus-ring*`/`--danger-ring` foram removidos — reintroduzi-los é bug.

## 5. Components

### Buttons
- **Shape:** raio 9px (`--radius-control`), altura mínima 40px (36px só em controles densos de desktop).
- **Primary:** fundo `#FF6A2B`, texto `#1A0E00` 11px/600, padding 9px 14px.
- **Secondary/Ghost:** fundo `--bg-surface`, texto título, hairline; ghost sem fundo.
- **Danger:** texto/fundo `--danger` com tint `rgba(255,122,107,.12)`.
- **States:** hover clareia o fundo; foco **sem anel** (ver regra); disabled sem affordance de clique; loading com spinner no botão.

### Chips & Tabs (filtros de lista e canal)
- **Style:** texto simples, sem pill cheia nem fundo colorido. Inativo em `--ink-500`; ativo em `--ink-950` com sublinhado de 2px na cor do contexto (laranja ou cor da conexão).
- **Counts:** só não-lidas ganha contador (pequeno, sobre o sublinhado); demais filtros sem contador.
- **Channel switcher:** mesmo regime — aba de texto sublinhada na cor da conexão, ponto indicador da cor, badge de não-lidas do canal sempre visível.

### Cards / Containers
- **Corner Style:** 10px cartões, 16px painéis/sheets.
- **Background:** degraus `--bg-canvas`/`--bg-surface`/`--bg-subtle`; nunca card dentro de card.
- **Border:** hairline 1px translúcida.
- **Shadow Strategy:** ver Elevation (flat por padrão).
- **Internal Padding:** escala de 4px (4/8/12/16/20).

### Inputs / Fields
- **Style:** fundo `#1C1C1F`, hairline, raio 9px, texto título, placeholder em `--ink-400` (AA).
- **Focus:** clean em tudo — campos só com borda (`--focus-border` no light/inbox, `--night-accent-strong` no night), controles com fundo sutil; nunca outline/halo (ver The Focus Rule).
- **Error:** mensagem textual em `--danger` além da cor; nunca só o vermelho.

### Navigation
Rail escura (`#121214`) com itens de 13px; ativo = trilho laranja de 3px à esquerda + fundo sutil. Colapsa para ícones (248px → 64px) mantendo acesso total; FAB laranja de ação primária no rodapé. Sem topbar de título: o título mora na página.

### Signature Components
- **Thread de conversa:** bolhas alinhadas pelo lado (entrada `#1A1A1D`/texto quase-branco; saída tom quente dessaturado/texto `#2A1503`), meta hora+tick por mensagem (enviando/enviado/recebido/lido), mídia cacheada no dispositivo (IndexedDB) com viewer, ações de editar/apagar por bolha.
- **Composer:** pill escura de borda hairline, clipe + campo 14px + enviar circular; colar (Ctrl+V) anexa na hora; Enter envia, Shift+Enter quebra linha. O chat de teste da IA usa o mesmo composer (anexos dentro da pílula, auto-resize até 130px, Enter IME-safe com `isComposing`/keyCode 229, hint ligado via `aria-describedby`).
- **Avatar de header:** 40px (md), `display: grid; place-items: center; line-height: 1` — nunca herdar `inline-flex` de outra classe (ícone de presença), que rouba o centramento e desloca a inicial para o canto do círculo.
- **Contact detail (gaveta):** cabeçalho fixo (avatar, nome, empresa), ações em círculos, edição inline no mesmo painel (salva via PATCH), responsável trocável inline na grade.
- **Hatched Analytics / Arc Gauge:** SVG puro autoral, barra/arco laranja sobre trilho neutro, valores textuais no DOM (nunca só no SVG). Acento sempre via `var(--night-accent)`/`var(--orange-600)` — nunca hex solto; paleta categórica do gráfico: acento, laranja forte, `#b4b5ba`, `#53bdeb`, `#3ecf8e`.
- **Stage Guard:** avanço bloqueado nomeia os requisitos ausentes; shake de 280ms reforça (reduced-motion troca por feedback instantâneo).

## 6. Do's and Don'ts

### Do:
- **Do** usar `#FF6A2B` só para primária, seleção e estado (≤10% da tela), com texto `#1A0E00` sobre ele.
- **Do** manter todo texto em `--ink-400` (#8A8B90) ou acima — AA ≥4.5:1 em qualquer superfície.
- **Do** usar hairlines translúcidas e degraus de cinza para separar; sombra só como resposta a estado.
- **Do** desenhar gráficos, gauges e ícones como SVGs autorais com valores e descrições no DOM.
- **Do** apresentar motivo e requisitos ausentes em todo bloqueio de Stage Guard.
- **Do** respeitar `prefers-reduced-motion` e dar alternativa textual a todo estado por cor.
- **Do** usar abas de texto sublinhadas para filtro/canal, com contador só onde há não-lidas.

### Don't:
- **Don't** usar dashboards SaaS genéricos, gradientes decorativos, glassmorphism ou métricas sem hierarquia.
- **Don't** usar dark mode neon, glow, blur decorativo ou sombras difusas permanentes — "Interfaces escuras neon, excesso de cartões arredondados e sombras difusas" (PRODUCT.md).
- **Don't** usar Lucide, Heroicons, icon fonts ou imagens no lugar dos SVGs autorais.
- **Don't** introduzir telas de IA, automações complexas ou omnichannel fora do escopo — o chat é WhatsApp via Baileygate, sem inventar canais.
- **Don't** fazer cor ou animação carregarem sozinhos o significado de um estado.
- **Don't** desenhar anel de foco decorativo nas superfícies night; no light DS/inbox, não remover o indicador de foco sem substituto ≥3:1 nem usar outline com offset positivo em região full-bleed focável (é clipado e vira linha cortada — usar inset).
- **Don't** usar pills cheias com fundo claro para troca de canal/filtro — é texto sublinhado, sempre.
- **Don't** usar texto abaixo do piso AA (`--ink-300` só para glifo decorativo, nunca letra).
