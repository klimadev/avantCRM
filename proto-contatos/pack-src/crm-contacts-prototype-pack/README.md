# CRM — Contatos + Navbar · Brief completo para prototipação

> Pacote autossuficiente criado a partir de uma sessão de pesquisa no Pinterest
> (2026-12-14). Este arquivo + as imagens em `frames/` e `pins-static/` contêm
> tudo que foi pesquisado, analisado e sintetizado. URLs seguem no texto.

## 0. O pedido original (verbatim)

> "pesquise algumas boas referências/inspiração de design aqui no pinterest
> para a parte de contatos de um CRM + sua navbar. não pode só aparecer bonito,
> no dia a dia tem que realmente funcionar."

> "foi meio carente de detalhes e qualidade. eu também não quero o mais do
> mesmo, quero sim um padrão de espaçamento bem funcional, mas ainda uma
> certa criatividade, funcional."

> "concordo, criatividade não é mero enfeite ou decoração. eu gostei dessa
> interface [Customer Network / RonDesignLab] que tá aberta aqui. enfim. salve
> os pins né que você se inspirou para montar essa síntese. e vamos buscar
> agora animações, o que vai exigir você analisar vídeos dos pins provavelmente,
> ou alguns frames do vídeo pelo menos."

Premissas do usuário que guiam tudo abaixo:
- O problema de design anterior dele: **"parece não profissional, parece só
  jogado, tem pontos vazios irregulares, é estranho pro meu cérebro processar
  isso, não sei pra onde olhar"**.
- **Card dentro de card = slop**. Grade de cards quadrados iguais = slop.
- Criatividade = assimetria controlada em lugares precisos + regra de
  espaçamento rigorosa no resto. NÃO é decoração espalhada.
- Funcionar no dia a dia > parecer bonito em screenshot.

---

## 1. Pins estáticos usados na síntese (`pins-static/`)

Salvos na conta do usuário no Pinterest. Imagens 736x em `pins-static/`.

| # | Arquivo | Título | URL | Papel |
|---|---------|--------|-----|-------|
| 01 | `01-closr-sales-crm-contact-page.png` | Sales CRM Contact Page Organized Lead Tracking UI \| Closr | https://br.pinterest.com/pin/1151584567288987007/ | Views salvas + abas de segmento |
| 02 | `02-crm-dashboard-table-view.png` | CRM Dashboard - table view (Creative agency) | https://br.pinterest.com/pin/971933163320310940/ | Sidebar com contadores por grupo |
| 03 | `03-casap-jubeo-contact.png` | Dribbble_Contacts_2@2x.png by Jubeo (Casap) | https://br.pinterest.com/pin/862087553691947106/ | Status editável inline, barra de seleção |
| 04 | `04-puzzler-product-list.png` | Product list table page UI - Puzzler SaaS | https://br.pinterest.com/pin/914512268079085233/ | Estrutura limpa; ANTI-exemplo de cor por status |
| 05 | `05-ron-designlab-customer-network.png` | Salesforce CRM – Customer Management Dashboard by Jack R. for RonDesignLab | https://br.pinterest.com/pin/202380577000225320/ | **Favorito do usuário.** Assimetria real (contato selecionado expande), chips de filtro, painel de detalhe com histórico em blocos |
| 06 | — | Sidebar Navigation by Vitali Darozhka on Dribbble | https://br.pinterest.com/pin/443675001321148276/ | **Sidebar flutuante** (margem da borda, raio grande, colapsa 248px→72px, CTA circular no rodapé) |
| 07 | — | Padrões de navegação em SaaS \| Arquitetura de interface de dashboards | https://br.pinterest.com/pin/1112600282979732875/ | Regra: 5+ módulos → sidebar; app simples → topbar |
| 08 | — | CRM Contact List Dashboard UI Kit (Rhombus) | https://br.pinterest.com/pin/1116189088939863561/ | ANTI-exemplo: 2 buscas, coluna inútil, pills coloridas |

Imagens 06–08 não estão copiadas como arquivo (só pin_0..3, pin_now foram
capturados em disco); baixar das URLs acima (são `i.pinimg.com/736x/...`).

