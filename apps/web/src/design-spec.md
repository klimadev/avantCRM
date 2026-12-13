# Spec World-Class — Conexões, Campanhas e Caixa de Entrada (avantCRM)

**Princípio único:** o usuário sempre sabe o que fazer, por quê está travado (se estiver), e o que aconteceu depois que agiu — confiança de sistema de primeiro mundo em ≤3 segundos por tela.

**Padrão-ouro:** Linear/Vercel (Web Interface Guidelines) + WCAG 2.2 AA + identidade avantCRM (`#FA541C`, Plus Jakarta Sans/JetBrains Mono, densidade operacional, ícones autorais `Icon.tsx`, anti-modal → Sheet).
**Base de evidência:** relatório exaustivo do scout m1 (`agent://SpecificPartridge`, 588 linhas, 12 dimensões, 200+ pontos `arquivo:linha`) sobre o código atual pós-remake. Nada aqui é opinião sem linha — cada spec carrega sua evidência.

## Números

| Fatia | Specs | P0 | P1 | P2 | Positivas (✓ manter) |
|---|---|---|---|---|---|
| Conexões + base compartilhada | 172 | 22 | 83 | 67 | 67 |
| Campanhas | 220 | 34 | 107 | 79 | 34 |
| Caixa de Entrada | 210 | 13 | 79 | 118 | 84 |
| **Total** | **602** | **69** | **269** | **264** | **185** |

> 185 specs são "✓ manter" — o padrão que já está certo e não pode regredir (foco global, aria em sheets, retry na bolha, banners com tokens). As outras 417 são correções.

## Matriz priorizada — os 15 mais graves (P0 primeiro)

| # | Spec | Problema em 1 frase | Sev |
|---|---|---|---|
| 1 | INBOX-097 | Composer nasce desabilitado: textarea `disabled={!canSend}` impede digitar a 1ª letra | P0 |
| 2 | CONEX-…/Nova:65 | Sheet trava após 1º erro: primário `disabled={errors}` e `onChange` nunca limpa | P0 |
| 3 | Conexões delete | DELETE imediato sem confirmação; "Desfazer" recria só `name+instance` (novo id, sem cor/telefone) | P0 |
| 4 | CAMP-103/104/105 | Wizard só desabilita "Próximo" sem dizer o que falta (`canProceed` mudo) | P0 |
| 5 | CAMP-114/115 | Dropzone CSV `role=button` sem teclado nem drag-and-drop | P0 |
| 6 | CAMP-088 | Contadores do resumo só em `title=` (hover-only, invisível a teclado/leitor de tela) | P0 |
| 7 | CAMP-154 | `id="sheet-title"` estático duplicado com Nova Conexão aninhada na campanha | P0 |
| 8 | CAMP-201/202 | Edição da campanha fecha antes do `await`; erro cai atrás do Sheet | P0 |
| 9 | CAMP-205 | Fechar wizard (overlay/Esc/X) descarta tudo sem confirmação de unsaved changes | P0 |
| 10 | CAMP-109 | Limite diário: digitar vazio vira `10` no ato (clamp no `onChange`) | P0 |
| 11 | INBOX-199 | Falha de envio limpa draft/anexos/citação antes da confirmação: texto some | P0 |
| 12 | INBOX-169/186 | Polling limpa seleção+mensagens se a conversa sai da 1ª página | P0 |
| 13 | INBOX-129 | Tablist de canais: `aria-selected`+`aria-pressed`, sem setas/Home/End, sem tabpanel | P0 |
| 14 | INBOX-130 | `role=option` órfão sem `role=listbox` pai | P0 |
| 15 | INBOX-057 | Canal ativo sem estilo (`.is-active` não casa `.inbox-chip`): só o dot muda | P0 |

Convergência com a crítica cega anterior (Gestalt/Emil/Norman/Nielsen/Rams): **estados que prendem · estados que não se veem · erros que não se leem**. Os P0 são exatamente isso — funcionais, não cosméticos.

## Ordem de implementação recomendada (waves)

**Wave 1 — destrava o uso (P0 funcionais, ~1 sessão):** INBOX-097, INBOX-098, INBOX-199, CONEX/Nova erro-sem-limpar, delete com confirmação nomeando a conexão + undo que restaura DTO completo, CAMP-109 (limite), CAMP-201/202 (edição não fecha no erro), CAMP-154 (`useId` no Sheet), CONEX-005 (tokens `--ink-600/300` faltantes).

**Wave 2 — o usuário sempre sabe onde está (P1 estruturais):** `.is-active`/`.inbox-badge` do switcher (INBOX-057), tablist correto (INBOX-129), listbox/aria-current (INBOX-130), contadores com rótulo visível (CAMP-088), `Falta:` inline no wizard (CAMP-103–105), dropzone teclado+drag (CAMP-114/115), contraste/piso 11px em badges e metadados (CAMP-064/065, INBOX tipografia), mídia sem cursor mentiroso e sem crop (INBOX-153/155), erro por campo com `.field-error` definida + foco no 1º erro.

