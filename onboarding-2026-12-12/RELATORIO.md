# Onboarding do Dashboard — relatório 2026-12-12

Guia dinâmico e parcial no topo do Dashboard, substituindo o checklist estático
(`OnboardingChecklist` de `Ui.tsx`, removido junto com o `Spotlight` órfão).
Anti-modal: painel no Dashboard. Sem deps novas. NÃO commitado (lead commita).

## Fontes de verdade dos predicados

Endpoint novo e único: **`GET /api/onboarding/progress`** → `OnboardingProgressDto`
(contracts). Justificativa: reutilizar listas sairia caro a cada montagem do Dashboard
e seria impreciso — o predicado "negócio movido de etapa" não existe em nenhuma lista
e `len` de lista paginada trunca. O endpoint usa EXISTS indexados, escopados por
tenant + escopo do ator via `scopeCondition` (ALL/TEAM/OWN), no padrão
controller/service atual (`apps/api/src/onboarding/`).

| Campo | Predicado exato |
|---|---|
| `hasFunnel` | existe funil no tenant (funil não tem dono) |
| `hasContact` | existe contato no escopo (`contacts.ownerId`) |
| `hasDeal` | existe negócio no escopo (`deals.ownerId`) |
| `hasDealMoved` | existe `deal_history.type='STAGE'` em negócio do escopo |
| `teamInvited` | 2º+ membro no escopo OU convite `INTERNAL` criado pelo ator |
| `whatsappConnected` | conexão `status='connected'`, não removida, no escopo (exige `campaigns.view`) |
| `hasCampaign` | existe campanha no escopo (exige `campaigns.view`) |
| `hasInboxReply` | derivado da conexão viva (não há tabela local de mensagens; thread vem da Baileygate) |

## Passos finais (ordem do caminho crítico)

Núcleo (barra + `X de Y`, Y varia por permissão):
1. `funnel` — criar funil (`vendas.funnels`) → `/funnel?configure=true`
2. `contact` — cadastrar contato (`vendas.create`) → `/base?create=contact`
3. `deal` — criar negócio (`vendas.create`) → `/funnel?create=true`
4. `dealMoved` — mover etapa, com frase sobre Stage Guards → `/funnel`
5. `team` — convidar equipe (`equipe.manage`) → `/team?invite=true` (parâmetro novo aceito por `TeamPage`)

Expansão ("Quando quiser expandir"): `whatsapp` (`campaigns.manage`) → `/conexoes`;
`campaign` (`campaigns.manage`) → `/campanhas`; `inbox` (`campaigns.view`) → `/inbox`.

## Regra dos passos de expansão (escolhida e consistente)

Passo de expansão só é visível quando a rota está liberada para o usuário
(`canAccessDevRoute` — hoje campanhas/inbox são dev-only por e-mail; `/conexoes`
não está na lista) **e** a permissão do CTA existe. Sem conexão WhatsApp,
campanha/inbox aparecem como dependentes visíveis com o motivo
("conecte um WhatsApp primeiro") e **sem CTA** — nunca ação morta.
Passo sem permissão/dev-route é omitido (MEMBER nunca vê convite/funil/WhatsApp).

UX: 1 primário por vez (primeiro incompleto visível); completos saem da frente e ficam
como lista compacta com check atrás de "Ver tudo"; dispensa persiste por usuário
(`avantcrm:onboarding:<userId>`); conta completa não vê card algum. Progresso
reavaliado a cada montagem (sem cache). Loading = skeleton do card; erro da fonte =
card some em silêncio (decisão registrada no `design-spec.md` §Onboarding do Dashboard).

## Gates

- contracts build ✓ · api typecheck ✓ · web typecheck ✓
- API: 146/146 (19 arquivos) — inclui `test/onboarding.progress.test.ts` (6):
  veterana no tenant, isolamento entre tenants, OWN sem dados próprios,
  negócio movido (STAGE), WhatsApp desconectada/removida/conectada.
- Web: 123/123 (13 arquivos) — inclui `DashboardOnboarding.test.tsx` (8):
  (a) zerada `0 de 5` CTA único · (b) parcial próximo=negócio com checks ·
  (c) completa card ausente · (d) MEMBER sem passos proibidos ·
  (e) sem conexão dependentes com motivo sem CTA · (f) dispensa persiste por usuário
  + loading skeleton + erro silencioso.
- Lint: 24 erros pré-existentes (InboxPage/Sheet/Conexões, baseline idêntico antes
  das mudanças — verificado via stash); zero nos arquivos tocados.
- Build publicado: contracts → api (`dist/main.js` + `dist/onboarding/`) → web
  (`dist/index.html`) → `pm2 reload avantcrm-api` ✓

## Screenshots (produção, somente leitura — nada criado na conta)

- `01-dashboard-real.png` — **estado real da conta dev: zerada**.
  `GET /api/onboarding/progress` (logado) respondeu tudo `false` (tenant sem
  funil/contato/negócio/conexão), então o card mostra "Comece por aqui · 0 de 5 ·
  Crie o primeiro funil" com CTA único "Criar funil".
- `02-dashboard-parcial-override.png` / `03-dashboard-parcial-lista.png` —
  estado parcial via override de rede local na sessão de teste (funil+contato
  feitos): "Continue configurando · 2 de 5", próximo passo = negócio, checks nos
  concluídos, campanha/inbox bloqueados com motivo e sem CTA. Nenhum dado real criado.

## Resíduo honesto

- Estados zerada/parcial/veterana/MEMBER foram cobertos em teste com progresso
  mockado (vitest), não em produção com dados reais — a conta dev está zerada e
  não criei dados nela (somente leitura). O estado "veterana completa → sem card"
  só foi visto no teste (c), não em screenshot.
- `hasInboxReply` é derivado da conexão viva (sem tabela local de mensagens):
  conectar o WhatsApp marca o passo de inbox como feito mesmo sem responder de fato.
- A dispensa é por usuário no navegador (localStorage), como o checklist anterior —
  não sincroniza entre dispositivos nem sobrevive a limpar o storage.
