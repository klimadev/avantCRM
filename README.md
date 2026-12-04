# avantCRM

CRM B2B multi-tenant de produção com autenticação por sessão, escopos de dados, dashboard analítico e funil com Stage Guards.

## Módulos

- Dashboard e funil Kanban com Stage Guards, checklist, notas, produtos e histórico append-only.
- Tarefas com cronograma Gantt, lista, subtarefas, cronômetro persistente e task dock global.
- Equipe com hierarquia, status real, carga semanal, equipes, cargos, permissões e convites internos.
- Base comercial com contatos, empresas PJ, produtos, perfil do contato e exportação CSV.
- Financeiro com KPIs, gauge SVG, prontidão e distribuição por etapa calculados do banco.
- Console SaaS com tenants, cotas, MRR, faturas, convites de empresas, auditoria e impersonação.
- Onboarding público em `/registro/:token` e `/entrar/:token`.
- Busca global (`⌘K`/`Ctrl+K`) e notificações persistentes.

## Stack

- `apps/api`: NestJS, Drizzle ORM, better-sqlite3 e Argon2id.
- `apps/web`: React, Vite e Tailwind CSS.
- `packages/contracts`: DTOs e schemas Zod compartilhados.
- `e2e`: Playwright em navegador real.

## Executar

Requisitos: Node.js 22+ e pnpm 12+.

```sh
pnpm install
cp .env.example .env
pnpm db:migrate
pnpm db:seed
pnpm dev
```

API: `http://localhost:3000`. UI: `http://localhost:5173`.

## Produção

Defina `APP_ORIGIN` no `.env`, gere o web com `VITE_BASE_PATH=/ pnpm build` e suba a API com `pm2 start ecosystem.config.cjs && pm2 save`. Em `assessoriavant.com.br`, o Apache serve `apps/web/dist`, aplica o fallback do React Router e encaminha somente `/api` para a API na porta `3100`. O endereço antigo em `hypecrm.com.br/avant/` redireciona os deep links para o domínio dedicado.

Usuários de demonstração, somente em desenvolvimento/teste:

| Usuário | Escopo |
|---|---|
| `carla@avant.com.br` | ALL |
| `rafael@avant.com.br` | TEAM |
| `lucas@avant.com.br` | OWN |
| `mariana@avant.com.br` | OWN |
| `bruno@avant.com.br` | OWN, outra equipe |

A senha local é `avant2026`. Em produção, defina `SEED_DEMO_PASSWORD` com um segredo exclusivo e `NODE_ENV=production`; o cookie de sessão passa a exigir HTTPS.

Campanhas Baileygate: defina `CAMPAIGN_ENCRYPTION_SECRET` com um segredo longo e exclusivo para cifrar as API keys no SQLite. O worker inicia com a API; use `CAMPAIGN_WORKER_ENABLED=false` somente em ambientes que não devam disparar mensagens.

## Verificar

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
```

O Playwright inicia API e UI com um banco SQLite isolado por execução. Os E2E cobrem autenticação segura, `dataScope`, isolamento de tenant, Stage Guards e transições do funil, além de tarefas, equipe, base, financeiro, console SaaS, onboarding, impersonação e busca global.
## Versionamento e Release

O projeto usa **Changesets** com versionamento fixo entre `apps/web`, `apps/api` e `packages/contracts`. O pacote web representa o produto; os demais recebem o mesmo bump sem duplicar notas.

### Convenção de PR

- **Título**: segue *Conventional Commits* (`feat:`, `fix:`, `docs:`, `chore:`, etc.). Exemplo: `feat(api): adiciona endpoint de releases`
- **Mudança visível ao usuário**: exige changeset. Rode `pnpm changeset`, escolha `patch`/`minor`/`major` e escreva a nota editorial no formato:
  ```
  **Novidade** — Título curto: descrição do que mudou para o usuário.
  ```
  Categorias permitidas: **Novidade**, **Melhoria**, **Correção**, **Segurança**.
- **Apenas docs/testes/refatoração**: adicione a label `skip-release` no PR para pular changeset.

### Fluxo de release

1. PRs com changeset abertos na `main` disparam o workflow **Changesets**.
2. Ele abre um **PR automático de release** (`chore: release X.Y.Z`) que roda `pnpm release:version` (versiona pacotes + reconstrói `CHANGELOG.md` raiz + `release-feed.json`).
3. Revisão humana no PR de release → merge.
4. Merge na `main` cria **uma única tag `vX.Y.Z`** e **GitHub Release** cujo corpo é a seção correspondente do `CHANGELOG.md` (não usa `--generate-notes`).
5. **Deploy continua manual** (PM2 + Apache). Nenhuma publicação no npm.

### Comandos úteis

```sh
pnpm changeset           # cria changeset interativo
pnpm changelog:build     # reconstrói CHANGELOG.md raiz + release-feed.json a partir de apps/web/CHANGELOG.md
pnpm release:version     # roda changeset version + changelog:build
pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e  # verificação completa
```
## Limites do produto

Não há IA, automações complexas nem omnichannel. Contatos, empresas e contratos são entidades separadas. Toda leitura e mutação é autorizada no backend; filtros na UI nunca são a fronteira de segurança.

`design_system.htm`, `ref_visual.png` e `large-thumbnail*` são referências versionadas e não devem ser alterados. O contexto estratégico e visual está em `PRODUCT.md` e `DESIGN.md`; as regras de domínio estão em `docs/domain.md`.