**Wave 3 — confiança e polimento (P1/P2 long tail):** tokens completos no `:root` (mono/espaço/raio/z), hex crus → tokens, `Intl` em números/datas/tamanhos, plural/caps de badge únicos, `…` em vez de `...` nos busy de Campanhas, copy (sentence case única, "Preview"→"Pré-visualizar", placeholder sem ano fixo), hover/focus/disabled em todo componente, prefers-reduced-motion único (apagar blocos locais duplicados), Sheet: seguir o dedo (transform contínuo, sem animar `height`, easing `--ease-out-expo`, sem `backdrop-blur`), URL para filtro/busca/conversa/step, virtualização/memo nas listas quentes.

## Como usar este documento

- **IDs estáveis:** `CONEX-###`, `CAMP-###`, `INBOX-###` — cite-os em PRs/commits (`fix(inbox): INBOX-097 textarea nunca desabilitado por draft vazio`).
- **Detalhe por tela:** `design-spec-conexoes.md`, `design-spec-campanhas.md`, `design-spec-inbox.md` (este arquivo é o índice + matriz).
- **Verificação:** cada spec traz `Atual:` com `arquivo:linha` — re-auditar = re-grepar a linha, não re-ler a tela inteira.

## Assinatura visual + sistema de elevação/motion (elevação 12/12)

**Assinatura única escolhida: trilho laranja ancorado à esquerda do item ativo** (`--signature-rail-width: 3px`, `--orange-500`). Motivo: já era a geometria da sidebar (`.nav-rail`, DESIGN.md §5 "indicador laranja de 3px no item ativo") — elevar = repetir a mesma geometria com disciplina, não inventar gesto novo. Aplicada em: `.nav-rail` (sidebar, scaleY .6→1, 150ms), `.inbox-chip-indicator` (ChannelSwitcher, desliza 200ms ease-out-expo ao trocar de canal) e `.step.active .step-label` (wizard de Campanhas, trilho sob o rótulo). Um gesto repetido = identidade; trinta gestos = ruído. Candidatos rejeitados: ponto de status como anel duplo (já é linguagem de estado, não de seleção — misturar confundiria) e notch do Sheet (só mobile, invisível no desktop onde o usuário trabalha).

**Sistema (tokens em `styles.css:root`, estendidos — não duplicados):**
- Profundidade derivada de luz quente (`rgba(60,38,20,…)`), multi-camada curta+longa: `--shadow-rest` (cards/painéis em repouso: `.metric-card`, `.panel`, `.conexoes-panel`, `.campaigns-summary/panel`, bolhas `.inbox-bubble`, chip ativo), `--shadow-raised` (`.drawer`/`.modal` legados + hover de card; Sheet desktop usa `--shadow-sheet` projetada p/ a esquerda), `--shadow-floating` (`.shell-popover`, `.shell-command`, `.tooltip`, `.chart-selection`). Nada de sombra decorativa em elemento estático além do repouso.
- Motion com física 150–250ms `cubic-bezier(0.16,1,0.3,1)`: press `.button:active` scale .97 (150ms), `.inbox-send:active` idem, entrada do Sheet já era 200ms ease-out-expo (mantida), indicador do ChannelSwitcher 200ms, count-up de KPI/resumo 600ms máx (`lib/useAnimatedNumber.ts`, só montagem/mudança), etapa do wizard assenta scale .92→1 em 200ms, popovers entram translateY(-4px) scale .98 em 150ms, banners de sucesso `successIn` 200ms. Tudo sob o ponto único `@media (prefers-reduced-motion: reduce)` em `styles.css` (estado final direto; o hook também checa a media query).
- Tipografia com tensão: título de página 20px/800 −0.02em, KPI 26px/800 −0.02em tabular, resumo de Campanhas 28px, cabeçalhos de painel 15px/800 −0.02em. Escala rem aprovada mantida (sem fluid clamp); uma família (Jakarta/JetBrains).
- Cor com papel: superfícies aquecidas (`--bg-canvas #fdfcfb`, `--bg-sidebar #f7f4f0`, `--border #eae3da`…) coerentes com o laranja; laranja segue só em ação/seleção/estado, nunca decoração.

## Intenção por componente (rodada 12/12 — limpeza/herança)

Cada elemento visível tem 1 motivo declarado: o que o usuário decide/faz graças a ele e por que está naquela posição. Comentários equivalentes junto ao código: `Sheet.tsx`, `NovaConexaoSheet.tsx`, `EditarConexaoSheet.tsx`, `InboxComposer.tsx`, `Ui.tsx` (EmptyState/ErrorState), `Layout.tsx` + `styles/shell.css` (sidebar DEV), `styles/inbox.css` (vazios), `ConexoesPage.tsx`/`CampaignsPage.tsx` (cortes), `InboxPage.tsx` (empty/busca).

### Sidebar — itens DEV (`Layout.tsx`, `shell.css`, `lib/dev-routes.ts`)
- Ícone + label (1 linha, nowrap/ellipsis): reconhecer o destino sem adivinhar; posição fixa na navegação = ponto de referência corporal.
- Badge `DEV` neutro (`--bg-subtle`/`--ink-*`, nunca âmbar): sinaliza "em desenvolvimento" sem ler como alerta/erro.
- Sem acesso (`button.nav-item-dev-locked`, `aria-disabled`, tooltip "Funcionalidade em desenvolvimento"): item inerte visível como desligado (opacidade/not-allowed), para não prometer clique que não entrega. Com acesso: link normal clicável.

