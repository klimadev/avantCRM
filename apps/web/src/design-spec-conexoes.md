# Spec world-class — Conexões (+ base compartilhada)

Confiança em 3 segundos: título, estado e próxima ação legíveis sem esforço.
1 ação primária óbvia por tela; todo o resto é secundário e silencioso.
Nada prende o usuário: disabled explica o porquê inline, erro diz causa + próximo passo, destrutivo confirma ou desfaz 100%.
Foco visível em tudo, texto mínimo de 11px, contraste AA com par exato, anti-modal: sempre Sheet.
Calma operacional: densidade existente, ícones autorais, motion causal de 150–250ms só transform/opacity.

## 1 Tokens

- [CONEX-001] Mantenha `--orange-500: #FA541C` como única cor primária de ação e foco em todas as telas | Atual: ✓ `--orange-500: #fa541c` é o token primário no `:root` — styles.css:14 | Severidade: P1
- [CONEX-002] Unifique nome e valor dos tokens de marca/corpo entre CSS e DESIGN.md, sem aliases divergentes (`primary`, `ink`, `muted`) | Atual: DESIGN.md declara `primary`/`ink`/`muted` sem correspondência no CSS (`--ink-950`, `--ink-500`) — DESIGN.md:5-16 | Severidade: P1
- [CONEX-003] Defina no `:root` tokens de `--font-mono`, espaçamento, raio, sombra e z-index usados pelas telas, proibindo valores soltos fora deles | Atual: `:root` não tem vars de fonte-mono, espaçamento, raio, sombra ou z-index — styles.css:3-27 | Severidade: P1
- [CONEX-004] Defina `--orange-50: #FFF7F1` no `:root` e use-o no fundo selecionado, sem var indefinida | Atual: `var(--orange-50)` sem fallback, fundo inválido/fora do token — campaigns.css:58 | Severidade: P1
- [CONEX-005] Defina `--ink-600: #4B5563` e `--ink-300: #D1D5DB` no `:root` antes de qualquer uso | Atual: `var(--ink-600)` e `var(--ink-300)` usados sem fallback e sem definição global — table.css:370 | Severidade: P0
- [CONEX-006] Remova o fallback `success-rgb` divergente e derive transparências de `--success: #0F8A4F` | Atual: `rgba(34,197,94,…)` difere do token `--success` — campaigns.css:13 | Severidade: P1
- [CONEX-007] Remova o fallback `warning-rgb` divergente e derive transparências de `--warning: #B55D05` | Atual: `rgba(245,158,11,…)` difere do token `--warning` — campaigns.css:15 | Severidade: P1
- [CONEX-008] Promova `--border-subtle` a token global com valor `#E8EBF0` ou substitua o uso por `var(--border)` | Atual: `var(--border-subtle, var(--border))` com fallback — campaigns.css:88 | Severidade: P2
- [CONEX-009] Defina `--orange-700: #C2360A` global no `:root` para hover de elementos laranja da caixa de entrada | Atual: `var(--orange-700, var(--orange-600))` e `--orange-700` só existe escopada fora das telas — inbox.css:754 | Severidade: P1
- [CONEX-010] Remova `--conn-color` morta ou consuma-a no chip ativo com regra definida | Atual: `--conn-color` definida inline e nunca consumida por CSS/TSX — ChannelSwitcher.tsx:82 | Severidade: P2
- [CONEX-011] Mova os 6 presets de cor da conexão para tokens nomeados `--conn-preset-*` com os hex atuais exatos | Atual: hex crus `#2563EB`/`#EF4444`/`#10B981`/`#3B82F6`/`#8B5CF6`/`#F59E0B` no TSX — EditarConexaoSheet.tsx:9-14 | Severidade: P1
- [CONEX-012] Substitua o fallback literal `#2563EB` de cor de conexão pelo token do preset azul padrão | Atual: `#2563EB` como fallback em duas telas — InboxPage.tsx:242 | Severidade: P2
- [CONEX-013] Tokenize o estado de erro da conexão como `--danger: #B3261E`, `--danger-bg: #FBE7E6` e `--danger-border: #F5C2BF` | Atual: hex crus do status error fora do `:root` — conexoes.css:74-76 | Severidade: P1
- [CONEX-014] Tokenize superfícies `#fff`/`#fafbfc` como `--bg-surface`/`--bg-input` e proíba hex crus em CSS de tela | Atual: `#fafbfc` literal no fundo do input — styles.css:105 | Severidade: P2
- [CONEX-015] Mantenha `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` como único easing de entrada/motion | Atual: ✓ token definido no `:root` — styles.css:25 | Severidade: P2
- [CONEX-016] Mantenha a paleta base `--bg-canvas`/`--bg-sidebar`/`--ink-950`/`--border`/`--success`/`--warning`/`--info` sem novos hex por tela | Atual: ✓ paleta completa declarada no `:root` — styles.css:4-24 | Severidade: P1
- [CONEX-017] Crie `--focus-ring: 0 0 0 3px rgba(250, 84, 28, 0.35)` e `--focus-ring-soft: 0 0 0 3px rgba(250, 84, 28, 0.14)` e proíba rgba solto de foco | Atual: ring de foco repetido como literal em vários arquivos — styles.css:43 | Severidade: P1
- [CONEX-018] Eleve `--row-comfortable: 48px` e `--row-compact: 40px` a tokens globais de linha de tabela | Atual: `--row-height` só definida localmente por densidade — table.css:58 | Severidade: P2

## 2 Tipografia

