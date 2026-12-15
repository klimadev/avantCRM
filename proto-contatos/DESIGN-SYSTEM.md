# Design System v2 — avantCRM (proposta a validar)

> Documento de intenções para os protótipos de `proto-contatos/`. Não substitui
> `DESIGN.md`/`PRODUCT.md` da raiz: registra **o que muda, por quê**, para
> validação antes de qualquer migração para `apps/`.
> Base funcional: Direção B refinada (Contatos master-detail, 10 contatos fake).

## Referências e honestidade de leitura

Pins analisados a partir da descrição registrada do usuário — **a leitura
direta das páginas do Pinterest foi frustrada**: o Pinterest bloqueia fetch
e scrape automatizado, então nenhum pin foi aberto aqui. O que segue usa as
lanes descritas:

1. **uixNinja [1011128553824490368]** — UI expressiva e legível: cards
   arredondados generosos, superfícies coloridas suaves, navegação
   expressiva, hierarquia óbvia por tamanho/cor. Lane: *"expressivo mas legível"*.
2. **Tab bar com animação [436497388899166246]** — indicador deslizante entre
   itens. Lane: micro-interação de navegação que comunica estado.
3. **Dashboard sidebar [1122170432146319421]** — painel roxo decorativo de
   tutorial Codepen (320×568): item ativo branco **recortado/entalhado** com
   radius grande. Estrutura aproveitável = só o agrupamento; o entalhe é
   anti-ref (ver §h).
4. **8 UX Laws [1138636718314766387]** — aplicadas explicitamente abaixo.

> **Correção de leitura (frames reais em `refs/`):** a análise inicial foi
> feita pela descrição registrada; os frames baixados via browser corrigem
> dois pontos — o pin 1 (uixNinja) é na verdade uma sidebar escura estilo
> Thorchain (grupo recolhível, pill cheia colorida, rail com tooltips,
> rodapé de ícones que expande no hover) e o pin 2 é um tutorial de código
> de tab bar com dock e botão central elevado. As decisões abaixo seguem os
> **frames**, não a descrição original.

## (a) Princípios — as 8 leis do pin, aplicadas literalmente

Fonte: infográfico "The 8 UX Laws" — *"These principles are rooted in
psychology and cognitive science"*. Uma linha de aplicação por lei, na ordem
do pin (01–08). A regra de Serial Position do briefing original fica como
nota ao fim da tabela.

| # | Lei (frase do pin) | Aplicação neste produto |
|---|---|---|
| 01 | **Hick's Law** — *"The more choices, the longer it takes."* | Nav em blocos curtos (Principal/Gestão/Sistema, ≤4 por grupo; grupo Negócios recolhível com sub-itens), ficha com 2 abas, filtros em 1 segmento + 1 fileira de chips, criar em 3 modos nomeados. Menos opções por tela = decisão mais rápida. |
| 02 | **Fitts's Law** — *"The easier something is to reach, the faster it's used."* / *"Larger and closer targets are easier to acquire."* | Itens de nav com 38–40px de altura e área cheia clicável; busca e "Novo contato" no topo, perto de onde a mão já está; no mobile (V2), ação central elevada é o maior alvo da tela. |
| 03 | **Jakob's Law** — *"Users prefer your site to work like other sites."* / *"Follow familiar patterns. Don't reinvent the wheel."* | Sidebar à esquerda **ou** topbar no topo, abas com underline no topo do painel, pill de ativo — convenções que o usuário já conhece de qualquer dashboard. Nada de navegação inventada. |
| 04 | **Miller's Law** — *"People can only hold so much in their mind"* (7 ± 2). / *"Chunk information. Keep it simple."* | Nav principal ≤7 itens por bloco; a sidebar agrupa (Principal 4 · Gestão 3 · Sistema 1) e o grupo recolhível mantém visíveis só os sub-itens abertos. Agrupar é obedecer Miller sem esconder função. |
| 05 | **Tesler's Law** — *"Every feature comes with a cost."* / *"Complexity is transferred, not removed… Strive for clarity. Hide complexity."* | A complexidade fica no sistema: o documento deriva PF/PJ e o vínculo deriva de documento+empresa — o usuário **não escolhe badge**. Criar pede só a intenção (modo de vínculo), nunca o rótulo técnico. |
| 06 | **Aesthetic-Usability Effect** — *"People perceive beautiful designs as more usable."* / *"Good looks matter. Design both beautiful and functional."* | Superfícies limpas e tinted, pill suave, indicador que desliza — o capricho visual sustenta a confiança de uso. Guardrail: beleza nunca substitui contraste AA, foco visível ou texto junto à cor. |
| 07 | **Peak-End Rule** — *"People judge experiences based on the peak and the end."* / *"Create high points. End on a positive note."* | O pico é salvar/excluir; o fim é sempre um toast que nomeia o resultado ("Contato criado: …", "Responsável transferido para …", "Contato excluído: …"). Fluxo termina em frase clara, nunca em silêncio. |
| 08 | **Doherty Threshold** — *"There is a threshold of information people won't read."* / *"Respect the threshold. Say more with less."* | Feedback em <400ms: indicador desliza em 220ms, seleção/toast respondem no clique; textos curtos e diretos (título, meta, toast de 1 linha). Nada de parede de texto nem spinner em fluxo local. |