### Conexões (`ConexoesPage.tsx`, `conexoes.css`)
- Título da página + botão primário "Nova conexão" (toolbar): ação única dominante; título nomeia a tela (o subtítulo da topbar já diz a função — subtítulo local cortado por duplicar).
- Cards/panel da lista: agrupar linhas por proximidade; sem card decorativo por linha — a tabela decide.
- Colunas Nome/Dono, Instância (mono), Telefone, Status (pílula ponto+label): cada uma responde 1 pergunta (quem é / chave técnica / número / está viva?). Coluna "Tipo=WhatsApp" removida: constante em todas as linhas, não decidia nada.
- Ações por linha (Editar/Sincronizar/Remover, menu): operações sobre aquela conexão, junto à linha — objeto e ação próximos.
- Undo/restore banners: confirmar efeito + permitir reverter erro destrutivo; ficam acima da lista porque o efeito é na lista.
- Empty state: dizer o que falta + botão primário "Criar conexão" (mesma ação da toolbar, sem competir: só aparece sem dados).
- Sheet Nova/Editar: ver `NovaConexaoSheet.tsx`/`EditarConexaoSheet.tsx` (2 identificadores; cor = reconhecimento visual; sincronizar número = obter o dado que falta). Rodapé: 1 primário + Cancelar secundário, sempre no mesmo lugar (memória muscular do polegar).

### Campanhas (`CampaignsPage.tsx`, `campaigns.css`)
- Summary (total + contadores por status com label visível): responder "quantas e como vão" em 1 olhar, antes da lista; contadores com texto (não só `title=`) porque hover não existe no teclado.
- Painel "Campanhas" + primário "Nova campanha": nomear a lista e a ação de criar; nota de permissão junto ao botão que ela desabilita (proximidade decisão↔consequência).
- Status badge / bloqueada-até (inline na célula): estado que muda a decisão (pausar/retomar/esperar), colado ao nome.
- Empty state: o que falta + "Criar campanha" primário (desabilitado com o mesmo texto quando sem permissão — a ausência da ação também é informação).
- Wizard: step-indicator = onde estou/falta; cada passo 1 decisão; agrupamentos label+input+erro+helper no `.field` (decisão conjunta); dropzone = única entrada do arquivo (teclado+drag); amostra CSV = provar que o arquivo serve antes de avançar; preview de variantes = ver o texto final com interpolação antes de enviar; revisão + consequência numérica = confirmar custo real antes do irreversível; rodapé: "Falta:" junto ao botão que habilita (nunca longe), 1 primário por passo.
- Detalhe: meta/stats = acompanhar envio sem abrir outra tela; Editar (quiet) não compete com Pausar/Retomar (primário do rodapé); destinatários + filtro + carregar mais = auditar resultado por status.
- Sheets aninhados (Nova conexão dentro do wizard): criar a conexão que falta sem perder o rascunho da campanha — motivo de existir neste ponto exato.

### Caixa de Entrada (`InboxPage.tsx`, `inbox.css`, `InboxComposer.tsx`, `ChannelSwitcher.tsx`)
- Busca (type=search): filtrar conversas; × nativo limpa (botão manual removido por duplicar a função nativa); sem placeholder repetindo o label.
- Channel switcher (chips por conexão + "Todas"): trocar o canal sem perder a lista; chip ativo visível (INBOX-057) porque o canal errado envia pelo número errado.
- Lista de conversas (avatar/nome/prévia/hora/não-lidas): reconhecer e priorizar; não-lida em evidência porque é o que espera ação.
- Thread: bolhas + dia + ações (citar/reagir/retry) junto à mensagem — objeto e ação próximos; vazio de conversa = ponto de partida ("selecione/envie o 1º").
- Composer: ver `InboxComposer.tsx` — citação/anexos junto ao texto (o que será enviado), Enviar primário único, contador/motivo sem competir.
- Lightbox (Sheet full): ampliar mídia sem perder a conversa (contexto volta com Fechar) — por estar em Sheet, não modal empilhado.
- Vazios: sem-conexão = bloqueio + única saída (link primário para Conexões), compacto/centrado (sem ícone de alerta: nada criado não é erro); sem-conversa/selecione = instrução de 1 passo; erro/banners com retry = falha nomeada + recuperação no mesmo lugar.

### Corte (12/12) — removido por duplicado/decorativo
Subtítulos que repetiam a topbar (Conexões/Campanhas), subtítulos de passo que repetiam o título do passo (Conexão/Origem/Revisão), helper de variantes duplicado do placeholder, placeholder de busca repetindo o label, botão "Limpar busca" duplicando o × nativo, coluna Tipo constante, ícone `target` do summary, ícone `deal` genérico do EmptyState, ícone `warning` no vazio sem-conexão, paleta âmbar do badge DEV/itens DEV (→ neutro), e todo `dark:` do Tailwind nos Sheets das 3 telas (app é light-only por tokens; o `dark:` resolvia por SO e escurecia o painel). Nada com motivo real foi cortado — nesses casos a intenção foi declarada no código.

## Intenção por componente — varredura total 12/12 (todas as telas)

Cada tela abaixo foi visitada logado (limawebvision@gmail.com) em 2026-12-12, com screenshot antes/depois em `sweep-2026-12-12/`. Motivo declarado = elemento fica exatamente assim por esta razão; `removido:` = sem motivo claro; `DECIDIR:` exige decisão de produto (não removido).

