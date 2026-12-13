# Elevação visual avantCRM — 2026-12-12

Critério de qualidade: familiaridade de produto premium (Linear/Stripe) sem AI slop — sem glow neon, sem gradiente decorativo, sem glassmorphism, sem sombra colorida barata, sem emoji-ícone. Anti-modal (Sheet), WCAG AA, pt-BR, reduced-motion respeitado. Sem deps novas. NÃO commitado (LEAD commita).

## Sistema criado (tokens em `apps/web/src/styles.css :root`, estendidos)

- **Profundidade em 3 níveis, derivada de luz quente** `rgba(60,38,20,…)`, multi-camada curta+longa (nunca blur único):
  - `--shadow-rest: 0 1px 1px rgba(60,38,20,.05), 0 1px 3px rgba(60,38,20,.06), inset 0 1px 0 rgba(255,255,255,.65)` — cards/painéis em repouso.
  - `--shadow-raised: 0 1px 2px rgba(60,38,20,.08), 0 8px 20px -6px rgba(60,38,20,.18), 0 24px 48px -24px rgba(60,38,20,.28)` — Sheet, drawer, modal, hover de card.
  - `--shadow-floating: 0 2px 4px rgba(60,38,20,.08), 0 12px 28px -8px rgba(60,38,20,.22), 0 32px 64px -24px rgba(60,38,20,.32)` — popovers, command palette, tooltip.
- **Tipografia com tensão** (escala aprovada, sem fluid clamp): título de página 20px/800 −0.02em; KPI 26px/800 −0.02em tabular; resumo Campanhas 28px; cabeçalho de painel 15px/800 −0.02em. Uma família (Jakarta/JetBrains Mono).
- **Motion com física** 150–250ms `cubic-bezier(0.16,1,0.3,1)`: press `.button:active` scale .97/150ms; `.inbox-send:active` scale .97/150ms; Sheet 200ms ease-out-expo (já existia, mantido); indicador ChannelSwitcher 200ms; count-up 600ms máx (`lib/useAnimatedNumber.ts`, só montagem/mudança, reduced-motion = valor final direto); etapa do wizard assenta scale .92→1/200ms; popovers translateY(-4px)+scale(.98)/150ms; banners de sucesso `successIn` 200ms. Tudo sob o ponto único `@media (prefers-reduced-motion: reduce)` em `styles.css`.
- **Cor com papel**: superfícies aquecidas (`--bg-canvas #fdfcfb`, `--bg-sidebar #f7f4f0`, `--bg-subtle #f3efe9`, `--border #eae3da`, `--bg-input #fdfaf7`, `--bg-hover #f1ebe3`) coerentes com o laranja #FA541C; laranja só em ação/seleção/concluído.

## Assinatura escolhida e por quê

**Trilho laranja ancorado à esquerda do item ativo** (`--signature-rail-width: 3px`, `--orange-500`). Motivo: já era a geometria prescrita em DESIGN.md §5 ("indicador laranja de 3px no item ativo") — elevar = repetir a mesma geometria com disciplina, não inventar gesto novo. Aplicada em `.nav-rail` (sidebar), `.inbox-chip-indicator` (ChannelSwitcher) e `.step.active .step-label` (wizard). Rejeitados: ponto de status como anel duplo (linguagem de estado, não de seleção — confundiria) e notch do Sheet (só mobile; o trabalho é desktop). Documentado em `apps/web/src/design-spec.md` §"Assinatura visual + sistema".

## Por tela (objetivo)