> Nota (briefing original): **Serial Position** — ação primária nos extremos
> ("Novo contato" no topo-direita; Salvar/Editar no fim da ficha; Excluir
> isolado no cabeçalho). Não é uma das 8 do pin, mas foi mantida como regra
> local de posicionamento.

## (b) Cores — identidade mantida, elevação por superfícies tinted

Identidade avantCRM preservada: **laranja `#FA541C`** + neutros frios.
A novidade v2 não é cor nova — é **tint**: superfícies suaves derivadas do
laranja e do neutro para estados, em vez de cinza chapado único.

| Token | Valor | Uso |
|---|---|---|
| `--primary` | `#FA541C` | Indicadores, barras, foco decorativo. **Nunca texto pequeno** (contraste insuficiente sobre branco). |
| `--primary-strong` | `#E0430E` | Texto de estado quente sobre branco/`primary-soft`; outline de foco. |
| `--primary-soft` / `--tint-orange` | `#FFF0EB` / `#FFF3EC` | Fundo de seleção (linha ativa, pill de nav ativa, modo escolhido). |
| `--tint-neutral` | `#EEF2F7` | Superfície de apoio levemente mais fria que `--sidebar` para blocos secundários. |
| `--canvas` / `--sidebar` / `--subtle` | `#FFFFFF` / `#F7F8FA` / `#F2F4F7` | Como no DS atual. |
| `--ink` / `--ink-2` / `--muted` | `#111315` / `#374151` / `#6B7280` | Texto: títulos/valores, corpo, meta. |

**Regra "laranja ≤ 15%, sempre com significado"**: o laranja aparece só onde
há estado (seleção, foco, etapa ativa, ponto de status derivado). Se um
elemento laranja não responde à pergunta "o que está ativo/errado/focado?",
ele sai. Botão primário é **ink** (ver §f) justamente para sobrar laranja
para o significado.

**Contraste declarado (AA, texto comum ≥ 4.5:1)**:
- `--ink` sobre branco ≈ 18.9:1 — títulos, valores, nomes.
- `--ink-2` sobre branco ≈ 10.3:1 — corpo e metadados essenciais.
- `--muted` sobre branco ≈ 4.8:1 — apenas meta ≥12px, nunca texto essencial sozinho.
- `--primary-strong` sobre branco/`primary-soft` ≥ 4.5:1 — texto de estado e links de ação ("Limpar filtros").
- `--danger #B42318`, `--success #0B6B3E` sobre seus softs — estados semânticos, sempre acompanhados de texto.

## (c) Tipografia

Plus Jakarta Sans (sistema nos protótipos, sem rede) + JetBrains Mono para dados.

- **Nome > label > meta**: nome do contato em 700/13–19px; rótulos de campo em
  600/11px; meta (cargo, empresa, doc) em 400/12px. A hierarquia é por
  **tamanho+peso**, nunca só por cor.
