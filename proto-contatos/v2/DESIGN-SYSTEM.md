# Design System — avantCRM · Protótipo v2 (Contatos + Navbar)

> **Substitui o `../DESIGN-SYSTEM.md` anterior** (v1 das variantes). Este documento
> deriva integralmente do pacote garimpado em `../pack-src/crm-contacts-prototype-pack/README.md`
> (diagnóstico por pin, síntese §2, régua de espaçamento e sistema de movimento §4).
> Os HTMLs antigos (`direcao-b-refinada.html`, `variante-*.html`) permanecem como
> histórico; **o sistema vigente para prototipação é este arquivo + `index.html` da v2.**
>
> Protótipo estático, sem rede, dados fictícios. Dark mode **fora** desta versão (decisão registrada).

---

## 0. Direção vigente — Noite de Operação (escolhida pelo usuário em 2026-12-14)

> **Esta é a direção vigente.** O conceito "Noite de Operação"
> (`fora2-noite.html`, prova fora da caixa 2) foi **escolhido pelo usuário**
> como a linguagem visual do protótipo v2, e a versão refinada completa
> está em **`noite-refinada.html`** (todas as funções da v2 aprovada:
> rail hover-peek/tooltip, views, faixa com botão Filtros + painel
> draft/ESC, chips, bulk bar, densidade, linha expansível, split-view
> com header fixo + scrollbar translúcida, mini-calendário no fim,
> criar em 3 modos, editar inline, excluir com confirmação).
> As seções §1–§6 abaixo permanecem como **histórico** da direção clara
> anterior; onde houver conflito de cor/superfície, vale esta seção.

### 0.1 Tokens dark (valores finais da `noite-refinada.html`)

| Token | Valor | Uso |
|---|---|---|
| `--canvas` | `#0E0E10` | Fundo do app atrás do rail flutuante. |
| `--surface` | `#161618` | Listas, tabela, split-view, toast de fundo. |
| `--subtle` | `#1C1C1F` | Hover, inputs, painel de filtros, modais, flyout. |
| `--rail` | `#121214` | Rail flutuante (mais escura que o canvas). |
| `--line` / `--line-row` | `rgba(255,255,255,.08)` / `.06` | Hairlines estruturais / entre linhas da lista. |
| `--line-2` | `rgba(255,255,255,.14)` | Bordas de controles (busca `.12`, foco reforça). |
| `--ink` / `--ink-2` / `--muted` | `#EDEDEF` / `#C9C9CE` / `#9C9DA1` | Texto primário / **valores label-valor (nunca branco puro)** / micro-labels. |
| `--accent` | `#FF6A2B` | Controles ativos, CTA, painel expandido, indicador. |
| `--accent-strong` | `#FF8A3D` | **Texto** do acento sobre escuro (7.25–7.71:1 conforme o fundo). |
| `--accent-hover` | `#FF8A3D` | Hover de blocos sólidos do acento. |
| `--accent-tint` | `rgba(255,106,43,.14)` | Fundo do item ativo da nav, chips, painel expandido. |
| `--ink-on-accent` | `#1A0E00` | Texto tinta sobre bloco laranja (6.64:1). **Branco sobre laranja é proibido** (2.86:1). |
| `--rust` | `#FF8A3D` | Follow-up atrasado — único status saturado permitido. |
| `--danger` / `--danger-solid` | `#FF7A6B` | Erro de campo legível no dark / destrutivo sólido só no modal. |
| `--wa` | `#3ECF8E` | WhatsApp (ícone/botão; saturação contida no repouso). |

Regras mantidas da direção anterior:

- Todo status tem o mesmo formato (texto + dot discreto). Nunca pill colorida por status.
- Faixinha do histórico: 3px por tipo sobre fundo transparente — ligação `#8E8E93`, negócio `--accent`, tarefa `#6E6E73`.
- Dark **não zebra**: a lista separa por hairline `.06`; hover = branco `.04`; selecionada = tinta laranja `.10`.
- Raios: rail 24px; painéis (split, flyout, modais, menu de criação) 12px; inputs/botões/chips 8–10px; linhas 0.
- **Sombra forte só no rail** (`0 24px 48px -12px rgba(0,0,0,.70)`). Painéis flutuantes usam sombra de elevação contida; linhas e cards: nenhuma.
- Scrollbars: 8px, thumb `rgba(255,255,255,.16)` em repouso → `.28` no hover, track transparente, `gutter stable` — invisível em repouso sobre preto. Nunca barra de sistema.
- Contraste AA ≥ 4.5:1 em todos os pares de texto (tabela de cálculo no relatório da entrega; destaque: texto `--accent #FF6A2B` já passa no escuro ≥4.88:1, e `--accent-strong #FF8A3D` dá margem nos tints).

