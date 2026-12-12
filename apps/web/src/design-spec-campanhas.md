# Spec world-class — Campanhas

Princípio: o wizard nunca trava sem dizer, inline e em texto visível, exatamente o que falta para avançar.
Princípio: status, bloqueio e progresso nunca dependem só de cor, ícone ou `title=` — sempre texto + forma + cor.
Princípio: disparar é irreversível no ato; por isso revisão legível, contadores exatos e confirmação causal precedem `Criar e iniciar`.
Princípio: todo número é tabular e formatado com Intl; toda data usa um único formatador; nenhum texto fica abaixo de 11px.
Princípio: criar, editar, pausar e retomar acontecem em Sheet com foco gerido, URL restaurável e feedback imediato junto à ação.

## 1. Tokens

- [CAMP-001] Defina `--orange-50: #fff7f1` no `:root` global e remova o `var(--orange-50)` sem fallback da opção selecionada | Atual: var indefinida, fundo inválido — campaigns.css:58 | Severidade: P1
- [CAMP-002] Defina `--ink-600: #4b5563` no `:root` global para os usos sem fallback da tabela | Atual: `var(--ink-600)` sem fallback — table.css:370,578 | Severidade: P1
- [CAMP-003] Defina `--ink-300: #d1d5db` no `:root` global para o skeleton de texto | Atual: `var(--ink-300)` sem fallback — table.css:570 | Severidade: P2
- [CAMP-004] Dê fallback a `--col-count` ou declare-o sempre que a tabela montar | Atual: `var(--col-count)` sem fallback — table.css:534 | Severidade: P2
- [CAMP-005] Promova `--border-subtle` a token global com valor `#eef0f4` ou substitua-o por `var(--border)` na linha de revisão | Atual: fallback local `var(--border-subtle, var(--border))` — campaigns.css:88 | Severidade: P2
- [CAMP-006] Derive `--success-rgb: 15, 138, 79` de `--success: #0f8a4f` e remova o literal divergente dos dois `rgba()` do resumo | Atual: `rgba(34,197,94,...)` difere do token — campaigns.css:13 | Severidade: P1
- [CAMP-007] Derive `--warning-rgb: 181, 93, 5` de `--warning: #b55d05` e remova o literal divergente dos dois `rgba()` do resumo | Atual: `rgba(245,158,11,...)` difere do token — campaigns.css:15 | Severidade: P1
- [CAMP-008] Substitua o hex `#e6f7ee` do badge em execução por `var(--success-100)` | Atual: hex cru fora do `:root` — campaigns.css:32 | Severidade: P1
- [CAMP-009] Substitua o hex `#fef4e6` do badge pausada por `var(--warning-100)` | Atual: hex cru fora do `:root` — campaigns.css:33 | Severidade: P1
- [CAMP-010] Substitua o hex `#fff7f1` do hover da dropzone pelo token `--orange-50` definido em CAMP-001 | Atual: hex cru — campaigns.css:68 | Severidade: P2
- [CAMP-011] Defina `--font-mono: "JetBrains Mono", ui-monospace, monospace` no `:root` e use-o em todo dado tabular textual, nunca a pilha anônima do Tailwind | Atual: mono sem família própria no preview e no contato — campaigns.css:85,122 | Severidade: P1
- [CAMP-012] Declare tokens de espaçamento (4, 8, 12, 16, 20, 24px), raio (9, 12, 16px) e sombra de foco no `:root` e consuma-os em Campanhas | Atual: sem vars de espaçamento, raio, sombra ou z-index — styles.css:3-27 | Severidade: P2
- [CAMP-013] Alinhe `DESIGN.md` aos nomes reais do CSS (`--ink-950`, `--ink-500`) ou crie aliases `--primary`, `--primary-strong`, `--primary-soft` | Atual: divergência de nome, sem `--primary*` no CSS — DESIGN.md:5-16, styles.css:14-17 | Severidade: P2
- [CAMP-014] Defina pairings de badge aprovados em AA no `:root`: `#065f46` sobre `#e6f7ee`, `#7c2d12` sobre `#fef3e2`, `#374151` sobre `#f2f4f7` | Atual: texto de token sobre fundo 100 em 9px sem par verificado — campaigns.css:31-34 | Severidade: P0
- [CAMP-015] Centralize o anel de foco em `--focus-ring: 0 0 0 3px rgba(250, 84, 28, 0.35)` e consuma-o em input, select, dropzone e linha | Atual: literais rgba repetidos por arquivo — styles.css:43,106 | Severidade: P1
- [CAMP-016] Mova a cor de status do destinatário de estilo inline para classes tokenizadas por status | Atual: cor e borda inline por linha — CampaignsPage.tsx:1112, campaigns.css:123 | Severidade: P1

## 2. Tipografia