- Documento e valores monetários sempre em mono tabular — alinham na lista e
  na ficha sem dançar.
- Escala fixa (sem fluido em superfície de produto), como já manda o DS atual:
  11 label · 12 meta/data · 13 corpo · 16 seção · 19–20 título de página/ficha.

## (d) Espaçamento — escala com ritmo irregular intencional

Escala base 4/8/12/16/24/32. O ritmo é **irregular de propósito**:

- **Dentro do grupo, compacto** (8–12px): label→campo, badge→badge, linha da lista.
- **Entre blocos semânticos, respiro** (24–32px): seção "Empresa" após os
  dados, barra de ações após o formulário, cabeçalho da ficha após as abas.

Ritmo uniforme em tudo produziria a "parede cinza" dos dashboards genéricos
que `PRODUCT.md` rejeita. O respiro marca fronteira de significado.

## (e) Radius e sombra — exceção proposta ao DS atual

**Radius maiores**, na lane da referência uixNinja: controle `12px`,
card `16px`, painel `20px` (hoje 10/13/16). Curva generosa comunica
"superfície tocável", sem chegar aos raios de 32px que o DS atual proíbe.

**Sombras: exceção registrada.** O DS vigente é flat-by-default
(`Resting card 0 1px 2px …03`). Esta proposta adiciona **uma única** sombra
de painel, justificada apenas onde há elevação real:

- `--shadow-panel: 0 12px 32px -12px rgba(17,19,21,.16)` — lista e ficha
  (dois painéis lado a lado sobre o canvas precisam de separação além da
  borda quando o fundo é branco sobre branco).
- Modal: `0 24px 56px -16px rgba(17,19,21,.30)` — camada sobre backdrop.

Nenhuma outra sombra nova. Hover continua sem elevação. **Status: proposta a
validar** contra a regra atual — se a validação rejeitar, manter só a sombra
de modal (overlay é o caso clássico aceito até no DS atual).

## (f) Componentes

- **Item de navegação** — default: texto `ink-2`, hover em `subtle`; active:
  pill `primary-soft` + texto `primary-strong` 600 + indicador (barra lateral
  na sidebar, underline no topo); disabled: opaco, sem affordance. Foco
  visível AA sempre.
  **Tensão registrada (pin uixNinja):** lá o ativo é pill **cheia** colorida
  (verde/azul saturado). Aqui mantemos o soft laranja: pill cheia em
  `#FA541C` com texto branco ficaria abaixo do AA para 13px e estouraria a
  regra dos 15%. Se a validação quiser a pill cheia, o caminho é texto
  `ink` sobre laranja (contraste ~7:1) — nunca branco sobre `#FA541C`.
- **Grupo recolhível + sub-itens (estrutura uixNinja/Swap):** grupo de nav
  com chevron que abre/fecha sub-itens indentados (V1: Negócios → Funil de
  vendas / Negócios · Atividades). No rail recolhido, o grupo some e cada
  item ganha **tooltip flutuante** em pill escura no hover/foco.
- **Rodapé de ações que expande no hover (estrutura uixNinja):** pílulas de
  ícone que crescem e revelam o rótulo ao passar o mouse (V1: Ajuda ·
  Suporte · Sair). No rail, esse bloco some — tooltip cobre os itens.
- **Bottom bar mobile com ação central elevada (estrutura pin tab-bar):**
  na V2 <900px, o item central (Contatos) vira círculo laranja elevado
  acima da barra — maior alvo (Fitts) no meio do alcance do polegar. O
  semicírculo recortado do frame é decorativo e **não** foi copiado; o
  indicador deslizante continua valendo para os outros itens.
- **Tab com indicador animado** — underline que **desliza** (`transform` +
  `width`, 220ms ease-out) até a aba ativa; cor de texto muda junto. Aplica-se
  às abas da ficha (Dados|Negócios) e às barras de seção das variantes.
- **Pill/badge** — fundo neutro + ponto de cor + **texto sempre junto**
  (cor nunca carrega significado sozinha). Badge de tipo (Lead/Cliente) e de
  vínculo derivado (PF/PJ) são leitura do sistema, não escolha do usuário.