- [CONEX-019] Garanta texto visível mínimo de 11px em toda a interface, sem exceção para badge, chip ou status | Atual: `.conex-status` em 9px/700 — conexoes.css:47-57 | Severidade: P0
- [CONEX-020] Eleve `.conexoes-type` para 11px/700 com o mesmo padding vertical de 2px | Atual: `.conexoes-type` em 9px/700 — conexoes.css:86-96 | Severidade: P1
- [CONEX-021] Eleve `.button-compact` para 11px/600 mantendo `min-height` de 26px só no desktop | Atual: `.button-compact` em 10px — styles.css:96 | Severidade: P1
- [CONEX-022] Eleve `.field-hint` para 11px/400 com `line-height` de 1.45 | Atual: `.field-hint` em 10px/400 — styles.css:109 | Severidade: P1
- [CONEX-023] Eleve `.avatar` para 11px/700 e `.avatar-small` para 11px/600 | Atual: `.avatar` 10px e `.avatar-small` 9px — styles.css:68 | Severidade: P1
- [CONEX-024] Eleve `.eyebrow` para 11px/700 com tracking de 0.05em onde ainda for usado | Atual: `.eyebrow` em 10px/700 uppercase — styles.css:282 | Severidade: P2
- [CONEX-025] Mantenha a base global em 13px para `body`, `button`, `input`, `select` e `textarea` | Atual: ✓ base de 13px declarada globalmente — styles.css:37-38 | Severidade: P2
- [CONEX-026] Fixe o título de página em 20px/700/lh1.3/ls-0.02em em Conexões, resolvendo o conflito 18px/600 vs 18px/800 | Atual: `h2` de Conexões em 18px/600 Tailwind — ConexoesPage.tsx:202 | Severidade: P1
- [CONEX-027] Fixe o subtítulo da página em 12px/400/lh1.5 na cor `--ink-700: #374151` sobre `#FFFFFF` | Atual: `.conexoes-subtitle` 11px em `--ink-500` — conexoes.css:17-22 | Severidade: P2
- [CONEX-028] Mantenha o nome da conexão em 13px/600 heredado da tabela, sem tamanho próprio divergente | Atual: ✓ nome em `font-semibold` herdando 13px da tabela — ConexoesPage.tsx:132 | Severidade: P2
- [CONEX-029] Fixe instância e telefone em JetBrains Mono 12px/500 com `tabular-nums` | Atual: `code.tabular-nums.text-xs.font-mono` com stack Tailwind, não JetBrains nomeado — ConexoesPage.tsx:141 | Severidade: P1
- [CONEX-030] Substitua a classe Tailwind `font-mono` dos inputs de instância/telefone pela var `--font-mono` (JetBrains Mono) | Atual: input de instância com `font-mono` Tailwind — NovaConexaoSheet.tsx:96 | Severidade: P1
- [CONEX-031] Mantenha `tabular-nums` em instância e telefone de Conexões em qualquer refatoração | Atual: ✓ instância com `tabular-nums` — ConexoesPage.tsx:141 | Severidade: P1
- [CONEX-032] Aplique `tabular-nums` a todo número visível (total, hora, contadores, badges) em toda a base | Atual: hora da conversa crua sem tabular — inbox.css:186-192 | Severidade: P1
- [CONEX-033] Formate todo contador com `Intl.NumberFormat('pt-BR')` e proíba interpolação crua `{n} / {max}` | Atual: contador de caracteres cru interpolado — InboxPage.tsx:841 | Severidade: P1
- [CONEX-034] Use o único `formatDate` com `Intl.DateTimeFormat('pt-BR')` para toda data/hora e elimine `toLocaleString` divergente | Atual: `formatDate` único já usado em datas de campanha — CampaignsPage.tsx:515 | Severidade: P2
- [CONEX-035] Centralize hora em um único helper `formatTime` e remova a duplicação por tela | Atual: `toLocaleTimeString('pt-BR')` duplicado em duas telas — InboxPage.tsx:59-61 | Severidade: P2
- [CONEX-036] Mantenha `formatPhone` manual único para telefone formatado ou `—` quando nulo | Atual: ✓ `formatPhone` com fallback `—` aplicado ao telefone — ConexoesPage.tsx:158 | Severidade: P2
- [CONEX-037] Mantenha cabeçalhos de tabela em 11px/700 uppercase com tracking de 0.05em | Atual: ✓ `th` em 11px/700 uppercase ls0.05em — table.css:99-104 | Severidade: P2
- [CONEX-038] Mantenha labels de campo em 11px/600 | Atual: ✓ `.field` em 11px/600 — styles.css:108 | Severidade: P2
- [CONEX-039] Eleve o parágrafo de `.panel-header` global para 11px/lh1.45, sem depender de override por tela | Atual: `.panel-header p` global em 10px contra 11px em Campanhas — styles.css:136 | Severidade: P1
- [CONEX-040] Eleve o parágrafo de `.section-heading` para 11px/lh1.45 | Atual: `p` de `.section-heading` em 10px — styles.css:288 | Severidade: P1
- [CONEX-041] Elimine a duplicação de `.section-heading`/`.drawer-section` entre global e Campanhas, com um único gap de 12px | Atual: regra duplicada com gap divergente 10px vs 12px — campaigns.css:50-53 | Severidade: P2
- [CONEX-042] Fixe o título do Sheet em 18px/700/lh1.3/ls-0.01em, acima dos 16px/800 do drawer legado | Atual: título do Sheet em 18px/600 Tailwind — Sheet.tsx:173 | Severidade: P1

## 3 Layout / Espaço

