# Plano de implementação — Versionamento e Novidades

1. Automação: instalar/configurar Changesets, estabelecer changelog `0.1.0`, implementar gerador e testes de CLI, adicionar scripts e workflows de CI/release.
2. Backend: adicionar DTOs compartilhados, tabela/migração `release_reads`, módulo de releases/meta e testes HTTP dos fluxos aprovados.
3. Frontend: adicionar provider de releases, entrada na navegação, badge, drawer, página `/novidades`, filtros e deep link.
4. Integração: gerar o feed, revisar as três fatias e corrigir contratos ou regressões.
5. Verificação: executar testes focados e checks definidos pelo repositório, gerar build e validar a UI real no navegador.

Contratos e comportamento detalhado: `docs/superpowers/specs/2026-12-03-release-changelog-design.md`.
