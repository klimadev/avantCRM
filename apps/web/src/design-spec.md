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