- [CONEX-043] Mantenha `.page-content` com padding de 14px 18px 18px no desktop e 10px 12px 12px até 900px | Atual: ✓ padding desktop e mobile definidos — styles.css:83 | Severidade: P2
- [CONEX-044] Mantenha `.conexoes-page` em grid com gap de 12px e `min-width: 0` | Atual: ✓ grid gap12/min-width 0 — conexoes.css:6-10 | Severidade: P2
- [CONEX-045] Fixe `.conexoes-panel` em padding de 18px e raio de 16px como padrão de painel das telas operacionais | Atual: painel de Conexões em 18px/raio 16px contra 14px/raio 10px global — conexoes.css:12-18 | Severidade: P2
- [CONEX-046] Garanta `min-width: 0` + ellipsis em nome, instância e telefone da tabela, com nome completo no `title` | Atual: células com nowrap/ellipsis genérico — table.css:197-203 | Severidade: P1
- [CONEX-047] Mantenha `.page-toolbar` em flex space-between com `min-height` de 28px | Atual: ✓ toolbar usada pela página de Conexões — ConexoesPage.tsx:200 | Severidade: P2
- [CONEX-048] Mantenha o ritmo de formulário em gap vertical de 20px entre campos e gap de 5px dentro de `.field` | Atual: ✓ `form.space-y-5` nos dois sheets de conexão — NovaConexaoSheet.tsx:71 | Severidade: P2
- [CONEX-049] Mantenha Sheet desktop à direita em `100vh` com larguras `sm/md/lg/full` e mobile como bottom-sheet com snaps de 40/70/100vh | Atual: ✓ modos desktop e mobile definidos no componente — Sheet.tsx:161-169 | Severidade: P1
- [CONEX-050] Dê ao handle do Sheet área de toque mínima de 44px de altura, mantendo o traço visual de 48×6px | Atual: handle `w-12 h-1.5` sem área de toque ampliada — Sheet.tsx:185 | Severidade: P1
- [CONEX-051] Mantenha o rodapé do Sheet com padding `12px 16px calc(12px + env(safe-area-inset-bottom))` | Atual: ✓ safe-area no `.sheet-footer` — styles.css:531 | Severidade: P1
- [CONEX-052] Aplique `env(safe-area-inset-bottom)` a toda superfície fixa inferior, não só ao rodapé do Sheet | Atual: safe-area só no rodapé do Sheet e no composer mobile — inbox.css:803 | Severidade: P1
- [CONEX-053] Unifique o breakpoint mobile em 900px para CSS e JS do Sheet pela mesma constante | Atual: Sheet vira bottom-sheet via JS em `innerWidth <= 900` — Sheet.tsx:44 | Severidade: P1
- [CONEX-054] Mantenha tabela virando cartões até 900px com a ação primária da linha sempre visível | Atual: ✓ DataTable vira cartões no mobile — table.css:597-759 | Severidade: P2
- [CONEX-055] Defina um único scroll container por tela (página, Sheet ou lista) com `overscroll-behavior: contain` | Atual: scroll em `.page-content`, corpo do Sheet e lista de chats — Sheet.tsx:198 | Severidade: P2
- [CONEX-056] Mantenha o skeleton de Conexões com largura máxima de 360px para não saltar o layout no carregamento | Atual: ✓ skeleton com max-width de 360px — conexoes.css:98-101 | Severidade: P2
- [CONEX-057] Use glifo de 16px na ação primária da toolbar (plus) dentro de botão de 30px de altura | Atual: ícone plus em 14px na toolbar — ConexoesPage.tsx:212 | Severidade: P2
- [CONEX-058] Troque a largura fixa de 240px do campo de busca por `flex: 1` com mínimo de 200px e máximo de 420px | Atual: `.search-field input` com largura fixa de 240px — styles.css:117-120 | Severidade: P2
- [CONEX-059] Garanta alvos de toque mínimos de 44px de altura em botões e linhas até 900px | Atual: `.button` global com `min-height` de 30px — styles.css:87 | Severidade: P1
- [CONEX-060] Mantenha a bolha/lista com `overflow-wrap: anywhere` e `min-width: 0` para textos longos sem quebrar o layout | Atual: ✓ nome de campanha com `overflow-wrap:anywhere` — campaigns.css:28 | Severidade: P2

## 4 Estados visuais

- [CONEX-061] Mantenha o primário como texto `#FFFFFF` sobre `--ink-950: #111315` (contraste 18.4:1) em repouso | Atual: ✓ primário ink-950 com texto branco — styles.css:90-91 | Severidade: P1
- [CONEX-062] Substitua o hover do primário por fundo `--ink-900` transitado em 150ms, sem `filter: brightness` | Atual: hover primário com `filter: brightness(1.25)` — styles.css:90-91 | Severidade: P1
- [CONEX-063] Dê a `.button` regra própria de `:focus-visible` com outline de 3px `rgba(250,84,28,0.35)` e offset de 2px | Atual: `.button` sem regra de foco própria — styles.css:87-112 | Severidade: P0
- [CONEX-064] Mantenha `:active:not(:disabled)` com `scale(0.98)` em transform | Atual: ✓ press com scale 0.98 — styles.css:88 | Severidade: P2
- [CONEX-065] Tire `opacity` do disabled: use texto `--ink-500: #6B7280` sobre `--bg-subtle: #F2F4F7` e explique o motivo inline | Atual: `:disabled` com opacity 0.55 sobre a cor normal — styles.css:95 | Severidade: P0
- [CONEX-066] Mantenha `cursor: not-allowed` global em `button:disabled` | Atual: ✓ cursor not-allowed global — styles.css:40 | Severidade: P2
- [CONEX-067] Fixe o status conectado em texto `#05603A` sobre `#E6F7EE` em 11px/700 (AA para texto pequeno) | Atual: texto `--success #0F8A4F` em 9px sobre `--success-100` — conexoes.css:60-65 | Severidade: P0
- [CONEX-068] Mantenha o status desconectado em texto `#374151` sobre `#F2F4F7` com borda `--border` | Atual: ✓ par ink-700/subtle/border no status desconectado — conexoes.css:60-82 | Severidade: P2
- [CONEX-069] Fixe o status erro em texto `#B3261E` sobre `#FBE7E6` em 11px/700, via tokens `--danger*` | Atual: par erro em 9px via `.conex-status` — conexoes.css:74-76 | Severidade: P1
- [CONEX-070] Fixe o status conectando em texto `#8A4503` sobre `#FEF3E2` em 11px/700, garantindo 4.5:1 | Atual: `--warning` em 9px sobre `--warning-100` — conexoes.css:79-82 | Severidade: P0
- [CONEX-071] Dê ao dot do status 8px com `background: currentColor` e `aria-hidden`, nunca cor como única portadora | Atual: dot de 6px sem background próprio, herdando a cor — conexoes.css:54-59 | Severidade: P2
- [CONEX-072] Mantenha o selo de tipo WhatsApp como elemento estático não clicável, sem hover | Atual: ✓ tipo como span estático sem hover — conexoes.css:86-96 | Severidade: P2
- [CONEX-073] Mantenha o secundário em texto `--ink-950` sobre `#FFFFFF` com borda `--border-strong` e hover em `--bg-sidebar` | Atual: ✓ secundário definido com hover em bg-sidebar — styles.css:92-93 | Severidade: P2
- [CONEX-074] Tokenize o hover do quiet como `--bg-hover: #E8EBF0` | Atual: hover quiet com hex literal `#e8ebf0` — styles.css:94-95 | Severidade: P2
- [CONEX-075] Mantenha o foco de `.text-input` com outline 0, fundo `#FFFFFF`, borda `--orange-500` e ring soft de 0.14 | Atual: ✓ foco do input com borda laranja + ring — styles.css:105-106 | Severidade: P1
- [CONEX-076] Crie o estado de erro de campo com borda `#B3261E`, ring `rgba(179,38,30,0.14)` e texto de erro em 11px/600 `#B3261E` | Atual: sem estado de erro visual e `.field-error` indefinida — styles.css:105-107 | Severidade: P0
- [CONEX-077] Mantenha input desabilitado em texto `--ink-500` sobre `--bg-subtle`, sempre com motivo visível no hint | Atual: ✓ disabled do input em ink-500/subtle — styles.css:107 | Severidade: P2
- [CONEX-078] Dê ao `select` de `.select-field` o mesmo `:focus` de borda + ring soft do `.text-input` | Atual: select sem regra `:focus` própria — styles.css:114 | Severidade: P1
- [CONEX-079] Mantenha a ação danger da DataTable em texto `--orange-600` sobre `--orange-100` com hover em `--orange-200`, nunca executando sozinha | Atual: variante `--danger` definida na DataTable — table.css:330-391 | Severidade: P1
- [CONEX-080] Corrija a cor da ação quiet da DataTable para `#374151` via token definido, sem var inválida | Atual: `--quiet` usa `var(--ink-600)` indefinida — table.css:370 | Severidade: P0
- [CONEX-081] Padronize loading de botão em spinner de 12px + label com `…`, nunca só troca de label | Atual: ✓ spinner de 12px com spin de 700ms no CSS global — styles.css:101-104 | Severidade: P1
- [CONEX-082] Mantenha linha selecionada em `--orange-100`, hover em `--bg-subtle` e foco com ring inset laranja | Atual: ✓ estados de linha hover/selected/focused definidos — table.css:163-194 | Severidade: P2