### 0.2 Regra da direção

**Sem neon, sem glass, sem gradiente decorativo, sem blur.** Dark neutro
de operação: canvas preto-neutro, superfícies em degraus de cinza,
hairlines translúcidas, **um** acento laranja. Cor é sinal de estado,
nunca decoração — segue valendo a proibição de pill sólida por status
e de card-dentro-de-card (§4, mantidas).

### 0.3 Exceção ao PRODUCT.md (registrada)

O `PRODUCT.md` raiz, na seção **Anti-references**, veda:

> - "Interfaces escuras neon, excesso de cartões arredondados e sombras difusas que descaracterizam a referência."

**Decisão do usuário (2026-12-14):** exceção explícita e consciente a
essa cláusula para o protótipo v2, na forma da direção **Noite de
Operação**. A cláusula mira o *neon* e o *difuso decorativo* (glow,
glass, gradiente); a direção escolhida é dark **neutra** — sem neon,
sem glass, sem gradiente decorativo, sem blur — com a única sombra
forte confinada ao rail flutuante. A tensão fica registrada aqui para
reconciliação futura no PRODUCT.md (a cláusula não foi editada por
este protótipo).

---

## 1. Tokens

### 1.1 Cor — um acento, cinza carrega ~95%

| Token | Valor | Uso |
|---|---|---|
| `--accent` | `#FA541C` | Único acento avantCRM: controles ativos, CTA primário, painel expandido, indicador de view. |
| `--accent-strong` | `#D64515` | Texto sobre fundo do acento / foco (contraste AA ≥ 4.5:1 em texto comum, 14px+). |
| `--accent-tint` | `#FFF1E8` | Fundo suave do acento (item ativo da nav, painel da linha expandida). |
| `--rust` | `#B3401E` | **Reservado exclusivo**: follow-up atrasado. Único status saturado permitido. |
| `--ink` / `--ink-2` / `--muted` | `#1D2129` / `#454C59` / `#6B7280` | Texto primário / secundário / micro-labels. |
| `--line` / `--line-2` | `#E6E9EF` / `#D3D9E3` | Hairlines de tabela, bordas. |
| `--surface` / `--subtle` | `#FFFFFF` / `#F6F7F9` | Fundo de listas/painéis / hover, cabeçalhos. |
| `--canvas` | `#EFF1F4` | Fundo do app atrás do rail flutuante. |

Regras de cor:

- Todo status tem **o mesmo formato**: texto + dot discreto (8px). Nunca pill colorida por status.
- Saturado **só** para follow-up atrasado (rust). Demais datas de follow-up são neutras.
- Faixinha do histórico: 3px lateral por tipo (ligação/papel neutro escuro, negócio = acento, tarefa = cinza médio) — nunca o bloco inteiro colorido.
- Contraste AA ≥ 4.5:1 para texto comum em todos os tokens de texto acima (verificado por cálculo sobre os pares usados).

### 1.2 Espaçamento — régua obrigatória (base 4px)

| Relação | Valor | Onde |
|---|---|---|
| Micro (label sob valor) | 4px | nome/empresa empilhados, rótulos de bloco |
| Intra-grupo | 8–12px | ícone↔texto, padding interno do painel expandido, gap de chips |
| Entre grupos do mesmo bloco | 16px | gap entre colunas da tabela, ações da toolbar, itens da nav |
| Entre blocos | 24px | toolbar→tabela, seções da sidebar, header do painel |
| Entre zonas da página | 32–40px | respirações header / views / filtros / tabela (no protótipo: padding lateral do conteúdo e gap rail↔conteúdo) |

**Regra:** o salto entre grupos ≥ 2× o espaço interno do grupo. Uniformidade total (16px em tudo) = sensação de "jogado, sem hierarquia" (diagnóstico do pedido original). Um ponto focal por região (proximidade/similaridade Gestalt).

Linha da tabela: **60px confortável** (nome + empresa empilhados) / **44px compacto** (1 linha) — toggle de densidade funcional no protótipo.

### 1.3 Raios, sombra, tipo

| Elemento | Raio | Sombra |
|---|---|---|
| Rail flutuante | 24px (faixa 20–24) | **Única sombra da interface**: suave, 0 16px 40px -18px rgba(20,24,32,.22) |
| Painéis (split-view, flyout, modais) | 12px | nenhuma (borda hairline) |
| Inputs, botões, chips | 8px | nenhuma |
| Linhas da tabela | 0 | nenhuma — hairline separa |

Tipografia (system stack, sem rede no protótipo):