### Diagnóstico por referência

**Template reciclado (04, 08, e em parte 01/02/03):** sidebar encostada na
borda, item ativo = pill sólida roxa/azul, tabela branca de linhas iguais, KPI
cards, pill pastel de cor diferente por status. Rhombus mostra **duas buscas**,
coluna "Created Date" inútil para vendas (o que importa é *próximo follow-up*),
nenhuma coluna de etapa/dono/última interação. Puzzler: pill laranja/verde/
rosa por status — ninguém memoriza 8 cores; cor vira ruído.

**As duas com ideia real:**

1. **06 Vitali Darozhka — Sidebar flutuante.** A sidebar não encosta na borda:
   flutua com margem, cantos muito arredondados, sombra. Dois estados
   (expandida 248px com labels / rail 72px só ícones). Micro-labels de seção
   ("Menu", "Service", "Settings"), item ativo = barrinha fina + texto branco
   (não pill cheia), badges discretos, botão circular `+` gigante no rodapé
   ("Create new task") — ação primária mora na navegação.

2. **05 RonDesignLab — Customer Network.** Grade assimétrica: o contato
   selecionado (Eva Robinson) cresce, ganha fundo amarelo e empurra os outros.
   Filtros em chips segmentados (`All / Permanent / Hot / New`). Detalhe com
   avatar grande, fileira de ações em círculos (nota, e-mail, ligar, agendar),
   mini-calendário de tarefas amarelo, histórico como **blocos empilhados
   horizontais** (data no topo, título, valor grande, avatares à direita).

**Descartar de 06:** card de "plugins" dentro da sidebar (card dentro de
card), avatares empilhados no item Mail, cenário 3D de pétalas (apresentação
Dribbble). **Descartar de 05:** amarelo saturado, cada bloco do histórico numa
cor cheia diferente, grade 2-colunas como formato principal de lista desktop.

---

## 2. Síntese recomendada (direção final)

### Navbar — rail flutuante colapsável

- **Flutuante, descolada da borda:** margem 16px, raio 20–24px, sombra suave
  só nela. Único gesto "de marca"; o resto da interface é quieto.
- **Dois estados com memória:** expandida 248px / rail 72px, toggle fixado.
  No rail, ícones ganham tooltip. Hover-peek detalhado na seção 4.
- **Grupos com micro-label** (11px caixa-alta esmaecida): `PRINCIPAL`
  (Contatos, Empresas, Negócios), `ROTINA` (Agenda, Atividades, Relatórios),
  `SISTEMA` no rodapé. **Contadores tabulares** à direita do item (ex.:
  "Sem retorno · 7") — contador em nav = fila de trabalho.
- **Item ativo sem pill cheia:** fundo suave do acento + barrinha 3px na borda
  + label peso 600. Pill azul/roxa sólida = assinatura de template, evitar.
- **CTA circular no rodapé do rail** (48px, o `+` do Vitali) → menu de criação
  global: Novo contato / Nova empresa / Novo negócio / Nova tarefa. Uma ação
  só, sempre no mesmo lugar (Lei de Fitts).
- **Perfil do usuário logo acima do CTA**, no rodapé — nunca também no topo.
- **Sem topbar de navegação.** Topo da área de conteúdo = só contexto: busca
  global `⌘K` + sino. Uma barra de navegação, uma de contexto.

### Lista de Contatos

