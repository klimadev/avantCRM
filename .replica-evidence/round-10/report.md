# Round 10 — R-09: Campanhas + Conexões pelo rail e retorno a `/inbox` (desktop 1440×900)

- URL base: `https://assessoriavant.com.br`, desktop 1440×900, Chromium gerenciado (headless)
- Método: somente UI real — sessão já autenticada (abertura em `/inbox`, que restituiu `?canal=conn-138db8a1ea93de63`), cliques nos itens do rail observados via DOM (`/dashboard` → links `Campanhas` → `/campanhas`, `Conexões` → `/conexoes`, `Caixa de entrada` → `/inbox`). Nenhuma manipulação de storage/script para simular sessão; nenhuma edição de código-fonte; nenhum build/typecheck/testes; nenhuma criação/edição/exclusão/envio/salvamento de dados — apenas navegação visual (botões “Nova campanha”/“Nova conexão” **não** clicados).
- Escopo testado nesta rodada: somente as rotas indicadas no finding R-09 — `/campanhas` e `/conexoes` — mais o retorno a `/inbox`. `/dashboard` já tinha evidência direta nas rounds 08–09 e foi reverificada como ponto de partida (rail intacto), sem nova screenshot dedicada.

## 1. Campanhas pelo rail — PASS

1. Em `/dashboard` autenticada, clique no link real do rail **“Campanhas”** (`href="/campanhas"`, role link).
2. URL final: **`https://assessoriavant.com.br/campanhas`** — título `avantCRM`. Sem redirecionamento, sem blank state, sem dev-gate observado para `limawebvision@gmail.com` (a view renderizou integralmente).
3. Conteúdo principal visível: header “1 / 1 campanha” com chips “Em execução: 0 · Pausadas: 0 · Finalizadas: 1”, card “Campanhas” + botão “+ Nova campanha” (não clicado), tabela “Todas as campanhas” (Campanha/Status/Conexão/Origem/Limite-dia/Hoje/Criada/Ações) com 1 linha real — “Teste envio IA – 555199309404 · Finalizada · t este · Contatos · 10 · 0/10 · 16 de dez. de 2026, 06:50”. Rail completo e item Campanhas destacado.
4. Evidência: `01-campanhas.png`.

## 2. Conexões pelo rail — PASS

1. De `/campanhas`, clique no link real do rail **“Conexões”** (`href="/conexoes"`, role link).
2. URL final: **`https://assessoriavant.com.br/conexoes`** — título `avantCRM`. Sem redirecionamento/erro.
3. Conteúdo principal visível: título “Conexões WhatsApp” + botão “+ Nova conexão” (não clicado), tabela (Nome/Provedor/Instância/Telefone/Agente IA Padrão/Status/Ações) com 1 conexão real — “t este · Dono: Você · Baileygate · teste · — · Agente IA padrão: Nenhum · ● Conectado/Teste”. Rail completo e item Conexões destacado.
4. Evidência: `02-conexoes.png`.

## 3. Retorno a `/inbox` pelo rail — PASS

1. De `/conexoes`, clique no link real do rail **“Caixa de entrada 99+”** (`href="/inbox"`, role link).
2. URL final: **`https://assessoriavant.com.br/inbox?canal=conn-138db8a1ea93de63`**.
3. View do inbox carrega full-viewport (sem rail, como esperado fora do `AppLayout`): “Caixa de entrada / Conversas 296 / Buscar conversas (Ctrl+K) / Todas 296 / Não lidas 22 / Com IA 37 / Sem CRM 36 / chip ‘t este 21’”, lista (Mae/Minha Vida💞/Gabriel Pagoto/Fabiano…) e coluna central “Selecione uma conversa” (empty-state — nenhuma conversa aberta/clicada nesta rodada).
4. Evidência: `03-inbox-retorno.png`.

## 4. Console / rede nas três navegações — PASS

| Navegação | console (warnings/errors atribuíveis à view) | errors tool | `pulsedesk/index.html` | `.aud` | falhas ≥400 no tool de requests |
|-----------|------------------------------------------------|-------------|------------------------|--------|---------------------------------|
| Campanhas (rail) | 0 | 0 | 0 | 0 | 0 |
| Conexões (rail) | 0 | 0 | 0 | 0 | 0 |
| Retorno `/inbox` (rail) | 0 | 0 | 0 | 0 | 0 |

- Zero requisições a `pulsedesk/index.html` nas três navegações — confirmado também via PerformanceObserver/Resource Timing (56 resources no total acumulado da sessão, 0 `pulsedesk/index.html`, 0 `.aud`; resources são `/api/*` e avatares `pps.whatsapp.net`, classificados à parte e sem falha atribuível às views).
- Nenhum erro/warning de console atribuível a Campanhas, Conexões ou ao retorno ao inbox nesta rodada.

## 5. Dev-gate de Campanhas — não observado

- `/campanhas` abriu diretamente pelo rail com o usuário de teste `limawebvision@gmail.com` (sessão herdada da abertura em `/inbox`): URL final `/campanhas`, conteúdo integral (item 1 acima). Não houve redirecionamento, página em branco nem bloqueio; nenhuma tentativa de contorno por script/storage/URL manipulada.

## Screenshots (`.replica-evidence/round-10/`)

| Arquivo | Estado |
|---------|--------|
| `01-campanhas.png` | `/campanhas` pelo rail — lista íntegra, 1 campanha Finalizada |
| `02-conexoes.png` | `/conexoes` pelo rail — “Conexões WhatsApp”, conexão `t este` Conectado |
| `03-inbox-retorno.png` | Retorno pelo rail a `/inbox?canal=…` — view full-viewport do inbox |

## Conclusão

- **Campanhas: PASS. Conexões: PASS. Retorno a `/inbox`: PASS.** (console 0/0 nas três; zero `pulsedesk/index.html`; zero `.aud`.)
- Com `/dashboard` já evidenciada nas rounds 08–09, R-09 passa a **aprovado no escopo efetivamente testado** (“dashboard, campanhas, conexões e retorno ao inbox”) — **não** generalizado para “todas as rotas”: Negócios, Contatos, Agenda, Atividades, Meu Financeiro, Equipe, Novidades e Console SaaS seguem sem evidência direta de browser nesta série.
- Residuais honestos preservados: contadores Com IA/Sem CRM oscilam (round-04 e rounds 08–09); ações ocultas por hover não são focáveis por Tab sem hover (round-07); mobile R-03 não testado.