- [CAMP-017] Imponha piso de 11px para todo texto visível de Campanhas, sem exceção em badge, etapa ou metadado | Atual: badge bloqueada em 8px/700 — campaigns.css:29 | Severidade: P0
- [CAMP-018] Fixe `.status-badge` em 11px/700 numa única definição global, eliminando o conflito 7px contra 9px | Atual: 7px global oculto por override local de 9px — styles.css:228, campaigns.css:31 | Severidade: P0
- [CAMP-019] Eleve `.step-label` para 11px/700 em todos os passos do wizard | Atual: 9px/700 em `--ink-500` — campaigns.css:46 | Severidade: P1
- [CAMP-020] Mantenha `.step-label` em 11px também em telas de até 700px, nunca abaixo do piso | Atual: 8px em ≤700px — campaigns.css:138 | Severidade: P1
- [CAMP-021] Eleve o span descritivo da radio-option para 11px/400 com altura de linha 1,45 | Atual: 10px — campaigns.css:63 | Severidade: P2
- [CAMP-022] Eleve o texto de instrução da dropzone para 11px/1,45 | Atual: 10px/1,45 — campaigns.css:70 | Severidade: P2
- [CAMP-023] Eleve o rótulo sob o total do resumo para 11px/400 | Atual: 10px em `--ink-500` — campaigns.css:7 | Severidade: P1
- [CAMP-024] Renderize `.preview-item code` em JetBrains Mono 11px/500/1,5 via CAMP-011 | Atual: 10px sem font-family própria — campaigns.css:85 | Severidade: P1
- [CAMP-025] Eleve o rótulo `Variante n` para 11px/600 | Atual: 10px/600 — campaigns.css:78 | Severidade: P2
- [CAMP-026] Eleve o `dt` dos stat-cards para 11px/700 sentence case, sem uppercase nem tracking | Atual: 9px/700 uppercase, ls 0,05em — campaigns.css:103 | Severidade: P1
- [CAMP-027] Eleve o telefone do destinatário em mono para 11px | Atual: 10px mono — campaigns.css:122 | Severidade: P2
- [CAMP-028] Eleve `.recipient-status` para 11px/600 e `.recipient-meta` para 11px/400 | Atual: ambos em 10px — campaigns.css:123,125 | Severidade: P2
- [CAMP-029] Unifique o subtítulo do painel em 11px/1,45 na base global, sem depender de override local | Atual: 10px global sobrescrito para 11px — styles.css:136, campaigns.css:25 | Severidade: P2
- [CAMP-030] Preserve o título do painel em 18px/800 com `text-wrap: balance` como único h2 visual da página | Atual: ✓ 18px/800, ls −0,02em, balance — campaigns.css:24 | Severidade: P2
- [CAMP-031] Eleve o parágrafo de `.section-heading` para 11px/1,45 e elimine a duplicação global/local | Atual: 10px duplicado nos dois arquivos — styles.css:288, campaigns.css:50-53 | Severidade: P2
- [CAMP-032] Aplique `tabular-nums` ao total de campanhas de 20px do resumo | Atual: número cru sem classe tabular — CampaignsPage.tsx:575, campaigns.css:6 | Severidade: P1
- [CAMP-033] Aplique `tabular-nums` ao limite diário exibido na revisão | Atual: número cru na revisão — CampaignsPage.tsx:1033 | Severidade: P1
- [CAMP-034] Aplique `tabular-nums` a tentativas, à contagem de variantes e a `Exibindo n de total` | Atual: contadores crus interpolados — CampaignsPage.tsx:1117,1198 | Severidade: P1
- [CAMP-035] Mantenha `tabular-nums` em limite/dia, hoje e contadores de status, já corretos | Atual: ✓ tabular em limite, hoje e status — CampaignsPage.tsx:499,506,583 | Severidade: P2
- [CAMP-036] Formate todo contador com `formatNumber` Intl pt-BR, inclusive stats do detalhe e `sent / dailyLimit` | Atual: contadores crus, `formatNumber` não importado — CampaignsPage.tsx:507,1139-1149 | Severidade: P1
- [CAMP-037] Use o único `formatDate` Intl pt-BR também no título de bloqueio, com data e hora | Atual: `toLocaleString` sem opções, divergente — CampaignsPage.tsx:469 | Severidade: P1
- [CAMP-038] Pluralize com Intl.PluralRules em `tentativa(s)`, `restantes` e `campanha(s)` | Atual: plural manual e sempre-plural — CampaignsPage.tsx:1117,1148 | Severidade: P2

## 3. Layout e espaço

- [CAMP-039] Mantenha o ritmo de página em grid com gap de 12px entre resumo e painel | Atual: ✓ gap 12px — campaigns.css:1 | Severidade: P2
- [CAMP-040] Fixe padding de painel em 18px e raio em 16px via tokens, iguais no desktop e no mobile | Atual: 18px/16px locais contra 14px/10px globais — campaigns.css:20, styles.css:133 | Severidade: P1
- [CAMP-041] Prescreva resumo com padding 12px 14px, raio 12px e empilhamento em coluna até 700px | Atual: ✓ flex space-between, coluna em ≤700px — campaigns.css:3-7,131-146 | Severidade: P2
- [CAMP-042] Fixe o cabeçalho do painel em gap 12px e margem inferior 14px em todos os breakpoints | Atual: diverge do global em alinhamento e margem — campaigns.css:22, styles.css:134 | Severidade: P2
- [CAMP-043] Fixe o indicador de passos em padding 4px 0 12px, margem 8px e conector horizontal alinhado ao centro do círculo de 26px | Atual: ✓ estrutura presente — campaigns.css:36-39 | Severidade: P2
- [CAMP-044] Unifique `.drawer-section` em padding vertical 16px e gap interno de 12px | Atual: gap 12px local contra 10px global — campaigns.css:50, styles.css:284 | Severidade: P2
- [CAMP-045] Garanta altura mínima de 44px e toque confortável em cada `.radio-option` | Atual: padding 12px 14px sem altura mínima declarada — campaigns.css:56 | Severidade: P1
- [CAMP-046] Fixe a dropzone com padding 20px 12px, altura mínima de 120px e conteúdo centrado | Atual: padding 20px 12px, gap 8px, borda dashed 2px — campaigns.css:67 | Severidade: P2
- [CAMP-047] Mantenha itens de variante em flex com gap 8px e textarea redimensionável só na vertical | Atual: ✓ gap 8px, resize vertical — campaigns.css:76,79 | Severidade: P2
- [CAMP-048] Fixe a revisão em grade `120px 1fr` com gap 8px e padding 10px por linha | Atual: grade `100px 1fr` — campaigns.css:88 | Severidade: P2
- [CAMP-049] Mantenha os stat-cards em `repeat(auto-fit, minmax(130px, 1fr))` com gap 10px | Atual: ✓ grade presente — campaigns.css:100 | Severidade: P2
- [CAMP-050] Fixe a linha de destinatário em grade `40px 1fr auto`, gap 12px e padding 12px | Atual: ✓ grade presente — campaigns.css:118 | Severidade: P2
- [CAMP-051] Em até 700px, mantenha nome, status e meta do destinatário legíveis na mesma linha lógica, sem status órfão em segunda coluna | Atual: status cai para coluna 2 em ≤700px — campaigns.css:131-146 | Severidade: P1
- [CAMP-052] Em até 700px, empilhe a revisão em uma coluna com gap 2px e rótulo sempre visível acima do valor | Atual: ✓ revisão em 1 coluna — campaigns.css:131-146 | Severidade: P2
- [CAMP-053] Mantenha linhas confortáveis de 48px e compactas de 40px apenas na amostra CSV, nunca na lista principal | Atual: ✓ `--row-height` 48px/40px — table.css:58-59 | Severidade: P2
- [CAMP-054] Eleve colunas de seleção e de ações para no mínimo 44px de largura clicável | Atual: seleção 44px, ações 48px — DataTable.tsx:489,497, CampaignsPage.tsx:158 | Severidade: P2
- [CAMP-055] Quebre nome de campanha e nome do destinatário com `overflow-wrap: anywhere` e `min-width: 0`, nunca com corte horizontal | Atual: ✓ `overflow-wrap: anywhere` — campaigns.css:28,120 | Severidade: P2
- [CAMP-056] Abra wizard e detalhe em Sheet largura `lg`, reservando `4xl` apenas para tabelas largas | Atual: larguras sm/md/lg/4xl disponíveis sem escolha normatizada — Sheet.tsx:22-27 | Severidade: P1

## 4. Estados visuais