### Topo global (todas as telas) — `Layout.tsx`, `shell.css`, `TaskDock.tsx`, `NotificationsBell.tsx`, `CommandPalette.tsx`
- Título/subtítulo da página (topbar): nomear a tela + função em 11px; subtítulo some <620px porque o título já nomeia e o espaço é do polegar.
- Pill do cronômetro (`shell-task-trigger`): tempo da tarefa atual em mono tabular; sem tarefa, `00:00:00` + ponto (estado parado legível; chevron removido quando não há título — não prometer acordeão vazio). Toggle reprodução/pausa 23px à direita = parar sem abrir o popover.
- Popover do cronômetro: tarefa atual + progresso 4h + Pausar/Retomar (primário) · Concluir · Detalhes (quiet) — 1 primário; trocar tarefa abaixo. Esc fecha (corrigido: antes só o scrim fechava).
- Sino + badge laranja: não-lidas (notificações + releases) num contador único; popover separa Sistema (notificações) de Novidades do sistema (releases) porque as ações diferem (ler vs. abrir histórico). Esc fecha (corrigido).
- Pill de escopo: `Todos os dados/Sua equipe/Seus registros` (nunca o código ALL/TEAM/OWN) — declara o alcance sem exigir tradução.
- Avatar/menu da conta: identidade + papel/escopo/versão + Sair (destrutivo só no menu, nunca na barra). Esc fecha (já existia).
- Busca `Buscar… Ctrl+K` (sidebar): atalho global; foco com anel laranja completo no controle (corrigido). Paleta: input com anel inset no foco, ↑↓/Enter/Esc no rodapé.
- Sidebar: marca + Operação/Console (super-admin troca de plano) + navegação 1 linha (nowrap/ellipsis) + escopo + usuário/logout. `Área de trabalho` (removido: `Workspace`, inglês sem função). DEV = neutro (já declarado).

### /login — `LoginPage.tsx`
- Split: esquerda institucional sem ação (contexto/marca), direita = única porta (formulário). Sem scroll em desktop.
- Removido: ícone-seta decorativo do heading (sem função/decisão) e copy `workspace` → `Use seu e-mail e senha para entrar.`
- Erro 401: `E-mail ou senha incorretos…` em alerta com ícone warning (erro real nomeado + próximo passo). Foco laranja nos inputs; olho mostra/oculta a senha (aria-label dinâmico).
- `Sessão protegida por cookie seguro.` 11px (contraste AA): confiança sem competir com o primário Entrar.

### /dashboard — `DashboardPage.tsx` (estado vazio sem negócios, usuário dev sem dados)
- Ferramenta `Resumo consolidado do seu escopo` + `Atualizar` (secundário): período é fixo (sem seletor) — texto declara o escopo em vez de simular filtro inexistente.
- `Primeiros passos` (removido: checklist estático com 5 ações iguais competindo, conclusão por `len` de lista): substituído pelo guia dinâmico abaixo.
- Empty `Você ainda não tem negócios` + primário `Criar primeiro negócio` (corrigido: classe `button` nua rendia cinza sem variante). Com dados (código): KPIs (vendas/receita/produtos/conversão) + score gauge + vendas/mês + heatmap + canais — cada painel 1 pergunta; secundários silenciosos para não disputar com o score.

### Onboarding do Dashboard — `components/onboarding/DashboardOnboarding.tsx`, `lib/onboarding.ts` (guia dinâmico parcial)
- Card no topo do Dashboard (nunca modal/tooltip-tour): o usuário está na tela de entrada; prender a atenção num overlay disputaria com o trabalho real.
- Título `Comece por aqui` (saldo zero) / `Continue configurando` (saldo parcial): orienta a ação sem fingir que veterano recomeça do zero.
- Barra fina + `X de Y do caminho principal`: progresso do núcleo, não pontuação — responde "quanto falta do essencial" sem gamificar.
- Próximo passo único em destaque com trilho laranja (assinatura do item ativo), número, título imperativo, "para que serve" (≤2 linhas) e "agora" concreto: 1 primário por vez porque a ordem é de dependência — dois CTAs simultâneos convidariam a pular etapa que não existe ainda.
- `Ver tudo`/recolher: a lista inteira fica a um clique, não empurrada na cara de quem acabou de chegar.
- Lista compacta: concluídos com check (prova do que já foi feito — veterano parcial vê só o que falta à frente), pendentes seguintes atenuados mas visíveis (o caminho continua legível sem competir com o próximo passo).
- Dispensa (`×`, `Ocultar por agora`, chave `avantcrm:onboarding:<userId>`): sair do guia sem perder o caminho — volta quando houver passo novo? Não: persiste por usuário; conta completa nunca vê o card (sem troféu decorativo ocupando espaço).
- Passos de expansão (WhatsApp/campanha/inbox) só quando a rota está liberada (dev-route) e a permissão do CTA existe: passo sem acesso é omitido, nunca CTA morto. Campanha/inbox sem conexão = item visível com o motivo ("conecte um WhatsApp primeiro"), sem ação — a dependência fica declarada, não escondida.
- Loading = skeleton do tamanho do card (sem layout shift); erro da fonte de progresso = card some em silêncio (o Dashboard não quebra por causa do onboarding — DECISÃO registrada).
- Removido junto: `OnboardingChecklist` (checklist estático de `Ui.tsx`) e `Spotlight` (tour preso ao score, órfão após a troca — o score volta a ser só gauge).