## 5 Copy

- [CONEX-083] Mantenha o título da página como `Conexões WhatsApp`, específico e sem redundância | Atual: ✓ `h2` "Conexões WhatsApp" — ConexoesPage.tsx:202 | Severidade: P2
- [CONEX-084] Reescreva o subtítulo em voz ativa de 2ª pessoa: `Envie e receba mensagens do WhatsApp em um só lugar.` | Atual: fragmento "WhatsApp via Baileygate." — ConexoesPage.tsx:203 | Severidade: P2
- [CONEX-085] Mantenha o CTA da toolbar como `Nova conexão` (verbo + objeto) | Atual: ✓ botão "Nova conexão" com ícone plus — ConexoesPage.tsx:212-213 | Severidade: P2
- [CONEX-086] Reescreva o empty state sem `você`: título `Nenhuma conexão ainda`, descrição ensinando o próximo passo e CTA `Criar conexão` | Atual: "Você ainda não tem conexões" com CTA presente — ConexoesPage.tsx:254-259 | Severidade: P1
- [CONEX-087] Mantenha o erro de carregamento com causa interpolada + CTA `Tentar novamente` | Atual: ✓ strong "Erro ao carregar conexões" + erro + retry — ConexoesPage.tsx:222-228 | Severidade: P1
- [CONEX-088] Nomeie o objeto no undo: `Conexão {nome} removida.` + botão `Desfazer` | Atual: ✓ "Conexão removida." + nome + "Desfazer" — ConexoesPage.tsx:235-241 | Severidade: P1
- [CONEX-089] Use `…` (U+2026) em todo label busy e proíba três pontos ASCII em botões | Atual: ✓ "Criando…" já correto na Nova conexão — NovaConexaoSheet.tsx:66 | Severidade: P1
- [CONEX-090] Mantenha placeholders como exemplo com prefixo `Ex:` seguido de casos reais do campo | Atual: ✓ "Ex: Comercial, Suporte, Vendas" — NovaConexaoSheet.tsx:82 | Severidade: P2
- [CONEX-091] Reescreva o hint da instância como instrução: `Use apenas letras, números, _ ou -.` | Atual: fragmento "Apenas letras, números, _ ou -" — NovaConexaoSheet.tsx:107 | Severidade: P2
- [CONEX-092] Reescreva cada validação com causa + correção em imperativo (`Informe um nome com até 120 caracteres.`) | Atual: mensagens curtas sem próximo passo — NovaConexaoSheet.tsx:23-27 | Severidade: P1
- [CONEX-093] Proíba submitError genérico: mostre a causa real + `Tente novamente.` em toda falha de criação | Atual: catch ignora a causa e usa texto hardcoded — NovaConexaoSheet.tsx:46 | Severidade: P0
- [CONEX-094] Proíba submitError genérico na edição: mostre a causa real + próximo passo | Atual: "Não foi possível salvar as alterações. Tente novamente." sem causa — EditarConexaoSheet.tsx:83 | Severidade: P0
- [CONEX-095] Mantenha os rótulos de status em pt-BR consistentes: `Conectado`, `Desconectado`, `Erro`, `Conectando`, `Desconhecido` | Atual: ✓ mapa de status labels da página — ConexoesPage.tsx:27-38 | Severidade: P2
- [CONEX-096] Mantenha a ordem das colunas por tarefa: `Nome`, `Instância`, `Tipo`, `Telefone`, `Status` | Atual: ✓ colunas nessa ordem — ConexoesPage.tsx:129-162 | Severidade: P2
- [CONEX-097] Nunca exiba `ownerId` cru: resolva sempre para nome legível (`Você`, `Membro do time`) ou o nome do dono | Atual: célula expõe `ownerId` cru como fallback — ConexoesPage.tsx:132-133 | Severidade: P1
- [CONEX-098] Mantenha ações de linha com verbo + objeto explícitos (`Editar conexão`, `Sincronizar número do WhatsApp`, `Remover conexão`) | Atual: ✓ ações de linha com labels completos — ConexoesPage.tsx:173-195 | Severidade: P1
- [CONEX-099] Troque o vago `em instantes` por prazo acionável no erro de sincronização da lista | Atual: "Tente novamente em instantes." — ConexoesPage.tsx:114 | Severidade: P2
- [CONEX-100] Padronize títulos de Sheet em sentence case (`Nova conexão`, `Editar conexão`) em toda a base | Atual: ✓ títulos de conexão em sentence case — NovaConexaoSheet.tsx:56 | Severidade: P2
- [CONEX-101] Mantenha cada seção do Editar com `h3` + parágrafo ensinando o que fazer ali | Atual: ✓ seções Identificação/Cor/Sincronização com descrições — EditarConexaoSheet.tsx:134-137 | Severidade: P2
- [CONEX-102] Troque `Não disponível` por `Número ainda não sincronizado` com o botão de sincronizar visível logo abaixo | Atual: telefone readonly com valor ou "Não disponível" — EditarConexaoSheet.tsx:221 | Severidade: P1
- [CONEX-103] Mantenha os dois resultados de sync explicando causa e ausência de alteração quando o número não veio | Atual: ✓ "O WhatsApp não retornou o número ainda. Nenhuma alteração foi feita…" — EditarConexaoSheet.tsx:109 | Severidade: P1
- [CONEX-104] Mantenha rodapés com verbo + objeto (`Criar conexão`, `Salvar alterações`, `Cancelar`) e proíba `Continuar`/`OK` genéricos | Atual: ✓ "Salvar alterações" na edição — EditarConexaoSheet.tsx:126 | Severidade: P1

