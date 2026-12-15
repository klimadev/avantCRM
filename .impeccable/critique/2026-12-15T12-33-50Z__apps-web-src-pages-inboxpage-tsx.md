---
target: Inbox+Contatos
total_score: 25
p0_count: 2
p1_count: 2
timestamp: 2026-12-15T12-33-50Z
slug: apps-web-src-pages-inboxpage-tsx
---
# Critique — Inbox + Contatos (avantCRM)
Method: dual-agent (A: SophisticatedLizard · B: WeeklyHarrier)

## Design Health Score (Nielsen)
| # | Heurística | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibilidade do status | 3 | Polling+ticks ok; offline sem aviso |
| 2 | Match / mundo real | 3 | Modelo WhatsApp em pt-BR |
| 3 | Controle e liberdade | 3 | Desfazer anexo; sem desfazer envio |
| 4 | Consistência | 3 | Canal sublinhado vs filtros — regimes próximos |
| 5 | Prevenção de erros | 2 | Deep-link silencioso; canal errado no omnichannel |
| 6 | Reconhecimento vs memória | 3 | Atalhos não expostos |
| 7 | Flexibilidade/eficiência | 2 | Sem cmd+k; busca sem atalho |
| 8 | Estética minimalista | 3 | Noite densa consistente |
| 9 | Recuperação de erros | 2 | Retry ok; banners genéricos |
| 10 | Ajuda/documentação | 1 | Sem ajuda contextual |
| Total | | 25/40 | Bom |

## Anti-Patterns Verdict
LLM: não parece AI-slop; dívida é componente monstro e CSS duplicado. Detector: 7 findings — 6 design-system-color só em *.test.tsx (falso positivo) + 1 broken-image não confirmado em ParearConexaoSheet.tsx:685. Contraste: ink-500 6.67:1, ink-400 5.32:1 (AA ok); ink-300 2.47:1 — uso único decorativo em table.css:570. Alvos <40px: bubble-action 32px, contact-toggle 36px, botões densos 34–36px.

## Priority Issues
- [P0] InboxPage god component 1950 ln — refatoração futura, fora do polish.
- [P0→P1] Erro silencioso omnichannel (enviar pelo número errado) + getUnreadCount=0 com canal selecionado (ChannelSwitcher.tsx:46) — fix: badge por canal sempre.
- [P1] Foco invisível após remoção do anel (decisão do usuário) — mitigar com borda em campo e estado hover/active consistente; nunca outline decorativo.
- [P2] Linha de contato: Enter ok, Space não; favbtn tabIndex=-1 (inacessível no teclado).
- [P2/P3] Busca sem aria-label; empty state direito não ensina o próximo passo; "+ view" placeholder exposto.

## Persona Red Flags
Alex: sem cmd+k; setas só no ChannelSwitcher; estrela fora do tab order; composer sem dica Enter.
Jordan: empty "Selecione uma conversa" não explica início; ícones ticks/⋮ sem rótulo visível.

## Minor Observations
formatPhone condicional; ROW_HEIGHT=68 fixo; classes tailwind-like misturadas ao CSS custom.

## Questions
1. Omnichannel como padrão vale o risco de envio pelo número errado?
2. Split-view 360px fixo vs overlay até telas maiores?