### /funnel — `FunnelPage.tsx`
- Toolbar: seletor de funil + busca + situação (Em andamento/Encerrados/Todos) à esquerda; Configurar (secundário) + Novo negócio (primário, desabilitado com motivo `Crie um funil antes…` quando não há funil — corrigido: antes clicável para um beco).
- Empty sem funil + primário `Criar primeiro funil` (corrigido: mesmo rótulo duplicado da toolbar).
- Drawer Configurar funis (480→1240px via `:has`): lista de funis à esquerda (escolher) + etapas/guardas à direita (editar o escolhido); intro 58ch legível; vazio compacto centrado (sem altura morta).

### /tasks — `TasksPage.tsx`
- Header local só com o subtítulo (removido: H2 `Minhas Tarefas` duplicado do título da topbar) + primário `Nova tarefa`.
- Toolbar: Ontem/Hoje/Amanhã (segmentado escuro no ativo) + date picker + Cronograma/Lista — data e forma de ver são as 2 decisões da tela.
- `Dia selecionado: sábado, 12 de dezembro` 11px tabular (removido: capitalize forçava `De` maiúsculo em pt-BR).
- KPIs do dia (total/concluídas/em andamento/tempo) + empty compacto `Nenhuma tarefa neste dia` + `Agendar tarefa`. Modal Nova tarefa alargado para 560px (6 campos sem espremer).

### /finance — `FinancePage.tsx`, `FinanceGauge.tsx`
- KPIs: Pipeline aberto/Faturado/Ticket médio/Conversão, cada um com detalhe + selo (`Abertos/Ganhos/Média ativa/Taxa de conversão` — removidos: selos-eco `Em andamento/Fechados/Ativo/Taxa` que repetiam o detalhe).
- Gauge `Saúde do pipeline`: prontidão 0–100 (`0–100` substitui `Score real`; removido: `guards`/`prontidão média dos guards` — jargão sem tradução).
- Distribuição por etapa (`Valores atuais` substitui `Valores reais`) + saúde (acima da média / parados ≥3d com alerta laranja só quando há risco).

### /team — `TeamPage.tsx` e painéis
- Abas Visão geral/Equipes/Cargos & Permissões/Convites (tablist com teclado) + ações Novo convite (secundário) / Nova equipe (primário): 1 primário.
- Convites: sem itens, só o CTA do empty (removido: botão do header duplicado competindo); com itens, header ganha Criar convite.
- Escopo sempre legível (`Todos os dados · Nível 4`, nunca `ALL · Nível 4`) em membros/equipes/seletores de cargo.
- Modal Convidar membro (Modal 430px): e-mail + cargo + equipe; primário Gerar convite. Cargos: escopo por rádio com consequência escrita; Dono protegido/lock.

### /contacts — `ContactsPage.tsx`
- Resumo (total + Leads/Clientes) + busca + filtro por tipo + atualizar (ícone com tooltip): filtrar sem sair da lista.
- Coluna Responsável legível (removido: UUID `ownerId` cru com title — nenhum usuário sabe quem é; DTO não traz nome, ver DECIDIR-4).
- Empty `Nenhum contato por aqui` + primário para a Base (única saída: o cadastro vive em /base).

### /base — `BasePage.tsx`
- Abas Contatos/Empresas (PJ)/Produtos/Negócios + busca/filtro/exportar CSV (primário só em Contatos/Negócios, onde exporta) + atualizar ícone.
- Removido: nota permanente `Arquitetura clara:` em todas as abas (explicação sem ação; a regra empresa→contato já está no empty de Contatos e nos placeholders dos formulários).
- Rodapé `Mostrando apenas os registros do seu escopo de acesso.` (mesma frase dos stubs de tabela).

### /conexoes, /campanhas, /inbox — ver seções acima (3 telas-objeto)
- Nada novo além do já declarado; inbox: CTA do vazio = `Criar conexão` (corrigido: `Ir para Conexões` repetia o texto e não dizia a ação).

### /novidades — `ReleasesPage.tsx`
- Cabeçalho versão atual + filtros Todas/Novidades/Melhorias/Correções/Segurança + linha do tempo (spark = em uso, flag = anterior). Cada release: categorias com contagem. Sem defeito objetivo; datas/horas 11px tabular já corrigidas no sino.

### /platform (Console SaaS) — abas Financeiro/Empresas/Convites/Auditoria
- Cada aba: título + descrição da decisão da aba + Atualizar; tabelas com cotas (barra + `x/y %` tabular 11px). Plano exibido é texto livre do tenant (ver DECIDIR-3 — dado `90` é cadastro, não defeito de UI).

### DECIDIR (produto — não removido, só defeito objetivo corrigido)
1. Sidebar: logout só-ícone duplicado com Sair do menu da conta — opções: (a) manter ambos (atalho + menu), (b) remover o ícone da sidebar. Manter por ora: atalho de sessão é motivo real.
2. Topbar: pill de escopo duplica o card `Escopo de acesso` da sidebar — opções: (a) remover a pill, (b) remover o card. Manter ambos por ora.
3. Platform: valor de plano `90` em Empresas/Convites — corrigir o dado no backend/cadastro (plano livre `minLength 2` aceita número); UI não inventa rótulo.
4. Contacts/Bases: `ownerId` sem nome no DTO — expor `ownerName` no contrato (backend) para a coluna Responsável mostrar pessoa, não cargo genérico.
5. Login/OAuth: nenhum botão social existe — se entrar no roadmap, primário social ao lado de Entrar (hoje: sem motivo).