## 6 Interação / Forms

- [CONEX-105] Nunca trave o submit por erros já visíveis: ao corrigir o campo, limpe o erro no `onChange` e reabilite o botão | Atual: botão fica disabled com erros e `onChange` não limpa `errors`, travando após o 1º erro — NovaConexaoSheet.tsx:65 | Severidade: P0
- [CONEX-106] Aplique a mesma regra ao Salvar do Editar: limpe o erro do campo ao digitar e habilite quando houver mudança válida | Atual: Salvar preso por `errors>0` sem limpeza no `onChange` — EditarConexaoSheet.tsx:125 | Severidade: P0
- [CONEX-107] No submit inválido, mova o foco para o primeiro campo com erro e role o Sheet até ele | Atual: validação só no submit e nenhum `.focus()` em Nova/Editar — NovaConexaoSheet.tsx:34 | Severidade: P0
- [CONEX-108] Mantenha `aria-invalid` + `aria-describedby` condicional + erro associado em todo campo validado | Atual: ✓ padrão de aria nos campos da Nova conexão — NovaConexaoSheet.tsx:85-88 | Severidade: P1
- [CONEX-109] Defina `.field-label` (11px/600 `--ink-950`) e `.field-error` (11px/600 `#B3261E`) no CSS global | Atual: classes usadas sem nenhuma regra — NovaConexaoSheet.tsx:88 | Severidade: P1
- [CONEX-110] Declare `name`, `autocomplete="off"`, `inputMode` e `spellCheck={false}` nos inputs de nome/instância (mono sem corretor) | Atual: nenhum controle declara autocomplete/inputMode/spellCheck — NovaConexaoSheet.tsx:91-105 | Severidade: P1
- [CONEX-111] Declare `required` + `aria-required="true"` em nome e instância, espelhando a validação manual | Atual: obrigatoriedade só na validação manual, sem `required` — NovaConexaoSheet.tsx:23-27 | Severidade: P1
- [CONEX-112] Mantenha `maxLength` de 120 (nome) e 80 (instância) coerente com a validação e o hint | Atual: ✓ maxLength 120/80 nos inputs — NovaConexaoSheet.tsx:73-105 | Severidade: P2
- [CONEX-113] Mantenha `label htmlFor` coincidente com o `id` de todo input dos dois sheets | Atual: ✓ ids e labels coincidentes nos formulários — EditarConexaoSheet.tsx:140-173 | Severidade: P1
- [CONEX-114] Dê label associado `Telefone do WhatsApp` ao campo readonly de telefone, nunca só o título da seção | Atual: telefone readonly sem `<label>` — EditarConexaoSheet.tsx:217-224 | Severidade: P1
- [CONEX-115] Mantenha o radiogroup de cor com alvo de toque de 44px e anel de foco visível no swatch via `:focus-visible` do radio | Atual: radio sr-only dentro de label clicável — EditarConexaoSheet.tsx:189-205 | Severidade: P1
- [CONEX-116] Mantenha o nome acessível de cada preset de cor (`Azul`, `Vermelho`, `Verde`, `Azul Claro`, `Roxo`, `Âmbar`) | Atual: ✓ presets nomeados em pt-BR — EditarConexaoSheet.tsx:9-14 | Severidade: P2
- [CONEX-117] Durante o submit, desabilite inputs e Cancelar, com spinner + label busy visíveis no botão | Atual: busy desabilita tudo mas sem spinner, só troca de label — NovaConexaoSheet.tsx:35-48 | Severidade: P1
- [CONEX-118] Intercepte o fechamento com alterações não salvas (overlay, Esc, X ou Cancelar) com confirmação nomeando o objeto | Atual: nenhum guard de unsaved-changes; fechar descarta o formulário — Sheet.tsx:93-96 | Severidade: P0
- [CONEX-119] Faça `hasChanges()` bloquear o fechamento sujo na Editar, não apenas desabilitar o Salvar | Atual: `hasChanges()` só desabilita Salvar e não intercepta fechar — EditarConexaoSheet.tsx:64-67 | Severidade: P0
- [CONEX-120] Nunca descarte edição pelo Cancelar sem confirmar quando houve digitação nos campos | Atual: Cancelar presente sem qualquer confirmação de descarte — EditarConexaoSheet.tsx:123 | Severidade: P1
- [CONEX-121] Mantenha Sincronizar independente de Salvar: sincronizar não pode desabilitar nem salvar a identificação | Atual: sync separado com busy próprio — EditarConexaoSheet.tsx:230 | Severidade: P2
- [CONEX-122] Não peça cor na Nova conexão: crie só com nome + instância e aplique o preset padrão por token | Atual: Nova pede só nome e instância — NovaConexaoSheet.tsx:74-92 | Severidade: P2
- [CONEX-123] Fixe o gabarito de campo: label 11px/600, input `min-height` 34px, hint e erro em 11px | Atual: gabarito montado de peças globais sem erro estilizado — styles.css:105-109 | Severidade: P1
- [CONEX-124] Use `role="alert"` no erro de campo só no submit; em digitação, apenas `aria-describedby` persistente | Atual: `<p role=alert>` por campo em Nova/Editar — NovaConexaoSheet.tsx:88 | Severidade: P1
- [CONEX-125] Mantenha Cancelar desabilitado durante o submit em andamento para evitar corrida com a requisição | Atual: ✓ cancelar/inputs desabilitados em busy — NovaConexaoSheet.tsx:62-66 | Severidade: P2
- [CONEX-126] Normalize a instância no `onChange` com trim de espaços nas bordas antes de validar | Atual: validação rejeita qualquer caractere fora do padrão — NovaConexaoSheet.tsx:27 | Severidade: P2
- [CONEX-127] Ao abrir Sheet de formulário, foque o primeiro campo editável em vez do painel | Atual: foco inicial no painel com `tabIndex=-1` via rAF — Sheet.tsx:60-63 | Severidade: P1
- [CONEX-128] Mantenha a restauração de foco ao elemento disparador (`triggerId`/`previousActiveElement`) ao fechar o Sheet | Atual: ✓ foco restaurado no fechamento — Sheet.tsx:68-76 | Severidade: P1