- [CAMP-057] Nunca use opacidade 0,55 como única explicação de botão desabilitado; acompanhe sempre o texto `Falta:` em CAMP-107 | Atual: `:disabled` só com opacity 0,55 — styles.css:95 | Severidade: P1
- [CAMP-058] Preserve o primário como texto `#ffffff` sobre `--ink-950`, par de contraste AA | Atual: ✓ #fff sobre ink-950 — styles.css:90-91 | Severidade: P2
- [CAMP-059] Eleve `.button-compact` para o piso de 11px/600, sem exceção tipográfica | Atual: 10px — styles.css:96 | Severidade: P1
- [CAMP-060] Preserve a hierarquia do rodapé do Sheet com primário em 12px/600 | Atual: ✓ 12px no footer — styles.css:532 | Severidade: P2
- [CAMP-061] Dê à opção selecionada borda `--orange-500`, fundo `--orange-50` e anel `0 0 0 2px rgba(250,84,28,0.10)`, com check visível | Atual: anel e check presentes, fundo inválido — campaigns.css:58-60, CampaignsPage.tsx:841,856 | Severidade: P1
- [CAMP-062] Preserve o hover da radio-option com borda forte e fundo `--bg-sidebar` | Atual: ✓ hover presente — campaigns.css:56-60 | Severidade: P2
- [CAMP-063] Acrescente à dropzone estado de arrastar-sobre com borda sólida `--orange-500` 2px e fundo `--orange-50` | Atual: só hover, sem drag-over nem foco — campaigns.css:67-68 | Severidade: P0
- [CAMP-064] Mostre badge de bloqueio com texto `#111315` sobre `#fff0eb`, borda `--orange-200` e ícone de atenção, em 11px | Atual: 8px `--orange-600` sobre `--orange-100` — campaigns.css:29 | Severidade: P0
- [CAMP-065] Aplique os pairings AA de CAMP-014 aos badges em execução, pausada e finalizada, sempre com texto do status | Atual: cor de token sobre fundo 100 em 9px — campaigns.css:32-34 | Severidade: P0
- [CAMP-066] Distinga passo completo por check + rótulo `--ink-700`, passo atual por número preenchido + `aria-current`, e passo futuro por número vazio + rótulo `--ink-500` | Atual: completo e ativo ambos laranja — campaigns.css:40-48, CampaignsPage.tsx:767-773 | Severidade: P1
- [CAMP-067] Dê ao número do passo futuro texto `--ink-700` sobre `--bg-subtle`, nunca `--ink-400` em 12px | Atual: `ink-400` sobre subtle — campaigns.css:40 | Severidade: P1
- [CAMP-068] Dê a cada status de destinatário classe própria com par AA, ícone e texto, sem depender do estilo inline | Atual: cor inline sobre fundo translúcido — CampaignsPage.tsx:1112, campaigns.css:123 | Severidade: P1
- [CAMP-069] Aplique a classe de stat-card bloqueado, com borda `--orange-200` e fundo `--orange-100`, sempre que a campanha estiver bloqueada | Atual: classe definida e nunca aplicada — campaigns.css:106-107, CampaignsPage.tsx:1137-1150 | Severidade: P1
- [CAMP-070] Sinalize esgotamento com texto e número, nunca só com a cor laranja do valor | Atual: `.exhausted` só muda a cor do número — campaigns.css:106, CampaignsPage.tsx:1148 | Severidade: P1
- [CAMP-071] Dê a todo campo inválido borda `--orange-600`, anel de foco e mensagem com ícone, além do texto do erro | Atual: sem estado de erro visual por campo no wizard — styles.css:105-107 | Severidade: P0
- [CAMP-072] Dê ao select o mesmo foco de borda laranja e anel de 3px do input de texto | Atual: select sem regra de foco própria — styles.css:114 | Severidade: P1
- [CAMP-073] Dê à dropzone `:focus-visible` com outline 3px `rgba(250,84,28,0.35)` e offset 2px | Atual: nenhuma regra de foco na dropzone — campaigns.css:67 | Severidade: P0
- [CAMP-074] Preserve linha selecionada em `--orange-100` e hover em `--bg-subtle` na tabela de campanhas | Atual: ✓ estados presentes — table.css:163-194 | Severidade: P2
- [CAMP-075] Sinalize salvamento e carregamento com spinner de 12px, palavra de ação e `aria-busy` na região afetada | Atual: ✓ spinner em botões ocupados — styles.css:101-104, CampaignsPage.tsx:657 | Severidade: P2
- [CAMP-076] Bloqueie visualmente o wizard ocupado apenas nos controles do passo, mantendo progresso e botão ocupado legíveis | Atual: wizard inteiro desabilitado por `busy` — CampaignsPage.tsx:798,817,835 | Severidade: P2

## 5. Copy

