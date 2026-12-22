# Round 06 — Ações `.inbox-bubble-action` (reteste)

- URL: https://assessoriavant.com.br/inbox (redirecionou para `?canal=conn-138db8a1ea93de63`), sessão já autenticada, 1440×900
- Bundle CSS confirmado carregado: `https://assessoriavant.com.br/assets/index-DJZujz0k.css`
- Conversa aberta: "Fabiano" (mensagens próprias/outgoing + incoming visíveis)
- Nenhuma mensagem enviada, nenhum contato salvo, modo IA não alterado.

## 1. Sem hover — FAIL

Mouse movido para área neutra (120,120), espera ~900ms, screenshot `01-sem-hover.png`.
Esperado: toda `.inbox-bubble-action` com `opacity:0; visibility:hidden; pointer-events:none`.

Obtido — TODAS as 32 ações no DOM (inclusive as 12 no viewport) com:

```
opacity: 1; visibility: visible; pointerEvents: auto; display: grid
```

Exemplos (em viewport, sem hover):
- i=21 "Responder" (924,108), i=22 "Editar mensagem" (970,108), i=23 "Apagar mensagem" (1016,108) — bolha outgoing "Opa, blz, to saindo de casa então"
- i=25 "Responder" (1073,260), i=26 "Apagar mensagem" (1119,260)
- i=28/29 (1073/1119,520), i=30/31 (1073/1119,692)
- i=20/24 "Responder" incoming (336,50) e (336,166)
- i=27 "Responder" incoming (336,390)

As 20 fora do viewport (y negativo) também `opacity:1; visibility:visible; pointer-events:auto`.

No screenshot sem hover, os botões de ação aparecem ao lado de TODAS as bolhas (incoming e outgoing) simultaneamente, cobrindo/clutter na área das mensagens.

## 2. Com hover sobre UMA bolha própria — FAIL

Hover sobre a bolha outgoing de texto (~1230,130), espera ~900ms, screenshot `02-com-hover.png`.
Esperado: ações só dessa bolha visíveis, demais ocultas, sem overlap no texto.

Obtido: idêntico ao estado sem hover — as mesmas 12 ações em viewport continuam
`opacity:1; visibility:visible; pointer-events:auto`, incluindo bolhas distantes
(ex.: incoming em (336,50)/(336,166)/(336,390) e áudios em y=260/520/692).
Não há diferenciação hover vs. não-hover nas computed styles.

## 3. Foco por teclado — PASS (alcançável, pois ações estão sempre visíveis)

Foco no composer (`[aria-label="Mensagem"]`) + Shift+Tab repetido (UI real, sem script de foco):
1. BUTTON.inbox-attach "Anexar arquivo" — visible/auto
2. INPUT.sr-only "Anexar arquivo" — visible/auto
3–8. AUDIO (controles dos áudios) — visible/auto
9. **BUTTON.inbox-bubble-action "Apagar mensagem" — opacity:1; visibility:visible; pointer-events:auto** ✅ atingido

Screenshot `03-foco-teclado.png` mostra o anel de foco laranja no botão "Apagar mensagem" da última bolha de áudio.
Nota de comportamento: o foco só é alcançável porque as ações NUNCA estão ocultas (visibility:hidden as removeria da ordem de Tab) — consequência direta da falha dos itens 1–2, não de um `:focus-within` que revele.

## 4. Regressão busca — PASS

- Busca "Fabiano": lista filtra para 1 conversa ("Fabiano — Você: Áudio 18:17"), screenshot `04-busca-fabiano.png`.
- Limpar o campo: lista restaura (66 elementos interativos no viewport na observação pós-limpeza, conversas voltam).

## 5. Console/rede — PASS (com ressalva conhecida)

- Console: **0 entries** (errors e warnings vazios).
- Errors(): 1 entrada — `GET .../media?path=teste%2F3344596d...aud: net::ERR_ABORTED` (mídia `.aud` abortada, à parte, como previsto).
- Rede: **zero** ocorrências de `pulsedesk/index.html` nas requisições.

## Veredito

**FAIL** — itens 1 e 2 reprovados: com o bundle novo `index-DJZujz0k.css`, `.inbox-bubble-action`
permanece `opacity:1; visibility:visible; pointer-events:auto` sem hover e com hover,
para todas as bolhas. A correção de especificidade não teve efeito observável neste build.
Itens 3, 4 e 5 PASS. Não declarar 100%.