De cima para baixo, **uma pergunta por faixa** (resolve hierarquia — "não sei
pra onde olhar"):

1. **Header:** título + total ("Contatos · 1.284") + **uma** ação primária
   (`+ Novo contato`). Export/Import/Actions NÃO disputam o mesmo peso.
2. **Views em abas com contador:** `Todos · 1.284` / `Quentes · 23` /
   `Sem retorno há 7d · 41` + `+ view`. (Os chips `All/Hot/New` do 05
   traduzidos para formato desktop que aguenta texto longo.) View = fila
   pronta; ninguém refiltra todo dia.
3. **Filtro como chips removíveis visíveis** (dono, etapa, origem, período) +
   busca por nome/telefone/e-mail. Filtro escondido em popover = filtro
   esquecido ativo.
4. **Tabela plana, sem card dentro de card:** linhas separadas por hairline,
   hover sutil, **zero sombra por linha**, zero radius por linha. Colunas:
   - *Identifica:* checkbox, nome (avatar de inicial neutro), empresa sob o
     nome (empilhado, economiza largura)
   - *Decide a ação (onde o olho vai):* **etapa** (dropdown inline, texto +
     dot discreto), **último contato**, **próximo follow-up** (só ganha cor
     saturada quando ATRASADO)
   - *Contexto:* responsável, telefone/WhatsApp como ícone clicável, `...`
     no fim da linha
5. **Bulk bar contextual:** selecionar linhas → barra fixa **no lugar da
   toolbar** (atribuir dono, mudar etapa, exportar). Fora de contexto, nem
   existe. (Baseado no 03: "1 contact selected".)
6. **Clique na linha → linha EXPANDE no lugar** (~120px, três blocos:
   *Resumo* [empresa, origem, valor] · *Último contato* [há 3 dias · ligação]
   · *Próxima ação* [seguir amanhã + botões WhatsApp/Ligar]). Resto da lista
   desce; **não troca de página nem perde scroll**. Fundo do painel: tinta
   muito suave do acento (NÃO o amarelo saturado do 05).
7. **Split-view de detalhe à direita** (~360px, telas largas): avatar grande,
   fileira de ações rápidas em círculos (nota, e-mail, WhatsApp, agendar —
   do 05), dados, **histórico em blocos empilhados** (data pequena no topo,
   título, valor em destaque, envolvidos à direita). Correção vs. 05: blocos
   neutros com **uma faixinha fina de cor lateral por tipo**
   (ligação/negócio/tarefa) — nunca o bloco inteiro colorido (ruído +
   daltonismo).
8. **Mini-calendário de follow-up** no painel de detalhe (do 05): dias com
   follow-up ganham dot; clicar num dia **filtra a lista** ("com retorno
   nesse dia"). Criatividade que economiza clique todo dia.
9. **Rodapé previsível:** "1–25 de 1.284", itens/página, anterior/próximo.

### Régua de espaçamento (base 4px, saltos que separam de verdade)

| Relação | Valor | Onde |
|---|---|---|
| Micro (label sob valor) | 4px | nome/empresa empilhados |
| Intra-célula / intra-grupo | 8–12px | ícone↔texto, padding do painel expandido |
| Entre grupos do mesmo bloco | 16px | gap entre colunas, entre ações |
| Entre blocos | 24px | toolbar→tabela, seções da sidebar |
| Entre zonas da página | 32–40px | header→views→filtros→tabela |

Regra: **o salto entre grupos ≥ 2× o espaço interno do grupo**. Uniformidade
total (16px em tudo) = sensação de "jogado, sem hierarquia".
Altura de linha: **60px confortável** (2 linhas) / **44px compacto** (1 linha).
Alternar densidade = criatividade funcional; nenhum template do Pinterest mostra.

### Regra de cor

- Todo status tem o **mesmo formato** (texto + dot discreto). Cor saturada é
  exceção reservada ao que exige ação agora (follow-up atrasado).
- **Um acento único** configurável: item ativo, CTA, painel expandido.
- Escala de cinza carrega 95% da UI.

### Princípio Gestalt por trás

Similaridade com parcimônia (mesmo formato p/ status), proximidade real
(decisão junto, contexto junto, sem vazios irregulares), **um ponto focal por
região**.

---

## 3. Animações — Pins de vídeo analisados por frames (`frames/`)

Todos salvos como Pins; frames extraídos seekando o `<video>` do Pin em
0.3s / 1.2s / 2.4s / 3.6s e capturando o elemento. **As durações/easings
abaixo são especificação recomendada `[INFERENCE]`** — os frames confirmam a
*sequência* do movimento, não medem easing exato.

### A. Northwind Sidebar — Workspace Menu with a Second-Level Panel
- URL: https://br.pinterest.com/pin/603552787610439682/
- Frames: `frames/anim_0_0_3.png`, `anim_0_1_2.png`, `anim_0_2_4.png`, `anim_0_3_6.png`
- **O que ensina:** três estados — rail de ícones → expande com labels →
  **painel de 2º nível grudado ao lado**, sem cobrir a tela nem navegar.
- **Aplicação:** hover-peek do rail. Hover (delay ~250ms) abre flyout
  expandido **por cima, ancorado**; ícones NÃO se movem (âncora espacial).
  Mover entre itens troca conteúdo na hora (intenção já estabelecida);
  delay só na 1ª abertura. Labels: fade + slide 8px, stagger 20ms/item.
  → Isto **corrige** a recomendação anterior de "colapsado nunca expande no
  hover": expandir temporariamente sem empurrar conteúdo é o certo.

### B. Alloy — Painel web de gestão de contatos com animação (Shakuro)
- URL: https://br.pinterest.com/pin/375346950217697473/
- Frames: `frames/anim_1_0_3.png`, `anim_1_2_4.png` (+ `anim_1_1_2.png`, `anim_1_3_6.png`)
- **O que ensina:** mockup dark com 3 zonas (tags/filtro · lista · Upcoming
  Activity) — o mais próximo do nosso caso. Clicar num contato **não
  navega**: o painel da direita troca o conteúdo no lugar. Filtro reordena a
  lista com linhas **deslizando** (FLIP), não sumindo/reaparecendo.
- **Aplicação:** split-view de detalhe + FLIP em filtro/ordenação. Ignorar a
  estética dark/neon; usar só a mecânica.

### C. Rapid platform - list view animation (Flexy Global)
- URL: https://br.pinterest.com/pin/706572629040505495/
- Frames: `frames/anim_2_1_2.png`, `anim_2_3_6.png` (+ `anim_2_0_3.png`, `anim_2_2_4.png`)
- **O que ensina:** vídeo de apresentação (câmera faz pan/tilt = teatro de
  Dribbble, **descartar a camada promo**). Abaixo dela: seções recolhíveis
  (*All tasks / Completed*, chevron gira 180°, altura animada) e alternância
  de visualização com indicador deslizante.
- **Aplicação:** comportamento exato da **linha expansível** de contatos +
  abas de view com sublinhado que desliza (nunca pisca de uma p/ outra).

### D. Zush Sidebar Navigation - Tooltip Exploration (Odama Studio)
- URL: https://br.pinterest.com/pin/971933163317238693/
- Frames: `frames/anim_3_0_3.png`, `anim_3_2_4.png` (+ `anim_3_1_2.png`, `anim_3_3_6.png`)
- **O que ensina:** tooltip no rail colapsado, setinha ancorada no ícone.
- **Aplicação:** delay **400ms mouse / imediato teclado**; conteúdo = label +
  contador + atalho numa linha (`Contatos · 41 · G C`); some em ~120ms;
  trocar de ícone desliza o highlight, não fecha/reabre. Tooltip que só
  repete o label = placebo.

### Outros achados da busca de animação (não analisados frame a frame)
- Animated Sidebar Navigation — https://br.pinterest.com/pin/589479038761259912/
- Menu lateral com desfoque de fundo / quick actions blur —
  https://br.pinterest.com/pin/1094304409493460788/ (blur como destaque:
  **evitar** em item de trabalho contínuo)
- Collapsible Navigation — https://br.pinterest.com/pin/603341681337350915/
- shadcn/ui Sidebar (referência de implementação) —
  https://br.pinterest.com/pin/276197389645788210/

---

## 4. Sistema de movimento (spec do protótipo)

**Dois gestos-assinatura** (a criatividade funcional); todo o resto é
micro-feedback silencioso:

| Movimento | Especificação |
|---|---|
| **A. Rail → flyout ancorado (nav)** | 260ms, `cubic-bezier(.32,.72,0,1)`; ícones imóveis = âncora (FLIP); labels fade+8px, stagger 20ms |
| **B. Linha que expande no lugar** | altura 240ms; conteúdo fade c/ delay 60ms, máx. 3 blocos; linhas abaixo descem via FLIP — sem perder scroll/seleção |
| Hover linha/botão | fundo em 120ms; **zero transform** (linha não "pula") |
| Pressão de botão | `scale(.98)` 100ms, só botão; nunca linha de tabela |
| Indicador de aba ativa | desliza 220ms (layout animation) |
| Painel de detalhe (split-view) | 240ms fade + translateX(12px); **sem backdrop** (painel fixo ≠ modal) |
| Filtro/ordenação | FLIP 200ms; stagger só nas **primeiras 6 linhas** (15ms) |
| Bulk bar | sobe 200ms ocupando o lugar da toolbar; nunca card flutuante c/ sombra |
| Tooltip do rail | entra 160ms após 400ms de delay; teclado = imediato |
| Feedback de salvar | check + fade 180ms, Undo quando aplicável |

Regras:
- Distâncias de translate só em múltiplos da grade: **4/8/12px**.
- **Orçamento de stagger:** soma dos delays ≤ 300ms.
- Animar só `transform`/`opacity` (altura via medição/FLIP). `width/height`
  direto em lista longa = jank.
- `prefers-reduced-motion`: sem translate/stagger; só crossfade ≤120ms; FLIP off.
- **Nunca:** bounce/spring elástico, blur-explosão de menu, parallax, tilt 3D,
  números contando até o KPI, transição de página inteira, cascatear 50 linhas.

---

## 5. O que FALTA decidir antes / durante a prototipação

Nenhum Pin responde; são decisões de produto. O agente de prototipação deve
levantar e/ou receber estas respostas:

1. **Campos que decidem a ação:** responsável, etapa, último contato, próximo
   follow-up, origem, tags? Quais ações rápidas: WhatsApp, ligação, e-mail,
   nota, tarefa, mover etapa?
2. **Tarefas mais repetidas do dia** (top 3–5): achar sem-retorno, ligar p/
   quentes, distribuir leads, registrar tentativa… — colunas e views derivam daí.
3. **Painel de detalhe:** ordem dos blocos (resumo, próxima ação, timeline,
   notas, tarefas, negócios vinculados?); timeline mistura
   ligação/WhatsApp/e-mail/nota/mudança de etapa ou agrupa? Notas:
   composer fixo, inline na timeline ou aba? Edição: inline no painel, modal
   ou ambos?
   → Garimpo sugerido (não feito): fluxos reais de **Attio, Twenty CRM,
   HubSpot** — movimento em produto, não screenshot.
4. **Views fixas iniciais:** `Todos`, `Meus contatos`, `Quentes`,
   `Sem retorno há 7 dias` — nomes/critérios exatos. Contadores da nav: quais
   são fila de trabalho de verdade?
5. **Estados esquecidos:** lista vazia vs. filtro sem resultado ("limpar
   filtros"); loading = **skeleton** (não spinner); nome/empresa longos,
   telefone ausente, sem dono, follow-up atrasado; alternância de densidade
   sem quebrar layout.
6. **Fluxos completos:** busca global `⌘K` (contatos? empresas? ações?);
   criar contato = drawer/modal/quick-add inline + detecção de duplicado por
   telefone/e-mail; filtros = chips bastam ou combinador E/OU?; bulk actions
   exatas; atalhos de lista (`j/k`, `Enter`, `E` etapa, `Space` selecionar).
7. **Tokens finais:** cor de acento única (marca já tem?); tipografia
   (título 20 / nome 14 / secundário 12–13 / micro-label 11); raios (rail
   20–24 / painéis 12 / inputs e botões 8). Dark mode: **fora da v1**
   (recomendação da sessão).
8. **Diferencial WhatsApp-first:** padrão brasileiro de botão/registro de
   WhatsApp na linha e no painel — garimpar em CRMs BR reais.

## 6. Formato recomendado do protótipo

**HTML clicável com dados falsos**, não Figma estático — metade do valor está
em timing de animação, densidade e sensação de escaneabilidade, que screenshot
não mostra. Validar rodando, com os dois gestos-assinatura implementados.

## 7. Direção final numa frase

Rail flutuante que expande ancorado nos ícones + lista plana cuja linha abre
no lugar com painel sincronizado + tooltip paciente. Criatividade concentrada
em dois movimentos repetidos centenas de vezes ao dia; o resto rigorosamente
repetitivo para escanear 200 linhas sem pensar.