- [CAMP-077] Adote sentence case pt-BR em títulos, botões e rótulos: só a primeira palavra e nomes próprios maiúsculos | Atual: convenções misturadas na mesma tela — CampaignsPage.tsx:596,640 | Severidade: P1
- [CAMP-078] Padronize o título do Sheet como `Nova campanha`, idêntico ao botão que o abre | Atual: `Nova Campanha` com C maiúsculo — CampaignsPage.tsx:640 | Severidade: P1
- [CAMP-079] Traduza `Preview de interpolação` para `Pré-visualização da interpolação` | Atual: inglês `Preview` em tela pt-BR — CampaignsPage.tsx:1015 | Severidade: P1
- [CAMP-080] Troque o placeholder datado por `Ex.: promoção de fim de ano`, sem ano fixo | Atual: `Ex: Black Friday 2024` — CampaignsPage.tsx:816 | Severidade: P1
- [CAMP-081] Nomeie o envio final como `Criar campanha e iniciar envios`, com a contagem de destinatários quando conhecida | Atual: `Criar e iniciar` genérico — CampaignsPage.tsx:657 | Severidade: P1
- [CAMP-082] Nomeie o avanço como `Continuar para Origem`, `Continuar para Mensagem` e `Continuar para Revisão`, conforme o próximo passo | Atual: `Próximo` genérico — CampaignsPage.tsx:653 | Severidade: P1
- [CAMP-083] Nomeie o retorno como `Voltar para Conexão`, `Voltar para Origem` e `Voltar para Mensagem`, conforme o passo anterior | Atual: `Voltar` genérico — CampaignsPage.tsx:648 | Severidade: P2
- [CAMP-084] Padronize `Adicionar variante` também na edição do detalhe, com contador `n/5` visível | Atual: só `Adicionar` no detalhe — CampaignsPage.tsx:1185 | Severidade: P1
- [CAMP-085] Padronize o salvamento do detalhe como `Salvar alterações` | Atual: `Salvar` curto no rodapé — CampaignsPage.tsx:697 | Severidade: P2
- [CAMP-086] Nomeie a paginação como `Carregar mais destinatários` seguida da contagem tabular já exibida | Atual: `Carregar mais (n de X restantes)` — CampaignsPage.tsx:1221 | Severidade: P1
- [CAMP-087] Rotule a tabela como `Todas as campanhas`, pois finalizadas aparecem na lista | Atual: caption `Campanhas ativas` — CampaignsPage.tsx:619 | Severidade: P1
- [CAMP-088] Escreva os contadores do resumo em texto visível de 11px ao lado de cada número, sem depender de `title=` | Atual: rótulos só em `title` — CampaignsPage.tsx:31-35,581 | Severidade: P0
- [CAMP-089] Pluralize o total do resumo como `1 campanha` e `n campanhas`, tabular e formatado | Atual: `campanhas` minúsculo sempre plural — CampaignsPage.tsx:575-576 | Severidade: P2
- [CAMP-090] Feche o subtítulo do painel com ponto final: `Crie e acompanhe disparos em massa via Baileygate.` | Atual: subtítulo sem ponto — CampaignsPage.tsx:592 | Severidade: P2
- [CAMP-091] Mantenha o vazio de campanhas ensinando o próximo passo com ação `Criar campanha` | Atual: ✓ título, descrição condicional e ação — CampaignsPage.tsx:610-612 | Severidade: P2
- [CAMP-092] Quando faltar permissão, desabilite `Criar campanha` explicando a permissão necessária na própria tela | Atual: descrição condicional sem bloqueio normatizado — CampaignsPage.tsx:611 | Severidade: P1
- [CAMP-093] Faça todo erro de página dizer causa e próximo passo, com ação `Tentar novamente`, nunca só `Descartar` | Atual: `pageError` inline com `Descartar` — CampaignsPage.tsx:600-605 | Severidade: P1
- [CAMP-094] Divida `Preencha nome e selecione conexão` em erros por campo logo abaixo de cada campo | Atual: banner único por passo — CampaignsPage.tsx:394 | Severidade: P0
- [CAMP-095] Escreva `Envie um arquivo CSV ou arraste-o para a área acima` em vez de apenas nomear o arquivo | Atual: `Selecione o arquivo CSV` — CampaignsPage.tsx:364 | Severidade: P1
- [CAMP-096] Escreva `A variante n está vazia — escreva um texto ou remova a variante` apontando o índice exato | Atual: `Todas as variantes devem ter conteúdo` — CampaignsPage.tsx:398 | Severidade: P1
- [CAMP-097] Separe o erro de origem em duas linhas: arquivo ausente e coluna de telefone não escolhida | Atual: mensagem única combinada — CampaignsPage.tsx:402 | Severidade: P1
- [CAMP-098] Escreva `Selecione pelo menos um contato na tabela abaixo para continuar` com a contagem atual | Atual: `Selecione pelo menos um contato` — CampaignsPage.tsx:406 | Severidade: P1
- [CAMP-099] Use `…` nunca `...` nos rótulos ocupados `Criando…`, `Salvando…`, `Visualizando…` e `Carregando…` | Atual: três pontos ASCII nos quatro botões — CampaignsPage.tsx:657,697,898,1221 | Severidade: P1
- [CAMP-100] Formate a dica de limite como `Máximo de 500 envios por dia por campanha`, tabular e com número Intl | Atual: ✓ dica presente, número cru — CampaignsPage.tsx:964 | Severidade: P2
- [CAMP-101] Nomeie fusos por nome Intl pt-BR com offset calculado, nunca por lista literal estática | Atual: seis opções literais com UTC fixo — CampaignsPage.tsx:970-975 | Severidade: P1
- [CAMP-102] Exiba a revisão de CSV como `CSV — amostra de n linhas, envio para o total do arquivo`, nunca como total | Atual: `CSV (n linhas na amostra)` ambíguo — CampaignsPage.tsx:1030-1036 | Severidade: P0

## 6. Interação e formulários