## Decisões fechadas — varredura visual total (12/12)

Resolução dos 5 itens `DECIDIR` acima, aplicada com a opção mais simples de manter:

1. **Logout único — sidebar.** Um só caminho: o botão-ícone junto à identidade no rodapé da sidebar (`handleLogout` em `Layout.tsx`). Removido `Sair da conta` do menu do avatar, que hoje só mostra identidade/papel/escopo/versão. Sem confirmação nova — o handler existente é o único.
2. **Escopo único — topbar.** Mantida a pill `Todos os dados/Sua equipe/Seus registros` da topbar (fonte única `formatDataScope()` de `lib/format.ts`); removido o card `Escopo de acesso` da sidebar. A informação exclusiva do card (o rótulo Escopo de acesso) foi para o `title`/`aria-label` da pill — nada se perde.
3. **Plano `90` — BLOQUEADO (dado, não UI).** Plano é texto livre do tenant/convite (`schema.ts` `tenants.plan`, `invites.plan`; `seed.ts` só tem `Enterprise`/`Starter`). Em produção só `OLJ CESTAS` (`tenant-9e3e57e9a43f3b9a`, convite `inv-1615e34918e93fc8` criado por Marcelo em 2026-12-08) está com `plan='90'`, `trial_days=30`, `max_users=5`, `max_deals=1`. Não dá para saber se `90` é nome abreviado, preço (R$ 90) ou erro de digitação — as 3 fontes (schema/seed/banco+auditoria) não trazem o nome canônico desse tenant. Não inventar rótulo na UI nem mapear no frontend. Correção exige decisão humana sobre o plano dessa empresa (renomear o cadastro via Console SaaS ou dado) e, se virar regra, validação no cadastro do convite.
4. **Responsável real em Contatos.** `ownerName: string | null` no `ContactDto` (contracts), populado no backend a partir do usuário dono no mesmo tenant (`contacts.service.ts` list/profile/create; `deals.service.ts` hydrate). A coluna Responsável usa o nome real; sem dono (usuário removido/outro tenant) cai para o rótulo genérico `Responsável` — nunca UUID nem string vazia.
5. **Login sem OAuth.** Método único e-mail/senha até haver demanda enterprise de SSO. Sem botão social, sem placeholder desabilitado na UI. Nenhuma mudança visual no login.

## Sistema de Sheets/Gavetas — contrato visual único (2026-12-13)

Toda superfície flutuante sobre a página segue UM contrato. Tokens em `styles.css:root` (`--sheet-*`); anatomia em `Sheet.tsx` + classes `.sheet-*`. Superfície = `<Sheet>` (Drawer/Modal legados removidos na migração de 2026-12-13 — ver inventário abaixo). Blur/backdrop-filter proibido em qualquer scrim — só cor.

### Tokens e portes (desktop)
| Token | Valor | Porte | Usos |
|---|---|---|---|
| `--sheet-width-sm` | 400px | confirmação / form curto | Remover conexão |
| `--sheet-width-md` | 480px | formulário padrão | Nova/Editar/Parear conexão, Nova empresa/produto/contato, Nova equipe, Editar membro, Convidar membro |
| `--sheet-width-lg` | 600px | wizard / detalhe rico / form longo | Wizard + detalhe de Campanhas, Agendar tarefa, Editar empresa (Console), Gerar convite de empresa |
| *(sem token)* | `100dvw × 100dvh` | lightbox flush total (C) | Lightbox do Inbox (`width="full"`) |
| `--sheet-scrim` | `rgba(17,19,21,.32)` | scrim único | Sheet, CommandPalette |
| `--sheet-radius` | 16px | painéis | Sheet/CommandPalette |
| `--sheet-enter` / `--sheet-exit` | 200ms / 150ms | entrada/saída do painel, ease-out-expo | — |
| `--sheet-step-enter` | 180ms | troca de etapa interna (B) | `.sheet-step-enter(--back)` |
| `--shadow-sheet` | sombras p/ a esquerda | flush à direita (A/B) | `.sheet-panel-desktop` |
| `--sheet-pad-inline` / `--sheet-pad-block` | 18px / 16px | header, corpo, rodapé | todos os portes (14px <768px) |