- **Botão primário: ink, não laranja** — decisão: fundo `--ink`, texto branco.
  Justificativa: (1) mantém a regra dos 15% de laranja para estado; (2) é a
  convenção já vigente no DS atual (`button-primary` ink) — trocar para
  laranja exigiria evidência, não gosto; (3) laranja sobre branco em texto de
  botão ficaria abaixo do AA para 12px. Laranja fica para seleção/foco/estado.
- **Input** — fundo `sidebar`, borda fina, foco com borda laranja + anel
  `0 0 0 3px rgba(250,84,28,.16)`; erro tem mensagem textual além da cor.
- **Card de contato (linha da lista)** — avatar com ponto PJ derivado,
  nome 700, meta em `ink-2`, documento em mono, total em mono à direita;
  linha selecionada em `primary-soft` com filete laranja à esquerda.
- **Ficha-header** — avatar grande, nome 19px/700, cargo, badges derivadas
  (tipo, vínculo, documento mono) e **Excluir isolado à direita** (posição
  extrema, longe de Editar/Salvar — Serial Position).

## (g) Motion

- 150–250ms, `ease-out`, apenas `transform`/`opacity`/cores de estado.
- Indicador deslizante de nav/abas: 220ms — abaixo do limiar de Doherty e
  rápido o bastante para não parecer decoração.
- `prefers-reduced-motion`: transições desligadas; o indicador **salta**
  direto ao destino (estado comunicado sem movimento).

## (h) O que NÃO copiar das referências

| Não copiar | Por quê |
|---|---|
| Gradientes decorativos neon | Anti-reference explícita do `PRODUCT.md`; competem com os dados. |
| Glassmorphism / blur | Dashboard SaaS genérico; superfícies aqui são opacas e densas. |
| Emoji como ícone/estado | Ícones são SVG autorais inline; emoji quebra a voz "precisa, direta, confiável" e o AA. |
| Cards excessivamente arredondados (32px+) e sombras difusas permanentes | O DS atual proíbe; a v2 sobe para 12/16/20 com **uma** sombra justificada — não é licença para floaty. |
| Navegação expressiva a ponto de esconder rótulos | Jakob/Miller mandam convenção e agrupamento antes de estilo; ícone sem label só no rail recolhido, com tooltip. |
| Entalhe branco recortado no item ativo (pin sidebar roxa) | Decorativo: o recorte com radius grande conflita com a densidade de mesa de operação e vira ruído quando a lista cresce. Fica só a ideia de agrupamento. |
| Pill ativa **cheia** saturada como padrão (pin uixNinja) | Ver tensão em §f: estoura os 15% de laranja e o AA em texto 13px. Soft é o padrão; cheia só com texto ink se validada. |
| Semicírculo recortado do dock (pin tab-bar) | O botão central elevado foi adotado na bottom bar mobile; o recorte em arco é ornamento sem função. |
| Tutorial de código como referência visual (pins 2 e 3) | São frames de Codepen/código, não DS pronto: deles se extrai **mecanismo** (indicador deslizante, agrupamento), nunca paleta nem proporção. |

## As 3 variantes (mesmo conteúdo, três shells)

- **V1 — Sidebar Dashboard** (`variante-1-sidebar-dashboard.html`): sidebar
  232px agrupada (Principal · Gestão · Sistema) com grupo recolhível
  (Negócios → sub-itens), pill ativa laranja-soft com barra lateral animada,
  rodapé de ações que expande no hover, colapsa para rail 64px com tooltips
  flutuantes.
- **V2 — Rail + Tab bar animada** (`variante-2-rail-tabs.html`): rail 64px
  expansível para 208px (tooltips flutuantes no rail), tab bar de seções no
  topo com indicador deslizante, abas da ficha também animadas; mobile vira
  bottom tab bar com ação central elevada.
- **V3 — Topbar** (`variante-3-topbar.html`): sem sidebar; topbar 56px com
  underline animado, busca global e avatar; lista de 360px, produto "respirando
  horizontal".

Limitação conhecida das três: itens de nav fora de Contatos são mock
(toast explicativo) — o conteúdo real portado é Contatos, conforme o escopo.