- [CAMP-103] Exiba sob o rodapé do wizard, em texto visível e `aria-live`, a linha `Falta: ...` com tudo o que bloqueia o avanço do passo atual | Atual: `Próximo` apenas desabilitado por `canProceed` — CampaignsPage.tsx:98-106,652 | Severidade: P0
- [CAMP-104] No passo Conexão, prescreva `Falta: selecionar a conexão` e `Falta: informar o nome da campanha`, uma por linha quando ambas faltarem | Atual: falta nome e conexão sem texto inline — CampaignsPage.tsx:394 | Severidade: P0
- [CAMP-105] No passo Origem CSV, prescreva `Falta: enviar o arquivo CSV`, `Falta: escolher a coluna de telefone` e `Falta: visualizar a amostra` conforme o estado | Atual: avanço bloqueado sem explicação — CampaignsPage.tsx:98-106 | Severidade: P0
- [CAMP-106] No passo Origem Contatos, prescreva `Falta: selecionar pelo menos 1 contato` com a contagem `n selecionados` ao lado | Atual: bloqueio sem texto inline — CampaignsPage.tsx:406,934 | Severidade: P1
- [CAMP-107] No passo Mensagem, prescreva `Falta: escrever o texto da variante n` para a primeira variante vazia | Atual: erro genérico de variantes — CampaignsPage.tsx:398 | Severidade: P1
- [CAMP-108] Marque nome, arquivo, coluna, contato e variantes como `required` com `aria-invalid` e `aria-describedby` para o erro do campo | Atual: sem `required`, sem aria-invalid nos campos — CampaignsPage.tsx:792-999 | Severidade: P0
- [CAMP-109] Permita campo de limite vazio durante a digitação e aplique clamp de 1 a 500 apenas no blur, com erro se sair da faixa | Atual: vazio vira 10 no ato do onChange — CampaignsPage.tsx:961,1168 | Severidade: P0
- [CAMP-110] Limite o nome da campanha a 120 caracteres com `maxLength` e contador apenas quando próximo do teto | Atual: sem limite declarado no campo — CampaignsPage.tsx:809-818 | Severidade: P1
- [CAMP-111] Dê ao select de conexão rótulo visível `Conexão Baileygate` associado por `htmlFor`, mantendo o `sr-only` apenas como complemento | Atual: label envolvendo select com span sr-only — CampaignsPage.tsx:792-806 | Severidade: P1
- [CAMP-112] Agrupe a origem em `fieldset` com `legend` `Origem dos destinatários` e radios nativos nomeados `sourceType` | Atual: heading e labels implícitas sem fieldset — CampaignsPage.tsx:825-857 | Severidade: P1
- [CAMP-113] Associe cada radio de origem por `id`/`htmlFor` explícito e anuncie o painel filho com `aria-expanded` | Atual: label implícita sem id/htmlFor — CampaignsPage.tsx:828-857 | Severidade: P1
- [CAMP-114] Transforme a dropzone em `<button type=button>` nativo ou label associada ao input file, com teclado Enter/Espaço disparando o seletor | Atual: `div role=button tabIndex=0` sem onKeyDown — CampaignsPage.tsx:862 | Severidade: P0
- [CAMP-115] Implemente arrastar-e-soltar CSV na dropzone com `dragOver` preventivo, estado visual de CAMP-063 e leitura do arquivo pelo mesmo caminho do clique | Atual: sem handlers de drag/drop — CampaignsPage.tsx:862-875 | Severidade: P0
- [CAMP-116] Rejeite arquivo não-CSV com erro inline `Envie um arquivo .csv — o arquivo selecionado é .txt` antes de qualquer chamada | Atual: `accept=.csv` é a única barreira — CampaignsPage.tsx:862-875 | Severidade: P1
- [CAMP-117] Dê ao select de coluna de telefone rótulo visível `Coluna de telefone no CSV` e desabilite-o com `Falta: enviar o arquivo CSV` enquanto não houver arquivo | Atual: label sr-only e disabled sem texto — CampaignsPage.tsx:879-893,885 | Severidade: P1
- [CAMP-118] Dê ao select de fuso rótulo visível `Fuso horário dos envios` associado por `htmlFor` | Atual: label sr-only sem id — CampaignsPage.tsx:967-978 | Severidade: P1
- [CAMP-119] Dê a cada textarea de variante `id`, rótulo visível `Variante n` e `aria-describedby` para a dica de interpolação | Atual: label envolvendo textarea sem id/htmlFor — CampaignsPage.tsx:990-999 | Severidade: P1
- [CAMP-120] Na edição do detalhe, dê a cada variante rótulo individual `Variante n` em vez de um rótulo genérico compartilhado | Atual: textarea rows2 sem label individual — CampaignsPage.tsx:1171-1175 | Severidade: P1
- [CAMP-121] Desabilite `Adicionar variante` em 5 variantes com o texto `Limite de 5 variantes atingido` ao lado | Atual: máximo implícito sem explicação — CampaignsPage.tsx:1008-1010 | Severidade: P1
- [CAMP-122] Nomeie todos os inputs e selects do wizard com atributo `name` estável e `autocomplete=off` onde não houver autocompletar | Atual: nenhum controle declara autocomplete/inputMode/name fora dos radios — CampaignsPage.tsx:792-999 | Severidade: P2
- [CAMP-123] Use `inputMode=numeric` no limite diário e `spellCheck=false` no nome da campanha e nas variantes | Atual: nenhum controle declara inputMode ou spellCheck — CampaignsPage.tsx:809-999 | Severidade: P2
- [CAMP-124] Limpe o erro do campo no `onChange` do próprio campo, mantendo erros dos demais | Atual: demais onChange não limpam o erro do passo — CampaignsPage.tsx:201-220 | Severidade: P1
- [CAMP-125] Mova o foco para o primeiro campo inválido ao tentar avançar com erro, e para o resumo do erro quando o bloqueio for de seleção | Atual: sem foco no erro e sem aria-invalid — CampaignsPage.tsx:790-1028 | Severidade: P0
- [CAMP-126] Bloqueie o botão `Carregar contatos` durante o carregamento com rótulo ocupado `Carregando contatos…` | Atual: botão sem disabled — CampaignsPage.tsx:923 | Severidade: P1
- [CAMP-127] Desabilite o filtro de destinatários durante o carregamento da lista, com `aria-busy` na região | Atual: filtro sem disabled — CampaignsPage.tsx:1202 | Severidade: P2
- [CAMP-128] Desabilite `Editar` durante o carregamento do detalhe, com a mesma linha `Falta:` de CAMP-103 quando aplicável | Atual: botão Editar sem disabled — CampaignsPage.tsx:1155 | Severidade: P2
- [CAMP-129] Dê `type=number` com `min=1` e `max=500` ao limite diário nos dois formulários, além do clamp no blur de CAMP-109 | Atual: clamp manual no onChange — CampaignsPage.tsx:961,1168 | Severidade: P1
- [CAMP-130] Mantenha Enter como envio implícito somente em campos de texto simples, nunca dentro das textareas de variante | Atual: textareas sem regra explícita de Enter — CampaignsPage.tsx:990-999 | Severidade: P2
- [CAMP-131] Anuncie a seleção de contatos `n de total selecionados` em região `role=status` a cada mudança | Atual: contador visual na hint sem live — CampaignsPage.tsx:927,934 | Severidade: P1
- [CAMP-132] Exiba junto à tabela de contatos o total de contatos no escopo e o efeito da busca, antes de selecionar | Atual: hint só aparece sem contatos — CampaignsPage.tsx:927 | Severidade: P1

## 7. Motion

- [CAMP-133] Limite toda transição de Campanhas a 150–250ms com `--ease-out-expo`, apenas `transform` e `opacity` | Atual: 140ms snappy e 150ms sem easing misturados — styles.css:87,105, campaigns.css:56,67 | Severidade: P1
- [CAMP-134] Normalize `.button` para 180ms `var(--ease-out-expo)` em filter, background e transform | Atual: 140ms `var(--ease-snappy)` — styles.css:87 | Severidade: P2
- [CAMP-135] Normalize `.text-input` para 180ms `var(--ease-out-expo)` declarando o easing explicitamente | Atual: 150ms sem easing = default — styles.css:105 | Severidade: P2
- [CAMP-136] Normalize `.radio-option` e `.csv-dropzone` para 180ms `var(--ease-out-expo)` em borda, fundo e sombra | Atual: 140ms e 150ms sem easing — campaigns.css:56,67 | Severidade: P2
- [CAMP-137] Preserve o pressed de botão em `scale(0.98)` como único feedback de toque dos botões | Atual: ✓ scale 0,98 no active — styles.css:88 | Severidade: P2
- [CAMP-138] Anime abertura e fechamento do Sheet em 200ms `ease-out` só com transform e opacity, nunca com `height` | Atual: painel anima `height` entre snaps — Sheet.tsx:169 | Severidade: P0
- [CAMP-139] Reaja a mudança de `prefers-reduced-motion` em tempo real com listener, não apenas na montagem do Sheet | Atual: `matchMedia` lido uma vez por render, sem listener — Sheet.tsx:41 | Severidade: P1
- [CAMP-140] Zere transições e animações de radio, dropzone, indicador de passos e cards sob reduced-motion com regra única local | Atual: só radio/dropzone zerados localmente — campaigns.css:148-150 | Severidade: P1
- [CAMP-141] Mantenha o guard global de reduced-motion como rede de segurança para spinner, shimmer e shake | Atual: ✓ global 0,01ms !important — styles.css:534-536 | Severidade: P2
- [CAMP-142] Preserve painéis da DataTable com entrada de 140ms `ease-out-expo` apenas em opacity e transform | Atual: ✓ datatable-panel-in — table.css:418-424 | Severidade: P2
- [CAMP-143] Preserve a seleção da DataTable com entrada de 160ms `ease-out-expo` | Atual: ✓ datatable-selection-in — table.css:510-516 | Severidade: P2
- [CAMP-144] Mantenha o spinner em 700ms linear infinito, pausa só sob reduced-motion | Atual: ✓ spin 700ms linear — styles.css:101,104 | Severidade: P2
- [CAMP-145] Remova qualquer `transition: all` futuro por lint; hoje a ausência está correta | Atual: ✓ nenhuma ocorrência de transition all — styles.css:87-112 | Severidade: P2
- [CAMP-146] Anuncie troca de passo do wizard só com fade de 150ms do conteúdo, sem deslocar o rodapé | Atual: sem animação normatizada entre passos — CampaignsPage.tsx:762-777 | Severidade: P2