- **Dashboard**: KPI 20px→26px/−0.02em com count-up (moeda em centavos, % idem, 600ms ease-out-expo); cards/painéis com `--shadow-rest` em repouso e `--shadow-raised`+translateY(-1px) no hover; título de painel 13px/700→15px/800 −0.02em; título da página 17px→20px −0.02em (via topbar, vale para todo o app).
- **Conexões**: painel com `--shadow-rest`; hierarquia explícita — título da página 20px/800, nome da conexão `.conexoes-cell-name` 13px/700, dono `.conexoes-cell-owner` 11px/500 (antes título e nome competiam); ponto de status ancorado com anel claro 2px (`box-shadow: 0 0 0 2px var(--bg-surface)`); Sheet com `--shadow-raised` (sai o `shadow-xl` genérico do Tailwind) e entrada física 200ms ease-out-expo mantida.
- **Campanhas**: resumo com número 20px→28px/−0.02em contando (600ms); summary/painel com `--shadow-rest`; wizard: etapa ativa/concluída assenta (scale .92→1, 200ms) e rótulo ativo com trilho-assinatura sob o texto; pills de status mantêm ponto+label.
- **Caixa de Entrada**: ChannelSwitcher com indicador deslizante (trilho-assinatura medido do chip ativo, desliza 200ms ease-out-expo; sem layout/jsdom fica só o `.is-active`); bolhas com `--shadow-rest` sutil de repouso; composer Enviar com press scale .97/150ms; chip ativo com `--shadow-rest`.
- **Sidebar/topbar**: item ativo com assinatura (rail scaleY .6→1, 150ms) + `--shadow-rest`; popovers do sino/usuário/tarefa e command palette com `--shadow-floating` + entrada 150ms; superfícies quentes em todo o shell.

## Micro-interações por tela (PNG não mostra movimento)

| Tela | Interação | Duração | Curva |
|---|---|---|---|
| Global | Press em botão primário (scale .97) | 150ms | ease-out-expo |
| Dashboard | Count-up dos 4 KPIs na montagem/mudança | 600ms máx | ease-out-expo (1−2^−10t) |
| Dashboard | Hover do KPI card: eleva 1px + sombra raised | 150ms | ease-out-expo |
| Conexões | Sheet entra deslizando (translateX/Y) | 200ms | ease-out-expo |
| Conexões | Banner sucesso/undo sobe 3px e aparece | 200ms | ease-out-expo |
| Campanhas | Número do resumo conta | 600ms máx | ease-out-expo |
| Campanhas | Círculo da etapa assenta (scale .92→1) | 200ms | ease-out-expo |
| Inbox | Indicador do canal desliza entre chips | 200ms | ease-out-expo |
| Inbox | Nova bolha entra (já existia, mantido) | 120ms + highlight 600ms | ease-out-expo |
| Inbox | Press do Enviar (scale .97) | 150ms | ease-out-expo |
| Shell | Popover/palette entra (−4px, scale .98) | 150ms | ease-out-expo |
| Shell | Rail do item ativo cresce (scaleY .6→1) | 150ms | ease-out-expo |

## O que exige conexão real para ser visto

Produção (limawebvision@gmail.com) está em **cloud limpa**: 0 conexões, 0 campanhas, 0 negócios, caixa de entrada no vazio "Nenhuma conexão WhatsApp". Aplicado no código, só visível com conexão/dados reais:

- ChannelSwitcher com chips (indicador deslizante, dot colorido) — exige ≥1 conexão (hoje a tela nem renderiza o switcher).
- Bolhas do thread, composer e press state — exigem conversa aberta.
- Pílulas de status com ponto ancorado nas linhas de Conexões — exige ≥1 conexão na lista.
- Count-up dos KPIs e hover dos cards — exige ≥1 negócio (hoje dashboard é o empty "Você ainda não tem negócios").
- Wizard além do passo 1 e etapa concluída (check + trilho) — exige conexão selecionada válida.

## Gates

- `tsc --noEmit` (web): limpo.
- `vitest run` (web): 115/115 verdes (12 arquivos). Uma flake de timing no teste do resumo de Campanhas na 1ª corrida sob carga (waitFor expira antes do count-up assentar); isolado e na re-execução completa passou sem alteração de teste.
- Build web publicado: `index-B4n7Tcuf.js` servido em https://assessoriavant.com.br (conferido no HTML vivo).
- Nenhum testid removido; nenhuma asserção alterada. `Sheet.tsx`: `shadow-xl` (Tailwind) → classe própria `.sheet-panel` com `--shadow-raised` (motivo: nível de sombra do sistema, não utilitário genérico).

## Arquivos

`styles.css`, `styles/shell.css`, `styles/conexoes.css`, `styles/campaigns.css`, `styles/inbox.css`, `components/Sheet.tsx`, `components/ChannelSwitcher.tsx`, `pages/DashboardPage.tsx`, `pages/CampaignsPage.tsx`, `pages/ConexoesPage.tsx`, `lib/useAnimatedNumber.ts` (novo), `design-spec.md` (inventário da assinatura). Fora do git: `design-2026-12-12/before|after` (7 prints cada) + este relatório + `shoot.mjs`.
