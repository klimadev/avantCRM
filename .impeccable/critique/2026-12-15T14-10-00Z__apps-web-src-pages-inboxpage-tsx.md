---
target: Inbox+Contatos (delta pós-refactors)
total_score: 28
p0_count: 0
p1_count: 1
timestamp: 2026-12-15T14-10-00Z
slug: apps-web-src-pages-inboxpage-tsx
---
# Critique delta — Inbox pós-refactors (rodadas 4–13)

Method: delta contra a critique de 2026-12-15T12-33-50Z (25/40). Fonte apenas (browser exige auth).

## Itens resolvidos
- God component: RESOLVIDO — InboxPage 816 ln (709 após composer), lógica em 8 hooks `pages/inbox/*` + `inboxUtils` + `components/MessageBubble.tsx`.
- Deep-link silencioso: RESOLVIDO — banner "Conversa não encontrada" + Dismiss (useInboxDeepLink).
- Favbtn por teclado: RESOLVIDO — tabIndex=0, aria-pressed, Enter/Space (caveat: span role=button dentro de button).
- Empty-state que ensina: RESOLVIDO — texto + link "Criar conexão".
- "+ view"/indicador morto: RESOLVIDO — removidos.

## Design Health Score (Nielsen) — só onde mudou
| # | Heurística | Antes | Agora |
|---|-----------|-------|-------|
| 5 | Prevenção de erros | 2 | 3 (banner específico, não-lidas no chip Todas) |
| 9 | Recuperação de erros | 2 | 3 (banners específicos com retry/dismiss) |
| 10 | Ajuda/documentação | 1 | 2 (empty-state ensina próximo passo) |
| — | demais (1,2,3,4,6,8) | 3 | 3 (sem mudança) |
| 7 | Flexibilidade/eficiência | 2 | 2 (sem cmd+k) |
| Total | | 25/40 | **28/40** |

## AI-slop verdict
Não é AI-slop — a dívida saiu do monstro para hooks com contrato de efeito frágil (ordem de useEffect importa, refs de valor espelhadas) e intenção documentada por comentários INBOX-xxx.

## Restante (aplicado na rodada 13, exceto P3)
- [P1] Badge ausente nos chips de canal — APLICADO (badge por conexão no ChannelSwitcher).
- [P2] Setas trocavam canal + aria-controls — APLICADO (setas movem só foco/tabindex itinerante; tabpanel id já existia).
- [P3] Sem cmd+k p/ busca — aberto (fix trivial: Meta+k → focus searchInputRef).