## 7 Motion

- [CONEX-129] Fixe durações em tokens `--motion-fast: 150ms` e `--motion-base: 200ms`, dentro da faixa causal de 150–250ms | Atual: motion de 150–250ms declarado no DESIGN.md — DESIGN.md:114 | Severidade: P1
- [CONEX-130] Anime só `transform` e `opacity`: troque a animação de `height` do painel do Sheet por `transform` entre snaps | Atual: painel anima `height`, propriedade de layout, entre snaps — Sheet.tsx:169 | Severidade: P0
- [CONEX-131] Mantenha a entrada do overlay do Sheet em `opacity` 200ms com `--ease-out-expo` | Atual: ✓ overlay com opacity 200ms inline — Sheet.tsx:152 | Severidade: P2
- [CONEX-132] Sincronize a duração JS de saída do Sheet com o CSS em 200ms (0 com reduced-motion) | Atual: ✓ saída JS de 200ms ou 0 com reduced — Sheet.tsx:68-74 | Severidade: P1
- [CONEX-133] Assine mudanças de `prefers-reduced-motion` com listener, sem ler `matchMedia` uma vez por render | Atual: `matchMedia` lido por render sem listener — Sheet.tsx:41 | Severidade: P1
- [CONEX-134] Mantenha o kill-switch global de reduced-motion zerando durações e desligando `scroll-behavior` suave | Atual: ✓ regra global com `0.01ms !important` — styles.css:534-536 | Severidade: P2
- [CONEX-135] Migre o easing `snappy` de hover/press para `--ease-out-expo` em 150ms, mantendo o `scale(0.98)` de press | Atual: `.button` transitando em 140ms com `--ease-snappy` — styles.css:87 | Severidade: P2
- [CONEX-136] Declare easing explícito de 150ms com `--ease-out-expo` nas transições de foco de input (borda/ring/fundo) | Atual: transição de 150ms sem easing declarado — styles.css:105 | Severidade: P2
- [CONEX-137] Proíba `transition: all`; toda transição nomeia as propriedades exatas | Atual: ✓ transições nomeiam propriedades (filter/background/transform) — styles.css:87 | Severidade: P1
- [CONEX-138] Mantenha o spinner como única animação linear em loop, em 700ms | Atual: ✓ `spin 700ms linear infinite` — styles.css:101-104 | Severidade: P2
- [CONEX-139] Mantenha o limiar de snap por gesto do Sheet em ±60px, encerrando o arraste ao trocar de snap | Atual: ✓ limiar de ±60px no gesto — Sheet.tsx:121-131 | Severidade: P2
- [CONEX-140] Nunca anime o outline de foco: `:focus-visible` aparece instantaneamente, sem transição | Atual: ✓ foco global por outline sem animação própria — styles.css:43 | Severidade: P1
- [CONEX-141] Mantenha animações curtas de painel/seleção em 140–160ms com `--ease-out-expo` | Atual: ✓ `datatable-panel-in` 140ms ease-out-expo — table.css:418-424 | Severidade: P2
- [CONEX-142] Padronize hovers de chat/chip/botão em 150ms ease-out-expo sobre cor/fundo, sem mover layout | Atual: hover de chat em 140ms snappy — inbox.css:102 | Severidade: P2

## 8 A11y / ARIA