- **Regra fechada desktop — UMA regra só (2026-12-13, substitui a ilha flutuante entre margens): desktop NUNCA flutua com margem nos 4 lados, nunca é modal/ilhas centralizada.** Toda gaveta é **ancorada à direita, flush** (`top:0; bottom:0; right:0`), conectada à viewport/app; scrim único sem blur com padding de palco **0** (overlay não afasta painel nenhum). Entrada `translateX(28px)` + fade 200ms (`--sheet-enter`, ease-out-expo; só transform/opacity), saída 150ms (`--sheet-exit`). Largura sempre `min(token, 100vw)` — sem `2*margem`. Tokens `--sheet-margin`/`--sheet-margin-full` **removidos** (só alimentavam a ilha; nenhum outro uso). CommandPalette segue floating documentado (fora do escopo: não é gaveta). O `Modal` legado (sem usos) segue como está — não é gaveta.
- **Variante A — gaveta normal de itinerário (padrão, maioria):** flush à direita altura-cheia (`height:100dvh`), radius **só nos cantos esquerdos** (`border-top-left/bottom-left: var(--sheet-radius)`), sombra `--shadow-sheet` projetada **p/ a esquerda** (única borda exposta). Anatomia intacta: header fixo, corpo com scroll único, rodapé fixo colado no `bottom`. Larguras sm 400 (confirmações), md 480 (forms/detalhes), lg 600 (detalhe rico). Critério: fluxo de uma tela / form / detalhe.
- **Variante B — superfície imersiva / workbench (mesma gaveta trocando o miolo, nunca overlay sobre overlay):** mesma âncora flush, mais larga quando o miolo pede (lg 600; `FunnelConfigDrawer` 1240px via `:has(.funnel-config-workbench)` — única acima de `lg`, só a largura é especial). **Transição interna de etapa:** ao trocar passo/tela dentro do Sheet, o miolo novo entra com `.sheet-step-enter` (avançar: slide da direita) / `.sheet-step-enter--back` (voltar: slide da esquerda), 180ms (`--sheet-step-enter`, ease-out-expo), re-disparada por `key` por etapa; stepper/rail existente indica a posição. Sob `prefers-reduced-motion` o ponto único global zera (troca instantânea). Critério: fluxo multi-etapa ou workbench denso — wizard de Campanhas, Parear conexão, `CreateDealDrawer`, `FunnelConfigDrawer`.
- **Variante C — lightbox (porte `full`):** flush total `100dvw × 100dvh`, radius 0, sem sombra — tela imersiva de mídia: mídia centralizada com respiro no corpo, X acessível no header. Nunca volta a ser ilha com margem.
- Altura desktop (A/B): altura cheia flush (`top:0; bottom:0`) com scroll interno único no corpo **entre header fixo e rodapé fixo** (rodapé sempre colado no bottom do painel, nunca flutuando no meio); conteúdo curto = respiro interno no corpo ancorado no topo — nunca painel encolhido. Conteúdo longo rola dentro, nunca atrás do rodapé.
- Sombra: `--shadow-sheet` (Sheet desktop A/B, projetada p/ a esquerda); `--shadow-floating` só para popover flutuante (CommandPalette).
- **Classificação das superfícies (A/B/C):** **A** — Nova/Editar conexão, Remover conexão (sm), detalhe de Campanhas, Deal detalhe, Task detalhe, ContactProfile, Company/Product/Contato (BasePage), TeamModals (Nova equipe/Editar membro/Convidar), CreateTask, `ReleaseAnnouncement`, Invites/Tenants (Console), Editar empresa (Console). **B** — wizard de Campanhas (`CampaignsPage` create, lg + stepper), Parear conexão (md + stepper 1→2 / abas QR↔código / fase conectado), `CreateDealDrawer` (lg, 3 passos), `FunnelConfigDrawer` (1240px workbench; troca de funil/etapa no painel da direita). **C** — Lightbox do Inbox (`width="full"`). **Fora do escopo (não gaveta):** CommandPalette (floating).

### Mobile <768px (breakpoint único do app)
Uma só regra por porte, aplicada a todos: Sheet `sm/md/lg` vira **bottom-sheet que PREENCHE** — `width: 100dvw; left/right/bottom: 0`, margin/padding do palco **e** do painel explicitamente zerados no media query (overlay padding 0; painel margin 0) — **zero vão lateral** onde o fundo aparece; radius só nos cantos superiores `var(--sheet-radius)` e handle de arrasto (snap do `Sheet.tsx`). **Altura mobile (regra escolhida, 2026-12-13):** o snap existente manda — `collapsed` 40dvh / `half` 70dvh / `full` 100dvh em `dvh` (não `vh`); formulário padrão abre em `half` (70dvh ≥ 60dvh, preenche de forma intencional) e tarefa focada sem scroll (Parear QR) abre em `full` via `initialSnap="full"` do Sheet; Gavetas de detalhe/formulário longo migradas (2026-12-13) abrem em `full` via `initialSnap="full"`. Invariante: colado embaixo, sem gaps, sem painel curto flutuando no meio da tela. Sheet `full` (lightbox) vira full-screen 100dvw × 100dvh (**exceção: sem alça, sem radius** — header no topo). **Ordem visual obrigatória: ALÇA PRIMEIRO no topo absoluto, header (título/X ≥44px) ABAIXO dela — zero header acima da alça.** A anatomia antiga renderizava header→alça; corrigida no `Sheet.tsx` (`.sheet-handle` é o primeiro filho do painel; alça decorativa p/ foco: `aria-hidden`, sem tabindex). Todas as gavetas migradas seguem esta mesma geometria (100dvw colado, radius superior, alça). Corpo rolável único com `overscroll-behavior: contain`; rodapé de ações fixo fora do scroll com `env(safe-area-inset-bottom)`; alvos ≥44px. O breakpoint do Sheet era ≤900px (único no app) — entre 768-900px o painel virava bottom-sheet enquanto o resto já era layout desktop; `Sheet.test.tsx` foi corrigido legitimamente (800px = desktop).