| Papel | Tamanho/peso |
|---|---|
| Título da página | 20px / 700 |
| Título do painel, nome do contato no split-view | 16px / 700 |
| Nome na linha, corpo | 14px / 500–600 |
| Secundário (empresa, último contato) | 12–13px / 400 |
| Micro-label de seção da nav | 11px, caixa-alta, letter-spacing .08em, cor muted, peso 600 |
| Valores mono/tabulares | `font-variant-numeric: tabular-nums`; documento/telefone/contadores em mono |

Font stack: `"Plus Jakarta Sans", system-ui, …` com fallback system-ui (o protótipo funciona offline; em produção a fonte da marca é carregada pelo shell).

---

## 2. Componentes

### 2.1 Rail de navegação (gesto-assinatura)

- **Flutuante**: margem 16px da borda, raio 24px, sombra só nele. Expandido **248px** / rail **72px**, toggle fixo no rodapé com memória (`localStorage` no protótipo).
- **Micro-labels** 11px caixa-alta esmaecida: `PRINCIPAL` (Dashboard, Negócios, **Contatos** [ativo], Campanhas), `ROTINA` (Agenda, Atividades, Relatórios), `SISTEMA` no rodapé (Empresas, Produtos, Equipe, Configurações). ≤7 itens por bloco.
- **Item ativo**: fundo `accent-tint` + barrinha 3px do acento na borda esquerda + label peso 600. **Nunca pill sólida colorida** (assinatura de template — anti-ref).
- **Contadores tabulares** à direita do item = fila de trabalho: Contatos exibe `Sem retorno · N` (calculado dos dados fake: deals parados ≥7d), Negócios exibe o nº de negócios abertos. Mono/tabular.
- **Rodapé**: perfil do usuário (avatar, nome, cargo) **logo acima** do CTA circular 48px `+` → menu de criação global (Novo contato / Nova empresa / Novo negócio / Nova tarefa) abrindo para cima. Perfil **nunca** também no topo.
- **Hover-peek (Animação A · Northwind)**: no rail 72px, hover com delay ~250ms abre flyout expandido ancorado por cima; **ícones não se movem** (âncora espacial); mover entre itens troca o flyout na hora; labels fade + slide 8px, stagger 20ms; 260ms `cubic-bezier(.32,.72,0,1)`.
- **Tooltip (Animação D · Zush)**: delay 400ms (mouse) / imediato (teclado); conteúdo `Label · contador · atalho` (ex.: `Contatos · 7 · G C`); some em ~120ms; trocar de ícone desliza o highlight, não fecha/reabre. **Sem tooltip-placeholder** (tooltip que só repete o label é placebo).

### 2.2 Lista de Contatos — uma pergunta por faixa, 100dvh sem scroll de página

1. **Header**: `Contatos · N` (N = total) + **uma** ação primária (`+ Novo contato`). Nada disputa o peso.
2. **Views em abas com contador**: Todos · Meus contatos · Quentes · Sem retorno há 7d (+ `+ view` mock). Indicador deslizante 220ms (nunca pisca). Critérios (decisões de produto fechadas):
   - *Todos*: todos os contatos.
   - *Meus contatos*: `owner` = usuário mock da sessão (**Carla Mendes**).
   - *Quentes*: ≥2 negócios abertos, **ou** tipo Cliente com ≥1 negócio aberto.
   - *Sem retorno há 7d*: `lastTouchDays ≥ 7` (modelo de dado declarado no protótipo — ver §5).
   View filtra a lista de verdade nos dados fake; contador da aba = total da view.