- [CONEX-143] Mantenha o foco visível global de 3px em tudo que é interativo, desktop e mobile, sem exceção | Atual: ✓ `:focus-visible` global com outline laranja offset 2 — styles.css:43 | Severidade: P0
- [CONEX-144] Restaure foco visível onde hoje há `outline: none` sem reposição: containers roláveis, dropzone e selects | Atual: `outline:none` sem reposição local em `.inbox-messages[role=log]` — inbox.css:385-387 | Severidade: P1
- [CONEX-145] Mantenha ícone sem label como decorativo (`aria-hidden`) e ícone informativo como `role="img"` com label | Atual: ✓ comportamento definido no componente Icon — Icon.tsx:20-23 | Severidade: P2
- [CONEX-146] Exija `aria-label` com verbo + nome do objeto em toda ação só-ícone (`Editar {nome}`, `Remover {nome}`) | Atual: label textual da ação sempre `display:none`, só ícone visível — table.css:384-386 | Severidade: P1
- [CONEX-147] Mantenha a hierarquia `h2` página → `h2` diálogo do Sheet → `h3` de seção, sem pular níveis | Atual: ✓ h2 de página, do Sheet e h3 de seção presentes — EditarConexaoSheet.tsx:135-212 | Severidade: P1
- [CONEX-148] Mantenha landmarks nomeados: `aria-label` na seção da página e na lista de conexões | Atual: ✓ `aria-label="Conexões WhatsApp"` na section — ConexoesPage.tsx:200 | Severidade: P2
- [CONEX-149] Anuncie loading de Conexões com `role="status"` sr-only (`Carregando conexões…`) e skeleton com `aria-hidden` | Atual: loading só com `aria-label`, sem texto visível nem status — ConexoesPage.tsx:246 | Severidade: P1
- [CONEX-150] Gere o id do título do Sheet com `useId()` para nunca duplicar `sheet-title` no DOM | Atual: id estático `sheet-title` em todo Sheet montado — Sheet.tsx:160 | Severidade: P0
- [CONEX-151] Mantenha todo Sheet como `role="dialog"` + `aria-modal="true"` + `aria-labelledby` para o título único | Atual: ✓ atributos de diálogo no painel — Sheet.tsx:158-160 | Severidade: P1
- [CONEX-152] Mantenha o focus-trap por Tab com lista de focáveis dentro do Sheet aberto | Atual: ✓ trap manual com `querySelectorAll` de focáveis — Sheet.tsx:93-117 | Severidade: P1
- [CONEX-153] Garanta alvos interativos de no mínimo 40×40px no toque e 24×24px no desktop | Atual: `.icon-button` em 30px quadrados — styles.css:98-99 | Severidade: P1
- [CONEX-154] Use `--ink-700: #374151` (não `--ink-500`) para todo texto menor que 12px sobre superfícies claras | Atual: subtítulo em 11px `--ink-500` — conexoes.css:17-22 | Severidade: P1
- [CONEX-155] Nunca codifique status só por cor: todo status carrega rótulo textual junto do dot | Atual: ✓ status com dot + texto sempre juntos — conexoes.css:54-82 | Severidade: P1
- [CONEX-156] Mantenha avatares de iniciais decorativos com `aria-hidden`, sem repetir o nome já exposto ao leitor de tela | Atual: ✓ avatar com `aria-hidden` na lista — UnifiedConversationList.tsx:80 | Severidade: P2
- [CONEX-157] Remova atributos inválidos de âncora (`type` em `<Link>`) em toda a base, mantendo semântica de link | Atual: `<Link>` repassando `type="button"` ao `<a>` — InboxPage.tsx:515 | Severidade: P2
- [CONEX-158] Prefixe ids de formulário com escopo (`conexao-name`, `conexao-instance`) ou use `useId()` por instância | Atual: ids genéricos `name`/`instance` reutilizáveis e colidíveis — NovaConexaoSheet.tsx:73-106 | Severidade: P1
- [CONEX-159] Mantenha um único nome acessível por preset de cor, sem duplicar o rótulo visível no radio | Atual: ✓ radiogroup com `aria-label` e radios com label próprio — EditarConexaoSheet.tsx:184-201 | Severidade: P2
- [CONEX-160] Nunca roube o foco ao mostrar banners de erro/undo: anuncie com `role="alert"` mantendo o foco onde está | Atual: ✓ erro e undo de Conexões como `role="alert"` inline — ConexoesPage.tsx:219-232 | Severidade: P2

## 12 Destrutivo / Seguro

- [CONEX-161] Exija confirmação em Sheet nomeando o objeto (`Remover {nome}?`) antes de qualquer `DELETE` de conexão | Atual: ação danger executa DELETE imediato sem confirmação — ConexoesPage.tsx:83-91 | Severidade: P0
- [CONEX-162] Faça o Desfazer restaurar 100% do objeto removido (id, cor, telefone, status, dono) por restore/soft-delete no servidor | Atual: undo faz POST só com `{name, instance}`, criando nova conexão com novo id — ConexoesPage.tsx:96-99 | Severidade: P0
- [CONEX-163] Proíba o rótulo `Desfazer` enquanto a restauração não for idêntica; use `Recriar conexão` até o restore real existir | Atual: botão rotulado "Desfazer" sem restaurar o objeto original — ConexoesPage.tsx:235-241 | Severidade: P0
- [CONEX-164] Estenda a janela do undo para 10s com cleanup do timer no unmount e em remoção sucessiva | Atual: undo some em 5000ms sem cleanup do timer — ConexoesPage.tsx:88 | Severidade: P1
- [CONEX-165] Suporte empilhamento de undos: cada remoção guarda seu banner até expirar, sem sobrescrever a anterior | Atual: estado único `undoConnection` para o último removido — ConexoesPage.tsx:56 | Severidade: P1
- [CONEX-166] Mantenha Sincronizar sem confirmação (ação idempotente e não destrutiva), com estado busy e feedback de sucesso/erro | Atual: ✓ sync imediato atualizando telefone/status locais — ConexoesPage.tsx:108-123 | Severidade: P2
- [CONEX-167] Só propague status novo no sync do Editar quando um telefone voltar; sem número, mantenha status e avise | Atual: sync propaga status mesmo no caminho "não retornou" — EditarConexaoSheet.tsx:110 | Severidade: P1
- [CONEX-168] Aplique a regra de confirmação a todo descarte sem salvar em Sheets da base, nomeando o objeto descartado | Atual: cancelar edição descarta alterações sem confirmar — CampaignsPage.tsx:1098-1191 | Severidade: P1
- [CONEX-169] Proíba `confirm()` nativo do navegador em qualquer fluxo; confirmação destrutiva é sempre Sheet | Atual: nenhuma ação usa `confirm()`; destrutiva atual executa direto — ConexoesPage.tsx:83-91 | Severidade: P1
- [CONEX-170] Faça toda variante danger abrir confirmação, nunca executar na primeira ativação | Atual: "Remover conexão" variant danger dispara a remoção imediata — ConexoesPage.tsx:173-195 | Severidade: P0
- [CONEX-171] Se o restore do undo falhar, mostre erro nomeando a conexão + ação `Tentar novamente`, sem perder o undo | Atual: undo só tem caminho de sucesso com prepend na lista — ConexoesPage.tsx:96-102 | Severidade: P1
- [CONEX-172] Mantenha o anúncio da remoção como `role="alert"` com o nome do objeto e a ação de desfazer no mesmo banner | Atual: ✓ undo anunciado com nome + botão Desfazer — ConexoesPage.tsx:232-241 | Severidade: P1

