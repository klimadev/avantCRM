# HANDOFF — auditoria e evolução de UX/arquitetura (avantCRM)
Sessão: análise arquitetural, de UX, consistência da Inbox, performance de mensagens e renderização de mídia.

Próxima sessão continua **exclusivamente por estes documentos**:
- `docs/product-evolution/00-product-brief.md` — o que o produto faz, stack, arquitetura real, funcionalidades existentes.
- `docs/product-evolution/01-repository-audit.md` — fluxos, caminhos de arquivo, números de linha, dependências, blast radius, débito técnico, testes existentes.
- `docs/product-evolution/02-architecture-and-decisions.md` — análise detalhada de UX, mapa de navegação, fluxos, componentes, alternativas avaliadas e decisões arquiteturais.
- `docs/product-evolution/03-inbox-correctness.md` — garantias de consistência da Inbox e isolamento de cache.
- `docs/product-evolution/04-inbox-performance.md` — otimizações de polling, reconciliação síncrona, burst de entrega (`sent → delivered`) e performance de envio.
- `docs/product-evolution/05-media-rendering.md` — padronização da renderização de mídia no padrão WhatsApp.
- `docs/product-evolution/HANDOFF.md` — este arquivo.

Branch de trabalho: `main`, árvore limpa. Regra do produto: NÃO migrar, NÃO reescrever módulos inteiros por preferência arquitetural, NÃO substituir funcionalidades existentes sem necessidade demonstrada.

---

## 1. O que já funciona (evidenciado por código)
- Build e dev: API NestJS (porta `:3000`), web Vite + React 19 + Tailwind v4 (porta `:5173`).
- Multitenant, segurança (`OriginGuard`, `RequirePermissionGuard`, criptografia AES de API keys), auditoria e quotas.
- CRM: contatos (`Lead|Cliente`), empresas, funis/estágios, negócios, produtos, tarefas, subtarefas com timer.
- Inbox unificado: conversas WhatsApp, thread, split-screen, chat states, IA (modo `off|ai|human|handoff`), follow-ups.
- Campanhas e prospecção: criação via CSV ou contatos do CRM, destinatários com status/review, aprovação individual/lote, agendamento, fuso horário, limite diário, sync de respostas, worker de disparo.
- Conexões WhatsApp: pareamento QR/código, sincronização.
- Inbox robusto: consistência de mensagens, chave composta por conexão e chatId, reconciliação imediata pós-envio, burst de entrega para `sent → delivered` e renderização de mídia aprimorada.