3. **Filtros como chips removíveis visíveis** (responsável / etapa / origem / dia do mini-calendário) + busca (nome, telefone, e-mail, documento **cru ou formatado** — normaliza removendo não-dígitos) + limpar. **Filtro escondido = proibido.**
4. **Tabela plana sem card-dentro-de-card**: hairlines, **zero sombra e zero raio por linha**. Colunas: checkbox · nome + avatar de inicial neutro (empresa empilhada sob o nome, micro-gap 4px; em modo compacto 44px a empresa some e o nome trunca) · **ETAPA** (stage do negócio principal: texto + dot discreto; dropdown inline mock — escolher muda o stage via FLIP) · **ÚLTIMO CONTATO** (`há Xd · canal`) · **PRÓXIMO FOLLOW-UP** (só saturado se atrasado — rust; demais neutro) · responsável ("Sem responsável" quando ausente) · WhatsApp (ícone SVG próprio, clicável, toast) · `...` (menu mock). Toggle de densidade **60 ↔ 44px funcional**.
5. **Bulk bar**: ≥1 checkbox → barra **no lugar da toolbar** (atribuir dono / mudar etapa / exportar — mock com toast), sobe 200ms. Sem seleção, a barra nem existe. Nunca card flutuante com sombra.
6. **Linha expande no lugar** (Animação B/C): altura 240ms medida, conteúdo fade com delay 60ms, 3 blocos — *Resumo* (empresa/origem/valor) · *Último contato* (`há 3d · ligação`) · *Próxima ação* (seguir amanhã + botões WhatsApp/Ligar). Fundo: tinta **muito suave** do acento (`accent-tint`, nunca amarelo saturado). Não troca de tela, não perde scroll nem seleção.
7. **Split-view de detalhe à direita** (~360px, ≥1200px): avatar grande com iniciais, fileira de ações em **círculos** (nota, e-mail, WhatsApp, agendar — do RonDesignLab), dados (documento formatado em mono p/ PF e PJ; empresa ou "sem empresa"), botão Editar, **histórico em blocos empilhados neutros com faixinha fina 3px** por tipo (ligação / negócio / tarefa). Troca de conteúdo 240ms fade + translateX(12px), **sem backdrop**.
8. **Mini-calendário de follow-up** no painel: mês corrente (mock), dias com follow-up ganham dot; clicar num dia **filtra a lista** e o chip removível aparece na faixa de filtros; limpar o chip remove o filtro.
9. **Rodapé**: `1–N de M` + itens/página (25) + anterior/próximo (mock, desabilitados nos limites).

Estados: skeleton ao trocar de view (600ms), empty de view/filtro sem resultado com **"Limpar filtros"**, nome/empresa longos com ellipsis, telefone ausente `—`, sem dono `Sem responsável`, follow-up atrasado em rust.

### 2.3 Ações rápidas e fluxos de negócio (protótipo)

- Ações rápidas: **WhatsApp** (SVG próprio, diferencial BR — botão em círculo no painel, ícone na linha, botão no painel expandido), **ligar**, **e-mail**, **nota**, **tarefa** — todas mock com **toast nomeando o resultado** (Peak-End: o fim da ação é legível).
- **Editar contato**: botão no split-view abre formulário inline (nome / cargo / e-mail / telefone / tipo / documento / responsável / empresa — campos reutilizados da Direção B) com Salvar/Cancelar + toast; doc com máscara e validação por dígitos (11 CPF / 14 CNPJ).
- **Excluir contato**: confirmação citando a consequência ("os negócios vinculados permanecem no cadastro").
- **Criar contato**: modal em **3 modos** (PF sem empresa / PF vinculada / PJ CNPJ), como na B — no modo PJ a empresa nasce com a mesma razão social e CNPJ informados.

---

## 3. Sistema de movimento (README §4, literal)

| Movimento | Especificação |
|---|---|
| **A. Rail → flyout ancorado** | 260ms, `cubic-bezier(.32,.72,0,1)`; ícones imóveis (âncora); labels fade + slide 8px, stagger 20ms/item; delay de abertura 250ms, troca entre itens imediata |
| **B. Linha que expande no lugar** | altura 240ms (medida); conteúdo fade c/ delay 60ms; máx. 3 blocos; linhas abaixo descem via FLIP — sem perder scroll/seleção |
| Hover linha/botão | fundo 120ms; **zero transform** (linha não "pula") |
| Pressão de botão | `scale(.98)` 100ms, só botão; nunca linha |
| Indicador de aba (views) | desliza 220ms (layout animation); nunca pisca |
| Painel de detalhe (split-view) | 240ms fade + translateX(12px); **sem backdrop** |
| Filtro/ordenação/busca | FLIP 200ms; stagger só nas **primeiras 6 linhas** (15ms) — orçamento total ≤300ms |
| Bulk bar | sobe 200ms ocupando o lugar da toolbar; nunca card flutuante |
| Tooltip do rail | entra 160ms após **400ms** de delay (mouse); **imediato** no teclado; sai ~120ms |
| Feedback de salvar | check + fade 180ms; toast nomeando o resultado |
| Skeleton de view | aparece na troca de view por 600ms (não é spinner) |

Regras duras:

- Animar **só** `transform`/`opacity` (altura via medição/FLIP). `width/height` direto em lista longa = jank.
- Distâncias de translate só na grade: **4 / 8 / 12px**.
- Orçamento de stagger: soma dos delays ≤ 300ms.
- `prefers-reduced-motion`: sem translate, sem stagger, FLIP off; só crossfade ≤120ms.
- **Nunca**: bounce/spring elástico, blur de menu, parallax, tilt 3D, números contando até o KPI, transição de página inteira, cascatear 50 linhas.

