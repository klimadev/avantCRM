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
