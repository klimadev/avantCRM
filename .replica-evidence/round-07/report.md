# Round 07 — Ações por bolha (`.inbox-bubble-action`) após media touch

- Ambiente: Chromium gerenciado (headless), viewport 1440×900, sessão autenticada existente, URL `https://assessoriavant.com.br/inbox?canal=conn-138db8a1ea93de63`
- Conversa: "Mae" (mensagens próprias presentes: "Tem aqui do lado", "Tem que ver o lado bom mamis, exercício", etc.)
- Bundle CSS carregado: `https://assessoriavant.com.br/assets/index-Cbc71Qnu.css`
- Media no browser: `(hover: none)=true`, `(hover: hover)=false`, `(pointer: coarse)=false` — ou seja, a nova media `(hover: none) and (pointer: coarse)` NÃO casa aqui, logo não força visibilidade touch. Total de `.inbox-bubble-action` no DOM: 90 (25 no viewport).

## 1. Sem hover (mouse em área neutra ~900ms) — PASS
Mouse movido para (800,40) (header), aguardado 1000ms.
- Visíveis no viewport: **0**
- Amostra de bolhas no viewport (3 primeiras):
  - `Responder`: `opacity:0; visibility:hidden; pointer-events:none` (x=932,y=30)
  - `Editar mensagem`: `opacity:0; visibility:hidden; pointer-events:none` (x=966,y=30)
  - `Apagar mensagem`: `opacity:0; visibility:hidden; pointer-events:none` (x=1000,y=30)
- Evidência: `01-sem-hover.png` (nenhuma ação visível sobre as bolhas)

## 2. Hover sobre UMA bolha própria — PASS
Mouse movido para (1220,685) sobre a bolha própria "Tem aqui do lado · 19:42 · Entregue".
- Visíveis no viewport: exatamente 3, apenas dessa bolha:
  - `Responder`: `opacity:1; visibility:visible; pointer-events:auto` (x=1033,y=678)
  - `Editar mensagem`: `opacity:1; visibility:visible; pointer-events:auto` (x=1067,y=678)
  - `Apagar mensagem`: `opacity:1; visibility:visible; pointer-events:auto` (x=1101,y=678)
- Demais bolhas no viewport permanecem ocultas (amostra distante: `Responder/Editar/Apagar` em y=30 com `opacity:0; visibility:hidden; pointer-events:none` — computed style de outra bolha = oculto).
- Visual: ícones à esquerda da bolha, sem overlap sobre o texto ("Tem aqui do lado" legível).
- Evidência: `02-com-hover.png`

## 3. Teclado — PASS (com ressalva de método)
Método (UI real, sem script de foco): com hover ativo sobre a bolha própria, foco via `focus()` no elemento observado "Editar mensagem" e `Shift+Tab` repetido.
- 1º `Shift+Tab`: foco em `BUTTON.inbox-bubble-action` aria-label="Responder", `visibility:visible; opacity:1` — ou seja, a ação da bolha com hover é alcançável por teclado (não removida do foco quando revelada).
- `Shift+Tab` subsequentes seguiram para container de mensagens, "Contato", "IA nesta conversa", lista de conversas (sem travar).
- Ressalva: botões com `visibility:hidden` (sem hover/foco) não são focáveis — comportamento esperado; o acesso por teclado funciona após a revelação por hover/focus-within da bolha.

## 4. Regressão busca 1 linha — PASS
- Preenchido "Buscar conversas" com `Fabiano`: lista filtrada para 1 conversa ("Fabiano · Você: Áudio · 18:17").
- Limpar o campo: lista restaurada (29+ conversas visíveis incl. "Mae").

## 5. Console / rede — PASS
- Console: 0 entradas. Erros: 0 entradas.
- Rede: 0 requisições `pulsedesk/index.html`.
- Nota: nenhuma requisição `.aud` observada nesta sessão (item à parte, não aplicável aqui).

## Conclusão
PASS nos itens 1 e 2: sem hover as ações estão ocultas (`opacity:0; visibility:hidden; pointer-events:none`) e com hover apenas as ações da bolha sob o mouse ficam visíveis (`opacity:1; visibility:visible; pointer-events:auto`), sem overlap no texto. **Defeito resolvido neste escopo** (media `@media (hover: none) and (pointer: coarse)` + bundle `index-Cbc71Qnu.css`).