---

## 4. Anti-referências explícitas

| Anti-ref | Por quê |
|---|---|
| **Pill sólida colorida** no item ativo (azul/roxa) | Assinatura de template reciclado (pins 04/08). Ativo = fundo suave + barrinha 3px. |
| **Card dentro de card** | Slop visual; a sidebar ganha um card de "plugins" e cada linha vira um card com sombra. Tabela plana, hairlines. |
| **Cor por status** (pill laranja/verde/rosa por etapa) | Ninguém memoriza 8 cores; cor vira ruído. Todo status = texto + dot discreto no mesmo formato. |
| **Amarelo saturado** do RonDesignLab (05) | Painel expandido usa tinta suave do acento; histórico usa faixinha 3px, nunca bloco inteiro colorido. |
| **Dark-neon** do Alloy (frames) | Usar só a mecânica (FLIP, painel que troca conteúdo); estética dark descartada. |
| **Tutorial-UI como design system** (Rhombus 08: duas buscas, coluna inútil) | Uma busca, colunas que decidem ação (etapa / último contato / follow-up), zero coluna decorativa. |
| **Hover que empurra conteúdo** no rail | Hover-peek abre flyout **por cima**, ancorado; ícones imóveis. |
| **Filtro escondido em popover** | Filtro invisível ativo = armadilha. Chips removíveis sempre visíveis. |
| **Teatro de apresentação** (câmera pan/tilt, blur-explosão) | Só micro-feedback silencioso + 2 gestos-assinatura (flyout, linha expansível). |
| **Dark mode** nesta versão | Fora da v1 — decisão registrada; não implementar tema escuro no protótipo. |

---

## 5. Dados fake e conflitos com o avantCRM real (declarados)

Os 10 contatos e 5 empresas foram **portados** de `../direcao-b-refinada.html` (array de dados apenas; todo o resto é novo). Campos **acrescidos no protótipo** (não existem hoje na API real de Contatos do avantCRM — são mocks declarados, não contratos):

| Campo do protótipo | Estado no produto real |
|---|---|
| `lastTouchDays` (último contato) | **Não existe** na API real de Contatos. Mock derivado de `deals[].stage` p/ demonstração da view "Sem retorno". |
| `nextFollowUp` (próximo follow-up) | **Não existe** como campo dedicado; no real, follow-up vive em Tarefas/Agenda. Mock aqui p/ demonstrar a cor rust e o mini-calendário. |
| `stage`/etapa exibida na coluna | Derivada do **primeiro negócio** do contato (`deals[0].stage`), não de um campo do contato. |
| `origin` (origem: WhatsApp inbound, indicação, site…) | **Não existe** no cadastro real. Mock p/ o chip de filtro e o bloco Resumo. |
| Usuária mock da sessão (`Carla Mendes`) | Não há "usuário atual" exposto assim no protótipo; serve p/ definir a view "Meus contatos". |
| Ações mock (WhatsApp/ligar/e-mail/nota/tarefa, bulk, exportar) | Sem endpoint; apenas toast nomeando o resultado pretendido. |

Campos reais reutilizados tais quais: nome, cargo (`role`), e-mail, telefone, tipo (`Lead`/`Cliente`), documento CPF/CNPJ (mesmos números formatados), empresa vinculada, responsável (`owner`) e negócios (`deals[]` com título/etapa/valor).

---

## 6. Decisões de produto fechadas neste protótipo

- **Views**: Todos / Meus contatos / Quentes / Sem retorno há 7d — critérios descritos em §2.2(2). Contadores sempre calculados dos dados, nunca hardcoded.
- **Contadores da nav**: Contatos = nº em "Sem retorno" (`Sem retorno · N`); Negócios = nº de negócios abertos.
- **Ações rápidas**: WhatsApp, ligar, e-mail, nota, tarefa (mock com toast). WhatsApp = diferencial BR, ícone SVG próprio.
- **Editar**: inline no split-view (formulário da Direção B). **Excluir**: confirmação com consequência citada. **Criar**: modal 3 modos.
- **Densidade**: 60px confortável / 44px compacto, alternável, persistida em memória da sessão.
- **Rail**: expandido 248px / colapsado 72px com memória (`localStorage`, chave `v2-rail`).
- **Mobile (<900px)**: rail vira **bottom bar simples** (ícones dos itens principais + Contatos ativo), **sem botão elevado decorativo**; lista e split-view empilham com **scroll próprio** (a página continua sem scroll; cada zona rola isolada). Split-view ≥1200px; abaixo disso o detalhe aparece como painel sob a lista (mesma pilha de scroll).
