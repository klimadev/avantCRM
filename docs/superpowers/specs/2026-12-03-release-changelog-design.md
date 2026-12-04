# Versionamento e Novidades do Avant CRM

Data: 2026-12-03
Status: aprovado pelo usuário na conversa; implementação autorizada.

## Intenção

Criar uma única cadeia de release que sirva a dois públicos: desenvolvedores precisam de versões, tags, changelogs e rastreabilidade; usuários do CRM precisam entender o que melhorou sem ler commits ou termos técnicos. A percepção de evolução deve vir de entregas reais e frequentes, nunca de versões ou notas artificiais.

## Estado atual e restrições

- Monorepo pnpm com `apps/api` (NestJS + Drizzle/SQLite), `apps/web` (React + Vite) e `packages/contracts` (TypeScript + Zod).
- Todos os pacotes estão em `0.1.0`; não há tags, CI, changelog ou automação de release.
- Deploy permanece manual no início: PM2 para a API e Apache para o frontend.
- Conteúdo de release é global da plataforma; estado de leitura é por usuário e tenant.
- O Git é consultado no build/CI, nunca pelo navegador em runtime.

## Abordagens

1. Release Please derivado de commits: simples para desenvolvedores, mas textos técnicos inadequados aos usuários.
2. Changesets com notas editoriais e projeções para Git/UI: escolhida e aprovada. Une versão e comunicação sem expor ruído técnico.
3. Releases manuais no GitHub: editorialmente flexível, mas duplica trabalho e tende a divergir.

## Versionamento e automação

- Changesets versiona `apps/web`, `apps/api` e `packages/contracts` em grupo fixo.
- O pacote web representa o produto no changeset; os demais recebem o mesmo bump sem duplicar notas.
- `apps/web/CHANGELOG.md` é o histórico canônico do produto. Um gerador produz o `CHANGELOG.md` raiz e o feed consumido pela API.
- Títulos de PR seguem Conventional Commits e a main usa squash merge. PRs de documentação/testes podem pular release; mudanças visíveis exigem changeset.
- O PR automático de release é a revisão humana da versão e das notas. Seu merge dispara checks e cria uma única tag `vX.Y.Z` e um GitHub Release.
- Sem publicação em npm. O deploy de produção continua com aprovação manual.

## Contrato do feed

Artefato gerado, nunca editado manualmente:

```ts
type ReleaseCategory = 'feature' | 'improvement' | 'fix' | 'security';

interface ReleaseItem {
  category: ReleaseCategory;
  title: string;
  description: string;
}

interface ReleaseEntry {
  version: string;
  releasedAt: string; // YYYY-MM-DD
  summary: string;
  items: ReleaseItem[];
}

interface ReleaseFeed {
  currentVersion: string;
  releases: ReleaseEntry[];
}
```

A categoria editorial usa `Novidade`, `Melhoria`, `Correção` e `Segurança`; a conversão para o contrato é feita pelo gerador. A data de uma versão já gerada é preservada em rebuilds.

## API

- `GET /api/releases` retorna `{ currentVersion, unreadCount, releases }`; cada release recebe `readAt` do usuário autenticado.
- `POST /api/releases/:version/read` é idempotente, retorna `{ version, readAt }` e rejeita versões inexistentes.
- `GET /api/meta` retorna `{ version, commitSha }`, usando `APP_VERSION`/`COMMIT_SHA` quando presentes e o feed como fallback de versão.
- Uma tabela `release_reads` guarda somente tenant, usuário, versão e data de leitura. O conteúdo não é replicado no banco nem nas notificações de negócio.
- Todas as consultas de leitura são isoladas por `tenantId` e `userId`.

## Interface

Intenção: uma pessoa operando vendas deve perceber rapidamente o que mudou e retomar seu trabalho com confiança. A experiência deve parecer ativa e cuidadosa, não um console técnico.

- Domínio: negócios, etapas do funil, contatos, tarefas, receita e equipe.
- Assinatura: linha do tempo de releases com marcos inspirados nas etapas do funil, não uma lista genérica de notificações.
- Paleta/profundidade/tipografia: reutilizar tokens, superfícies, bordas sutis e tipografia existentes; nenhum tema paralelo.
- Espaçamento: escala existente, com unidade base de 4px.
- `/novidades`: histórico cronológico, resumo, filtros por categoria e deep link `?release=X.Y.Z`.
- Navegação: entrada sempre visível com badge de não lidas e versão atual no menu.
- Drawer automático somente para a release mais recente ainda não lida com bump minor/major; patches usam apenas badge. Fechar o drawer marca a release apresentada como lida.
- A página marca releases visualizadas como lidas sem apagar o histórico.
- Loading, erro e histórico vazio usam os padrões visuais e de acessibilidade existentes.

## Verificação e seams aprovados

1. CLI do gerador: changelog conhecido produz feed literal conhecido; cobre categorias, datas preservadas, ordenação e conteúdo inválido.
2. HTTP da API: feed, leitura idempotente, versão desconhecida e isolamento entre usuários/tenants; não testa detalhes privados do serviço.
3. Superfície real no navegador: navegação, badge, filtros, deep link, drawer e estado lido.
4. Checks do monorepo após a integração: lint, typecheck, testes e E2E; build de produção.

## Não objetivos

- Não criar feed por tenant, comentários, reações ou analytics editorial.
- Não expor commits, stack traces ou dados internos na UI.
- Não reconstruir releases históricas fictícias; registrar apenas o baseline `0.1.0`.
- Não automatizar o deploy produtivo nesta etapa.