## 13 Pareamento WhatsApp (passo 2 da jornada Criar -> Parear)

- [PAIR-001] Force fundo branco do QR via token `--qr-bg` (#fff) na moldura, mesmo com o SO em modo escuro | Atual: ✓ `.parear-qr-frame` usa `var(--qr-bg)` — conexoes.css (parear) | Severidade: P0
- [PAIR-002] Enquadre o QR com cantos do trilho-rail (3px laranja `--signature-rail-width`/orange-500) + borda nítida, sem glow/sombra colorida | Atual: ✓ `.parear-corner-*` 3px `--orange-500` — conexoes.css | Severidade: P1
- [PAIR-003] Mostre o stepper Criar -> Parear com o passo ativo em rail laranja e o concluído com check, mantendo o contexto pós-201 | Atual: ✓ `.parear-stepper` nos dois Sheets da jornada | Severidade: P1
- [PAIR-004] Ao expirar, esmaecer o QR (não sumir) com overlay "Expirou" + ação evidente "Gerar novo QR" que só repete o pedido do QR | Atual: superseded por PAIR-009/010 (refresh silencioso por versão; overlay só se o teto estourar sem versão nova) | Severidade: P0
- [PAIR-009] Countdown honesto: o WhatsApp rotaciona o QR a cada ~20s (real varia). Proibido número fixo de 60s dessincronizado. O backend expõe `version` (hash do QR) + `rotatedAt` (1ª observação); a UI mostra "Atualiza sozinho em mm:ss" ancorado em rotatedAt+tetos de frescor (25s) e troca o QR quando `version` muda — sem versão observada, só "atualiza sozinho", sem número. Nunca exibir QR já substituído como se valesse. | Atual: ✓ `PairingQrDto.version/rotatedAt` (contracts) + `qrVersion()` no adaptador + refresh silencioso no Sheet | Severidade: P0
- [PAIR-010] Retry automático em camadas: transitório (`retryable`: 409 sem QR, 5xx, timeout/rede) NÃO vira banner na 1ª falha — estado "Tentando novamente… n/3", backoff 1s→2s→4s, teto ~40s. Só esgotado aparece "Tentar de novo" (reinicia o ciclo, sem recriar instância). Credencial/escopo/instância = erro imediato. Dedupe backend: pedidos simultâneos ao mesmo QR = 1 chamada ao gate. SSE do gate não usado: frame `session.qr` sem filtro por instância no servidor + streams longas em host sem RAM; polling com dedupe entrega a latência equivalente. | Atual: ✓ `retryable` no contrato/adaptador + `pairingQrInflight` no CampaignsService + `scheduleRetry` no Sheet | Severidade: P0
- [PAIR-011] Primeira resposta rápida: abrir Parear nunca fica em branco até 20s — skeleton "Preparando seu QR…" dentro da moldura (--qr-bg), stepper visível, `aria-busy` no painel; o retry de PAIR-010 cobre a demora do gate. | Atual: ✓ `.parear-qr-skeleton` + `aria-busy` no wrapper de foco | Severidade: P1
- [PAIR-012] Sucesso automágico sem roubar foco: check desenhado, ~1,2s de celebração, Sheet fecha sozinho e a lista mostra pill Conectado + banner "WhatsApp conectado". Com foco dentro do Sheet (digitando), NÃO fecha: adia até o foco sair; "Começar a usar" segue manual-equivalente. | Atual: ✓ auto-close com guarda de foco + banner em ConexoesPage (`connectedNames`) | Severidade: P0
- [PAIR-013] Código com um clique a menos: telefone da conexão (sync) ou último usado nesta conexão (localStorage `parear-phone:<id>`, sem segredo) pré-preenche o campo com máscara BR; com telefone válido conhecido, a aba Código já abre com o código gerado — usuário só confere e digita. | Atual: ✓ `knownPairingPhone()` + efeito auto-code no Sheet | Severidade: P1
- [PAIR-014] Reduced-motion: troca de QR instantânea (key por versão, sem animação de entrada), sem pulsação — regras locais existentes cobrem dot/check/skeleton. | Atual: ✓ bloco reduced-motion em conexoes.css | Severidade: P1
- [PAIR-005] Pulsar só o ponto de "Aguardando QR"/status ao vivo, e desligar pulso e desenho do check sob `prefers-reduced-motion` | Atual: ✓ bloco local reduced-motion desliga `parearPulse`/draw | Severidade: P1
- [PAIR-006] Nunca chamar o fornecedor de WhatsApp pelo nome no passo de pareamento; copy sentence-case com instrução de 1 linha | Atual: ✓ "Escaneie com o WhatsApp do número que vai atender." — ParearConexaoSheet.tsx | Severidade: P2
- [PAIR-007] Exibir código de pareamento grande em mono agrupado com copiar em 1 clique e confirmação "Copiado" + check | Atual: ✓ `.parear-code-value` 28px mono + estado copied | Severidade: P1
- [PAIR-008] Manter a ação primária "Parear" (botão texto) evidente na linha desconectada, não só ícone na lista de ações | Atual: ✓ botão texto primário na célula de status, oculto quando connected — ConexoesPage.tsx | Severidade: P1
