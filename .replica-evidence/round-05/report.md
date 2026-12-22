# Round 05 — Ações por bolha `/inbox` (desktop 1440×900)

URL: `https://assessoriavant.com.br/inbox?canal=conn-138db8a1ea93de63&chat=555198886668@s.whatsapp.net`
Conversa: Fabiano (mensagens próprias/outgoing presentes). Viewport 1440×900.

## 1. Sem hover — FAIL
Método: mouse em área neutra (20,450 — lista de conversas), aguardar ~700ms, screenshot `01-sem-hover.png` e computed style das `.inbox-bubble-action` visíveis no viewport.

Computed style exato observado (amostra das 6 primeiras visíveis; todas iguais):
```json
{"opacity":"1","visibility":"visible","pointerEvents":"auto","display":"grid",
 "containerOpacity":"1","containerVisibility":"visible","containerPointer":"auto"}
```
Esperado desktop: `opacity:0`, `visibility:hidden`, `pointer-events:none`. **Não atendido** — as ações estão visíveis sem hover (confirmado visualmente em `01-sem-hover.png`: botões de responder/editar/apagar ao lado de todas as bolhas, próprias e recebidas).

## 2. Com hover sobre bolha própria — PASS (com ressalva do item 1)
Método: hover sobre bolha outgoing "Opa, blz, to saindo de casa então" (1236,129 CSS), aguardar ~700ms, `02-com-hover.png`.
Ações visíveis e posicionadas fora/sobre a lateral do balão, sem sobrepor o texto do balão (botões à esquerda do balão outgoing). Porém, como o item 1 falha, as ações das demais bolhas também estão visíveis simultaneamente — o hover não é o único gatilho visual.

## 3. Foco por teclado — FAIL/NÃO ALCANÇADO por Tab
Método real: 80× `Tab` a partir do body (checando `document.activeElement.classList.contains('inbox-bubble-action')` a cada passo). Nenhuma ação de bolha recebeu foco nesses 80 Tabs. Como as ações estão sempre visíveis/pointer-events:auto (item 1), não se pôde confirmar `:focus-within` via navegação Tab real até uma ação de bolha. Tab continuou funcionando (foco circulou por outros elementos), mas o alvo não foi alcançado.

## 4. Regressão mínima busca — PASS
Busca "Fabiano": lista filtrada (só Fabiano; "Mae" ausente). Limpar (fill vazio): lista restaurada ("Mae" presente novamente).

## 5. Console/rede — PASS (com mídia abortada à parte)
- Console: 0 entries.
- Errors: 1 `requestfailed` — `GET .../media?path=teste%2F....aud: net::ERR_ABORTED` (mídia `.aud` abortada, classificada à parte conforme instrução).
- Zero requisições a `pulsedesk/index.html` no log de requests capturado.

## Conclusão
**NÃO aprovado (itens 1 e 3 falham).** O defeito da rodada anterior persiste: `.inbox-bubble-action` (e seu container `.inbox-bubble-actions`) computam `opacity:1; visibility:visible; pointer-events:auto; display:grid` sem hover/foco — em vez do esperado `opacity:0; visibility:hidden; pointer-events:none` no desktop. Itens 2 (posicionamento no hover), 4 e 5 passam. Sem edição de código/build; nenhuma mensagem enviada, nenhum contato salvo, modo IA não alterado.