### Anatomia (idêntica em todas)
- **Header:** título 18px/700 (tracking −0.01em, `text-wrap: balance`), subtítulo opcional 11px `--ink-500` (`subtitle` do Sheet), hairline inferior, X de 44px no canto com `aria-label="Fechar"`.
- **Corpo:** padding `--sheet-pad-*`, um único scroll, gap de campos único (`.drawer-section` 12px — duplicata em `campaigns.css` removida; cascata de import não muda o ritmo entre telas).
- **Rodapé:** hairline superior, fora do scroll, primário à direita (`.button-primary`, flex 1), secundário à esquerda; "Falta:" (`.wizard-missing`) à esquerda junto ao primário que habilita. Formulários migrados submetem pelo rodapé via `type="submit" form={id}` (primário visível mesmo com form longo).
- **Foco:** entrada no 1º campo (`initialFocusRef`) ou painel; trap por Tab; Esc fecha — exceto com `dismissDisabled` (submit em andamento trava Esc/overlay/X) e exceto com confirmação de descarte pendente (Nova/Editar conexão, wizard de Campanhas interceptam o fechamento e pedem confirmação); foco restaurado ao gatilho (`triggerId`/elemento anterior) em todos os caminhos. `aria-labelledby` com `useId()` por instância (sem colisão em Sheets aninhados), `aria-modal="true"` em todos.
- **Overlay:** clique-fora fecha (salvo `dismissDisabled`/confirmação pendente); botão X nomeado "Fechar" em toda superfície.

### Inventário (arquivo · porte antes → depois)
| Superfície | Antes | Depois |
|---|---|---|
| `NovaConexaoSheet` | Sheet md Tailwind (`max-w-md`=448) | Sheet md token 480px ✓ migrado |
| `EditarConexaoSheet` | Sheet md Tailwind | Sheet md token 480px ✓ migrado |
| `ParearConexaoSheet` | Sheet md Tailwind, rodapé só secundários | Sheet md token 480px; rodapé: secundário esq. + primário dir. ("Gerar novo QR"/"Começar a usar") ✓ |
| Remover conexão (`ConexoesPage`) | Sheet md Tailwind | Sheet **sm 400px** (confirmação) ✓ |
| Wizard + detalhe Campanhas | Sheet lg Tailwind (`max-w-lg`=512), "Falta:" sobre a linha de ações | Sheet lg token 600px; "Falta:" à esquerda junto ao primário ✓ |
| Lightbox Inbox | Sheet full + `role=dialog` aninhado + botão Fechar duplicado | Sheet full (único dialog, `<figure>` sem role); full-screen <768px ✓ |
| `FunnelConfigDrawer` | Drawer legado (1240 via `:has(.drawer)`) | **migrado p/ Sheet** (`width="lg"` + teto desktop 1240px via âncora `.funnel-config-workbench` em `funnel-config.css`); porte especial mantido e documentado |
| `CreateDealDrawer` | Drawer legado 560px via `:has` + bottom-sheet próprio ≤760px | **migrado p/ Sheet lg**; ações Cancelar/Voltar + primário no rodapé fixo (`form={formId}`); mobile = snap/alça do Sheet (`initialSnap="full"`) |
| `DealDrawer` (pipeline) | Drawer legado 480px altura cheia | **migrado p/ Sheet md** (`initialSnap` default half; Esc/overlay travados enquanto `mutationBusy`) |
| `ContactProfileDrawer` | Drawer legado 480px altura cheia | **migrado p/ Sheet md** (subtítulo "Perfil do contato") |
| `TaskDrawer` | Drawer legado 480px altura cheia | **migrado p/ Sheet md** (`initialSnap="full"` — detalhe longo) |
| `ReleaseAnnouncement` (drawer de releases) | Drawer legado 480px altura cheia | **migrado p/ Sheet md** (`initialSnap="full"`); ações Continuar/Ver todas no rodapé fixo |
| `EditMemberDrawer` | Drawer 480px | **migrado para Sheet md** (subtítulo "Editar membro", rodapé fixo) |
| Company/Product/Contato (Base) | Modal 430px centrado, ações dentro do scroll | **migrados para Sheet md** (subtítulo = intro antiga, rodapé fixo) |
| `CreateTaskModal` | Modal 560px via `:has` (duplicado) | **migrado para Sheet lg** (override duplicado removido) |
| `CreateTeamModal` / `InviteMemberModal` | Modal 430px | **migrados para Sheet md** |
| `TenantEditModal` / `InviteModal` (Console) | Modal 430px | **migrados para Sheet lg** (form longo) |
| `Modal` (Ui.tsx) | 430px, radius 12px, "Fechar janela" | redesenhado nos tokens (sm=400px, radius 16px, "Fechar"); sem usos restantes — mantido só p/ compat., preferir Sheet |
| `CommandPalette` | overlay próprio 560px, scrim hex cru | tokens do contrato (scrim/radius), shadow floating; largura via `var(--sheet-width-lg)` |

### Baileygate local (mesma sessão, 2026-12-13)
- Default de criação: `process.env.BAILEYGATE_BASE_URL ?? 'http://127.0.0.1:3000'` (`campaigns.service.ts`). O antigo `https://api.baileygate.com` não resolve DNS nesta VPS — causa raiz do "não resolve DNS" no Parear. Env documentada em `.env.example`; chamadas são server-side (loopback basta).
- Espera de QR no gate: 20s (era 8s) — socket do gate pode levar alguns segundos para abrir e emitir o 1º QR (probe: 409 em 5s/em seguida QR emitido).