## 8. A11y e ARIA

- [CAMP-147] Corrija o indicador de passos: use lista ordenada com `aria-current=step`, sem `role=progressbar` em `nav` sobre spans não focáveis | Atual: `nav role=progressbar` com valuemin/max/now — CampaignsPage.tsx:762-777 | Severidade: P0
- [CAMP-148] Torne passos já concluídos navegáveis por botão, com rótulo nomeando o destino, ex. `Ir para Conexão` | Atual: steps sem link nem botão — CampaignsPage.tsx:762-777 | Severidade: P1
- [CAMP-149] Faça a dropzone um controle nativo focável com nome acessível `Enviar arquivo CSV` e descrição do formato aceito | Atual: `div role=button` com aria-label apenas — CampaignsPage.tsx:862 | Severidade: P0
- [CAMP-150] Dê a cada campo inválido `aria-invalid=true` e erro associado por `aria-describedby` com `role=alert` só no resumo | Atual: banner único sem aria-invalid nos campos — CampaignsPage.tsx:790,826,986,1028 | Severidade: P0
- [CAMP-151] Defina o estilo de `.field-error` como texto 11px em `#b3261e` tokenizado, com ícone warning 14px | Atual: classe sem nenhuma regra — NovaConexaoSheet.tsx:88,106 | Severidade: P1
- [CAMP-152] Defina `.field-label` em 11px/600 `--ink-950` e use-a em todo rótulo visível do wizard | Atual: classe sem regra, rótulo depende do pai — CampaignsPage.tsx:809 | Severidade: P1
- [CAMP-153] Defina `.selection-hint` em 11px `--ink-500` com variante de erro em `#b3261e` | Atual: hint de contatos sem regra — CampaignsPage.tsx:934 | Severidade: P1
- [CAMP-154] Elimine o id estático `sheet-title`: gere-o com `useId()` em cada Sheet para não colidir no aninhamento | Atual: dois `id=sheet-title` coexistem quando Nova é aninhada — Sheet.tsx:160,173, CampaignsPage.tsx:637,1047 | Severidade: P0
- [CAMP-155] Remova `role=table` redundante do elemento `<table>` nativo, mantendo apenas região com `aria-label` | Atual: role redundante + região tabIndex 0 — DataTable.tsx:231,485-486 | Severidade: P2
- [CAMP-156] Remova `role=checkbox` dos inputs nativos de seleção e use o checkbox com rótulo acessível próprio | Atual: role sobre input nativo — DataTable.tsx:261-269,333-343 | Severidade: P1
- [CAMP-157] Mantenha foco inicial no primeiro campo do passo ao abrir o wizard, não no painel inteiro | Atual: foco inicial no painel tabIndex -1 via rAF — Sheet.tsx:60-63 | Severidade: P1
- [CAMP-158] Restaure o foco ao botão disparador ao fechar wizard e detalhe, em todos os caminhos de saída | Atual: ✓ Sheet restaura previousActiveElement/triggerId — Sheet.tsx:68-76 | Severidade: P2
- [CAMP-159] Segure o foco dentro do Sheet com trap por Tab e Shift+Tab, já implementado e preservado | Atual: ✓ trap manual com querySelectorAll — Sheet.tsx:93-117 | Severidade: P2
- [CAMP-160] Feche por Esc sem perder o papel do Sheet: Esc só fecha quando não há confirmação pendente de unsaved changes (ver seção 12) | Atual: Esc fecha sempre — Sheet.tsx:93-96 | Severidade: P1
- [CAMP-161] Dê ao overlay `aria-hidden` e clique-fora como única saída por ponteiro, mantendo X e Cancelar nomeados | Atual: ✓ overlay aria-hidden clicável — Sheet.tsx:145-149 | Severidade: P2
- [CAMP-162] Nomeie o botão fechar de todo Sheet como `Fechar` e devolva o foco visível ao disparador ao fechar | Atual: ✓ aria-label Fechar — Sheet.tsx:174-178 | Severidade: P2
- [CAMP-163] Exponha o bloqueio da campanha em texto, nunca só no `title` do badge | Atual: badge com title `Bloqueada até {data}` — CampaignsPage.tsx:469-470 | Severidade: P0
- [CAMP-164] Exponha status de execução da lista em texto no badge, nunca só em dot colorido | Atual: status-count dot colorido no resumo — campaigns.css:11-19, CampaignsPage.tsx:583 | Severidade: P1
- [CAMP-165] Mantenha ícones decorativos `aria-hidden` e só de `role=img` quando forem a única portadora de significado, como o check do passo completo | Atual: ✓ Icon sem label é aria-hidden — Icon.tsx:20-23 | Severidade: P2
- [CAMP-166] Nomeie as ações de linha da DataTable com o nome da campanha, ex. `Pausar campanha Black Friday` | Atual: ariaLabel genérico Lista de campanhas — CampaignsPage.tsx:620,628 | Severidade: P1
- [CAMP-167] Anuncie sucesso de criar, pausar, retomar e salvar em `role=status` junto ao detalhe aberto | Atual: sucesso sem live region normatizada — CampaignsPage.tsx:440-458 | Severidade: P1
- [CAMP-168] Dê à amostra CSV caption visível `Amostra do CSV` e à DataTable nome acessível, já previsto | Atual: ✓ caption e ariaLabel presentes — CampaignsPage.tsx:909-910 | Severidade: P2
- [CAMP-169] Dê ao filtro de destinatários rótulo visível `Filtrar por status` associado ao select | Atual: label wrapping sr-only sem id — CampaignsPage.tsx:1200-1210 | Severidade: P1
- [CAMP-170] Ordene headings sem pular nível: h2 página, h3 passo e seções, h4 amostra e pré-visualização apenas | Atual: Empty/Error h2 internos coexistem com h2 do painel — Ui.tsx:23,33, CampaignsPage.tsx:591 | Severidade: P1
...[truncated 16683 chars]

