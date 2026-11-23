---
name: avantCRM
description: Sistema visual claro e denso para operação comercial B2B multi-tenant.
colors:
  primary: "#FA541C"
  primary-strong: "#E0430E"
  primary-soft: "#FFF0EB"
  canvas: "#FFFFFF"
  sidebar: "#F7F8FA"
  subtle: "#F2F4F7"
  border: "#E8EBF0"
  border-strong: "#D3D8E2"
  ink: "#111315"
  ink-secondary: "#374151"
  muted: "#6B7280"
  success: "#0F8A4F"
  warning: "#B55D05"
  info: "#1D4ED8"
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
rounded:
  control: "10px"
  card: "13px"
  panel: "16px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.canvas}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
  input:
    backgroundColor: "{colors.sidebar}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "9px 12px"
  deal-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.card}"
    padding: "13px"
  nav-item:
    backgroundColor: "{colors.sidebar}"
    textColor: "{colors.muted}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
  nav-item-active:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "8px 14px"
---

# Design System: avantCRM

## 1. Overview

**Creative North Star: "Mesa de Operação Comercial"**

A cena física é uma equipe comercial B2B trabalhando por horas em um escritório iluminado, comparando valores e avançando contratos: a superfície clara reduz ruído e mantém os dados legíveis. A estratégia cromática é **Restrained**, com neutros frios e um único acento laranja ocupando no máximo cerca de 10% da tela.

A composição segue a referência: sidebar estreita, cabeçalho compacto, métricas alinhadas, gráfico hachurado e gauge em arco. A interface rejeita dashboards SaaS genéricos, glassmorphism, gradientes decorativos, dark mode neon e cartões excessivamente arredondados. Não apresenta módulos de IA, automações complexas ou omnichannel.

**Key Characteristics:**
- Hierarquia compacta e números tabulares.
- Laranja reservado para seleção, ação e destaque analítico.
- Bordas finas e elevação mínima em repouso.
- Motion causal de 150–250 ms, desativado com reduced motion.
- Gráficos e ícones autorais em SVG puro.

## 2. Colors

Neutros frios sustentam a leitura; o laranja sinaliza energia comercial somente onde há significado.

### Primary
- **Laranja Avant** (`{colors.primary}`): seleção, estágio ativo, gauge e destaque do gráfico.
- **Laranja Profundo** (`{colors.primary-strong}`): texto de estado quente e contraste em superfícies suaves.
- **Laranja Névoa** (`{colors.primary-soft}`): fundo de seleção e feedback, nunca texto sobre fundo branco.

### Neutral
- **Branco de Trabalho** (`{colors.canvas}`): canvas e superfícies de dados.
- **Cinza de Estrutura** (`{colors.sidebar}`): sidebar e campos.
- **Tinta Principal** (`{colors.ink}`): títulos, valores e ações primárias.
- **Tinta Secundária** (`{colors.muted}`): metadados; nunca usar tonalidade mais clara para texto essencial.

**The One Voice Rule.** O laranja é o único acento dominante; cores semânticas ficam restritas a estados explícitos.

## 3. Typography

**Display/Body Font:** Plus Jakarta Sans, com system-ui como fallback.
**Data Font:** JetBrains Mono, com ui-monospace como fallback.

Uma única família sans mantém vocabulário consistente; mono aparece apenas em dados técnicos e identificadores.

### Hierarchy
- **Headline** (700, 20px): nome da página.
- **Title** (700, 16px): seções e valores principais.
- **Body** (400, 13px, 1.5): controles e conteúdo operacional.
- **Label** (600, 11px): metadados e ações compactas.
- **Data** (500, 12px): IDs e valores técnicos, com números tabulares.

**The Fixed Scale Rule.** Tamanhos fixos; nada de tipografia fluida em superfícies de produto.

## 4. Elevation

Superfícies são praticamente planas em repouso. Bordas separam regiões; sombras pequenas indicam hover, menu ou overlay, nunca decoração permanente.

### Shadow Vocabulary
- **Resting card** (`0 1px 2px rgba(16,24,40,0.03)`): separação mínima de negócios.
- **Lifted card** (`0 10px 24px -10px rgba(17,19,21,0.10)`): somente hover.
- **Focus ring** (`0 0 0 3px rgba(250,84,28,0.16)`): foco e Stage Guard.

**The Flat-By-Default Rule.** Se uma sombra não comunica estado ou camada, ela deve ser removida.

## 5. Components

### Buttons
- **Shape:** cantos discretos (10px).
- **Primary:** tinta escura, texto branco, padding 8px 14px.
- **Secondary:** branco, borda forte, padding 7px 12px.
- **States:** hover com leve contraste; foco visível; disabled sem sombra e sem ação.

### Cards / Containers
- **Corner Style:** 13px em negócios; 16px no máximo para painéis.
- **Background:** branco sobre branco ou sidebar fria.
- **Border:** 1px em `{colors.border}`.
- **Internal Padding:** 13px em cartões; 16–24px em painéis.

### Inputs / Fields
- **Style:** fundo estrutural, borda fina, cantos de 10px.
- **Focus:** borda laranja e anel de 3px.
- **Error/Disabled:** mensagem textual além da cor; disabled sem affordance de clique.

### Navigation
Sidebar clara com itens de 13px e indicador laranja de 3px no item ativo. Em telas estreitas, a sidebar recolhe sem remover o acesso à navegação.

### Hatched Analytics
SVG puro com padrão de linhas a 45°, fundo neutro e barra ativa laranja. Tooltip textual expõe mês, receita e conversão; tabela ou resumo acessível fornece os mesmos dados.

### Arc Gauge
SVG puro com trilho neutro e arco laranja. O valor numérico e o rótulo ficam no DOM, fora do traçado, para leitura sem depender do arco.

### Stage Guard
Ao tentar avançar sem requisitos, o negócio permanece na etapa original, os itens ausentes são nomeados e um shake de 280 ms reforça o bloqueio. Reduced motion substitui o shake por feedback instantâneo.

## 6. Do's and Don'ts

### Do:
- **Do** preservar `#FA541C`, Plus Jakarta Sans, grid de 4px e a composição da referência.
- **Do** desenhar gráfico, gauge e ícones como SVGs autorais com títulos e descrições acessíveis.
- **Do** manter foco visível e reduzir motion quando solicitado pelo sistema.
- **Do** apresentar motivo e requisitos ausentes em todo bloqueio de Stage Guard.

### Don't:
- **Don't** usar dashboards SaaS genéricos, gradientes decorativos, glassmorphism ou métricas sem hierarquia.
- **Don't** usar dark mode neon, raios de 32px ou sombras difusas permanentes.
- **Don't** usar Lucide, Heroicons, icon fonts ou imagens no lugar dos SVGs autorais.
- **Don't** introduzir telas de IA, automações complexas ou omnichannel.
- **Don't** fazer cor ou animação carregarem sozinhos o significado de um estado.
