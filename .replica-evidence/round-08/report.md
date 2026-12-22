# Round 08 — Redirect sem sessão + `/dashboard` íntegra + console

- URL base: `https://assessoriavant.com.br/inbox`, desktop 1440×900, Chromium gerenciado (headless)
- Método: somente UI real (cliques/digitação/submissão de login). Nenhuma manipulação de storage/script para simular sessão; nenhuma edição de código-fonte; nenhum build/typecheck/testes; nenhum envio de mensagem/ salvamento de contato.
- Sessão inicial: já autenticada (`limawebvision@gmail.com`, perfil Dono — rail mostra “Lima Web Vision / Dono”).

## 1. Redirect sem sessão (R-01) — redirect PASS; retorno pós-login NÃO observado (foi para `/dashboard`)

Sequência executada apenas pela UI:

1. Em `/dashboard`, clique no botão real **“Sair da conta”** (rail) → URL `https://assessoriavant.com.br/login` (formulário E-mail/Senha/Entrar). Evidência: `00-login-apos-logout.png`.
2. Sem sessão, acesso a `https://assessoriavant.com.br/inbox` (goto) → URL final **`https://assessoriavant.com.br/login`**, formulário de login exibido, console/errors vazios. Evidência: `00b-inbox-sem-sessao-redirect-login.png`.
   - Logo, o **redirect sem sessão para `/login` está confirmado em browser**.
3. Re-login pela UI com `limawebvision@gmail.com` / `12345678` e clique **“Entrar”** → URL final **`https://assessoriavant.com.br/dashboard`** (rail + “Resumo consolidado do seu escopo”), **não** `/inbox`.
   - Logo, o **retorno pós-login para `/inbox` (`state.from`) NÃO foi confirmado**: o fluxo aterrissou em `/dashboard`. Registrado como falha/parcialidade do R-01, não como sucesso.
4. Volta a `/inbox` pela UI: clique no link do rail **“Caixa de entrada 99+”** → `https://assessoriavant.com.br/inbox?canal=conn-138db8a1ea93de63`, busca “Buscar conversas” e lista/pílulas presentes (Todas 296 / Não lidas 22 / Com IA 37 / Sem CRM 36 na leitura do retorno).

Não foi necessário bloquear: havia caminho seguro pela UI (logout real pelo rail + login real).

## 2. Outra rota íntegra — `/dashboard` (R-09, escopo dashboard) — PASS

- `/dashboard` aberta autenticada: rail completo (Dashboard, Negócios, Contatos, Campanhas, Agenda, Atividades, Meu Financeiro, Equipe, Conexões, Caixa de entrada 99+, Novidades, Console SaaS), usuário “Lima Web Vision / Dono”, conteúdo “Resumo consolidado do seu escopo · 0 negócios registrados”, cards “Crie o primeiro funil” / “Pipeline vazio”. Evidência: `01-dashboard.png`.
- Retorno a `/inbox` pelo link do rail “Caixa de entrada” carregou a view (busca + pílulas + lista). Evidência: `02-inbox-retorno.png`.
- Escopo honesto: somente `/dashboard` foi testada nesta rodada; `/campanhas`, `/conexoes` etc. **não foram abertas** — R-09 fica parcial quanto a essas rotas.

## 3. Console / rede das duas rotas — PASS

| Rota | console | errors | `pulsedesk/index.html` |
|------|---------|--------|------------------------|
| `/dashboard` (após `clearConsole`) | 0 entradas | 0 entradas | 0 requisições |
| `/inbox` retorno (após clique no rail) | 0 entradas | 0 entradas | 0 requisições |
| `/inbox` sem sessão → `/login` | 0 entradas | 0 entradas | — (redirect) |
| `/inbox` recarregada autenticada (checagem final) | 0 entradas | 0 entradas | 0 requisições (44 requisições, nenhuma falha ≥400) |

- Mídia `.aud` abortada: **nenhuma observada nesta rodada** (0 `.aud` no log final; nenhum `ERR_ABORTED`). Nas rodadas 3–6 houve 1–2× `GET .../media?...aud: net::ERR_ABORTED`, sempre classificadas à parte.
- Zero requisições a `pulsedesk/index.html` nas duas rotas.

## Screenshots (`.replica-evidence/round-08/`)

| Arquivo | Estado |
|---------|--------|
| `00-login-apos-logout.png` | `/login` após “Sair da conta” pela UI |
| `00b-inbox-sem-sessao-redirect-login.png` | `/inbox` sem sessão → redirect para `/login` |
| `01-dashboard.png` | `/dashboard` íntegra autenticada (rail + resumo) |
| `02-inbox-retorno.png` | Volta a `/inbox` pelo link do rail após o login |

## Conclusão honesta

- **Redirect sem sessão: PASS** (`/inbox` → `/login`, evidência direta round-08).
- **Retorno pós-login para `/inbox`: FAIL/NÃO OBSERVADO** — login aterrissou em `/dashboard`; a volta a `/inbox` só ocorreu por clique explícito no rail.
- **`/dashboard` íntegra: PASS** no escopo testado; demais rotas não testadas.
- **Console limpo nas duas rotas; zero `pulsedesk/index.html`; nenhuma mídia `.aud` abortada nesta rodada.**
- Não declaro 100%: ver scorecard (R-01 parcial, R-09 parcial/escopo, residuais de contadores e de foco por teclado).