## 9. Mídia

- [CAMP-171] Exiba a pré-visualização de interpolação com a primeira linha real de dados quando houver amostra, senão com a linha `(vazio)` explicitamente rotulada como exemplo | Atual: fallback `(vazio)` e empresa `—` sem rótulo de exemplo — CampaignsPage.tsx:92,95 | Severidade: P1
- [CAMP-172] Interpole `{{coluna}}` com valor real da amostra no preview da variante e destaque a substituição com sublinhado discreto | Atual: preview de interpolação sem norma de dado real — CampaignsPage.tsx:1014-1015 | Severidade: P1
- [CAMP-173] Mostre células vazias da amostra CSV como `—` com `aria-label="vazio"`, nunca em branco | Atual: ✓ fallback `—` presente — CampaignsPage.tsx:150 | Severidade: P2
- [CAMP-174] Use ícones autorais de `Icon.tsx` em 14px para ações primárias, 12px para status inline e 18px só em estados vazios grandes, sempre com `aria-hidden` decorativo | Atual: ✓ escala de ícones em uso — CampaignsPage.tsx:470,767-773 | Severidade: P2
- [CAMP-175] Não use imagem nem vídeo como ilustração decorativa em Campanhas; o único bloco visual é a amostra tabular e a pré-visualização | Atual: sem mídia decorativa nas telas — CampaignsPage.tsx:904-913 | Severidade: P2
- [CAMP-176] Rotule a área de pré-visualização como região nomeada `Pré-visualização da mensagem` em `aria-live=polite` ao trocar de variante | Atual: ✓ live polite presente no preview — CampaignsPage.tsx:1014 | Severidade: P2

## 10. Perf e React

- [CAMP-177] Pagine a lista de campanhas no servidor com página, ordenação e total, em vez de carregar todas de uma vez | Atual: todas as campanhas sem paginação — CampaignsPage.tsx:615-632 | Severidade: P1
- [CAMP-178] Pagine a seleção de contatos no servidor com busca e limite por página, nunca o `GET` integral | Atual: contatos inteiros, paginação desligada — CampaignsPage.tsx:246,935-946 | Severidade: P1
- [CAMP-179] Limite a amostra CSV renderizada a no máximo 5 linhas no cliente, independentemente do retorno da API | Atual: rows inteiros do preview na DataTable — CampaignsPage.tsx:904-913 | Severidade: P1
- [CAMP-180] Memoize a linha de destinatário e isole a lista com `React.memo` antes de qualquer append paginado | Atual: linha sem memo — CampaignsPage.tsx:1105 | Severidade: P1
- [CAMP-181] Estabilize `columns` e `rowActions` de campanhas com `useMemo`/`useCallback`, sem objetos novos por render | Atual: ações via factory a cada render — CampaignsPage.tsx:626 | Severidade: P1
- [CAMP-182] Estabilize `selectedRowIds` de contatos com `useMemo` sobre a seleção, nunca `new Set` inline no render | Atual: `new Set` novo a cada render — CampaignsPage.tsx:943-944 | Severidade: P1
- [CAMP-183] Substitua o estado do detalhe em `useRef` + `forceUpdate` por estado reativo tipado único | Atual: detalhe inteiro em ref com dezenas de forças de render — CampaignsPage.tsx:210-221 | Severidade: P0
- [CAMP-184] Preserve `campaignColumns`, `statusCounts` e `sortedCampaigns` memoizados como padrão das derivações da lista | Atual: ✓ memos presentes — CampaignsPage.tsx:459,518-564 | Severidade: P2
- [CAMP-185] Divida `createState` por passo para que digitar uma variante não re-renderize tabelas de contatos e amostra | Atual: estado único com spread a cada tecla — CampaignsPage.tsx:58-73,815,995 | Severidade: P1
- [CAMP-186] Extraia estilos inline de avatar, dot e status do destinatário para classes estáveis, sem objeto novo por linha | Atual: objetos inline novos por linha — CampaignsPage.tsx:506,1112 | Severidade: P2
- [CAMP-187] Mantenha limite de leitura de `innerWidth` apenas no Sheet, com listener de resize único e cleanup | Atual: leituras em resize nos dois componentes — Sheet.tsx:44, InboxPage.tsx:165 | Severidade: P2
- [CAMP-188] Cacheie colunas visíveis da DataTable inicializadas por `useMemo` sem recalcular a cada render | Atual: inicialização via useMemo no useState — DataTable.tsx:115-117 | Severidade: P2

## 11. Navegação e estado

- [CAMP-189] Reflita o passo do wizard na URL como `?step=conexao|origem|mensagem|revisao` ao abrir e avançar, restaurável no refresh | Atual: passo só em `useState`, sem URL — CampaignsPage.tsx:191-223 | Severidade: P0
- [CAMP-190] Preserve `?detail={id}` com `pushState` para que o Back do navegador feche o detalhe em vez de sair da página | Atual: `replace:true` sem entrada no histórico — CampaignsPage.tsx:165-175,282-313 | Severidade: P0
- [CAMP-191] Ao criar, abra o detalhe da campanha nova via `push` de `?detail={novoId}`, com foco no título do detalhe | Atual: abertura via replace — CampaignsPage.tsx:432-434 | Severidade: P1
- [CAMP-192] Persista rascunho do wizard (passo, nome, conexão, origem, variantes) em sessão local e restaure-o ao reabrir, com aviso de rascunho restaurado | Atual: reset só na próxima abertura, sem persistência — CampaignsPage.tsx:177-195 | Severidade: P1
- [CAMP-193] Mantenha ordenação, filtro de status do detalhe e paginação de destinatários fora da URL, mas restaure o scroll da lista ao fechar o detalhe | Atual: ordenação e filtro em estado local/ref — CampaignsPage.tsx:210-223 | Severidade: P2
- [CAMP-194] Ao fechar o detalhe, devolva a lista ao mesmo scroll e foco da linha de origem | Atual: sem restauração normatizada — CampaignsPage.tsx:165-175 | Severidade: P1
- [CAMP-195] Trate Back com wizard aberto como saída do Sheets com confirmação de descarte (seção 12), nunca como perda silenciosa | Atual: wizard fora da URL, Back sai sem aviso — CampaignsPage.tsx:637,1047 | Severidade: P0
- [CAMP-196] Ao abrir `Nova conexão` aninhada dentro do wizard, devolva foco e estado do wizard intactos ao fechar, com a conexão nova já selecionável | Atual: Sheet aninhado dentro do Sheet de campanha — CampaignsPage.tsx:637,1047,1055 | Severidade: P1
- [CAMP-197] Ancorie a seleção de destinatários em estado estável por id, nunca em posição de página recarregada | Atual: append paginado sem âncora de URL — CampaignsPage.tsx:539-558,1219-1222 | Severidade: P1

## 12. Destrutivo e seguro

- [CAMP-198] Exija revisão completa (CAMP-102) antes de `Criar campanha e iniciar envios`, com nome, conexão legível, contagem de destinatários, limite tabular, fuso e variantes | Atual: revisão textual sem confirmação extra — CampaignsPage.tsx:656,1025-1037 | Severidade: P0
- [CAMP-199] Some à revisão uma linha de consequência `Ao iniciar, a campanha envia até n mensagens hoje para a conexão X` com todos os números tabulares | Atual: revisão sem frase de consequência — CampaignsPage.tsx:1030-1036 | Severidade: P1
- [CAMP-200] Dê feedback causal imediato a `Pausar` e `Retomar`: status muda na hora, spinner no botão e `role=status` confirmando a inversão | Atual: pausar/retomar imediatos e recarregam lista e detalhe — CampaignsPage.tsx:125,133,440-458 | Severidade: P1
- [CAMP-201] Não feche a edição do detalhe antes da resposta: só zere `editing` após sucesso, mantendo erro dentro do Sheet | Atual: `editing` zerado antes do await, erro atrás do Sheet — CampaignsPage.tsx:689-694,535 | Severidade: P0
- [CAMP-202] Mantenha erro de salvar, pausar e retomar dentro do Sheet do detalhe, com `Tentar novamente`, nunca só no `pageError` da página oculta | Atual: erros no pageError descartável — CampaignsPage.tsx:535,600-605 | Severidade: P0
- [CAMP-203] Desfazer remoção de variante por 5s com nome da variante no banner, ou confirmar quando houver texto | Atual: remoção imediata sem desfazer — CampaignsPage.tsx:1002,1177 | Severidade: P1
- [CAMP-204] Confirmar descarte ao cancelar edição com alterações, com botões `Descartar alterações` e `Continuar editando` | Atual: cancelar descarta sem confirmar — CampaignsPage.tsx:1098,1191 | Severidade: P1
- [CAMP-205] Confirmar descarte ao fechar wizard com qualquer campo preenchido, por overlay, Esc, X ou Cancelar, preservando o rascunho de CAMP-192 | Atual: fechar descarta formulário inteiro sem aviso — CampaignsPage.tsx:637, Sheet.tsx:93-96 | Severidade: P0
- [CAMP-206] Ao limpar a seleção de contatos, confirme com a contagem afetada `Limpar n contatos selecionados?` e ofereça desfazer por 5s | Atual: clique zera seleção sem undo — CampaignsPage.tsx:944, DataTable.tsx:471-475 | Severidade: P1
- [CAMP-207] Nunca use `confirm()` nativo; confirmações sempre em Sheet com foco inicial no botão seguro | Atual: nenhuma confirmação nativa nas telas — CampaignsPage.tsx:656-705 | Severidade: P2
- [CAMP-208] Rotule a ação destrutiva de desfazer descarte como `Desfazer` com o objeto nomeado, nunca ambíguo | Atual: undo genérico sem nome normatizado em Campanhas — CampaignsPage.tsx:944 | Severidade: P2
- [CAMP-209] Ao bloquear a campanha, mostre data de desbloqueio em texto no detalhe e na lista, com `formatDate` único de CAMP-037 | Atual: nota consta só no detalhe e title na lista — CampaignsPage.tsx:469,1134 | Severidade: P1
- [CAMP-210] Preserve `criar` indisponível sem permissão com explicação visível e sem abrir wizard quebrado | Atual: permissão só muda a descrição do vazio — CampaignsPage.tsx:611 | Severidade: P1
- [CAMP-211] Ao falhar `Criar e iniciar`, abra o passo com erro mantendo todos os dados preenchidos e foco no resumo do erro | Atual: erros via `errorMessage(e)` sem foco normatizado — CampaignsPage.tsx:377,387,436 | Severidade: P1
- [CAMP-212] Ao retomar campanha bloqueada, mostre `Falta: aguardar o desbloqueio em {data}` em vez de botão mudo | Atual: retomar sem estado de bloqueio normatizado — CampaignsPage.tsx:111-133,469 | Severidade: P1
- [CAMP-213] Limite o teto de 5 variantes com texto visível também na revisão, contando apenas variantes não vazias | Atual: teto implícito sem texto na revisão — CampaignsPage.tsx:1030-1036 | Severidade: P2
- [CAMP-214] Anuncie conclusão do carregamento de destinatários `n de total carregados` em `role=status`, sem mover o foco | Atual: load-more sem live normatizado — CampaignsPage.tsx:1219-1222 | Severidade: P2
- [CAMP-215] Preserve filtros e ordenação ao pausar, retomar e salvar, sem remontar a lista do topo | Atual: sucesso recarrega lista e detalhe — CampaignsPage.tsx:440-458 | Severidade: P2
- [CAMP-216] Substitua `Descartar` do pageError por `Tentar novamente` primário e `Dispensar` secundário, mantendo o erro legível até uma das duas ações | Atual: só `Descartar` no erro inline — CampaignsPage.tsx:600-605 | Severidade: P1
- [CAMP-217] Ao remover a única variante válida, bloqueie a remoção com `Falta: manter ao menos 1 variante com texto` | Atual: remoção livre mesmo da última variante — CampaignsPage.tsx:1002,1177 | Severidade: P1
- [CAMP-218] Identifique a campanha ativa no detalhe por nome no título do Sheet, com status e conexão no subtítulo visível | Atual: meta chip com status e conexão — CampaignsPage.tsx:1133 | Severidade: P2
- [CAMP-219] Nunca dispare envio a partir da revisão sem variantes, destinatários e contagem confirmados na mesma tela | Atual: proteção é apenas revisão textual — CampaignsPage.tsx:1025-1037 | Severidade: P0
- [CAMP-220] Ao salvar a edição do detalhe, confirme com `role=status` o nome e o limite salvos, sem fechar antes da resposta de CAMP-201 | Atual: edição fecha antes do await concluir — CampaignsPage.tsx:689-694 | Severidade: P1
