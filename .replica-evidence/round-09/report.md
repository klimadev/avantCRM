# Round 09 — Retorno pós-login para `/inbox` + regressão login direto → `/dashboard`

- URL base: `https://assessoriavant.com.br/inbox` (e `/login`, `/dashboard`), desktop 1440×900, Chromium gerenciado (headless)
- Método: somente UI real (cliques/digitação/submissão de login). Nenhuma manipulação de storage/script para simular sessão; nenhuma edição de código-fonte; nenhum build/typecheck/testes.
- Causa da correção sob teste (informada pelo LEAD): em `App.tsx`, a rota `/login` redirecionava fixo a `/dashboard` antes do `navigate(state.from)` do LoginPage; a correção valida `from` e só então redireciona. Build web verde (`index-CgxKfAKn.js`).

## 1. Logout → `/inbox` sem sessão → login → `/inbox` — PASS

1. Em `/dashboard` autenticada (`limawebvision@gmail.com`), clique no botão real **“Sair da conta”** (rail) → `https://assessoriavant.com.br/login`. Evidência: `00-login-apos-logout.png`.
2. Sem sessão, `goto https://assessoriavant.com.br/inbox` → URL final **`https://assessoriavant.com.br/login`** (formulário E-mail/Senha/Entrar). **Redirect sem sessão confirmado de novo.**
3. Login pela UI (`limawebvision@gmail.com` / `12345678`, botão “Entrar”) → URL final **`https://assessoriavant.com.br/inbox?canal=conn-138db8a1ea93de63`** (o `from` com `?canal=` preservado), view do inbox full-viewport: “Caixa de entrada / Conversas 296 / Buscar conversas (Ctrl+K) / Todas 296 / Não lidas 16 / Com IA 19 / Sem CRM 18”, lista com Mae/Minha Vida/Gabriel Pagoto/Fabiano… e coluna central “Selecione uma conversa”. **NÃO é o dashboard.** Evidência: `01-pos-login-inbox.png`.
   - Contraste com a round-08, em que o mesmo fluxo aterrissou em `/dashboard`.

## 2. Regressão do padrão: login direto por `/login` sem `from` → `/dashboard` — PASS

1. De `/dashboard` autenticada, logout de novo pela UI (“Sair da conta”) → `/login` (caminho direto, sem `state.from` de uma rota protegida).
2. Login pela UI com as mesmas credenciais → URL final **`https://assessoriavant.com.br/dashboard`** (rail completo + “Resumo consolidado do seu escopo”, “Crie o primeiro funil”, “Pipeline vazio”). Evidência: `02-login-direto-dashboard.png`.
   - A correção não quebrou o padrão: sem `from` válido, o fallback continua `/dashboard`.
   - Caminho reproduzível com segurança pela UI; sem bloqueio.

## 3. Console / rede nas duas sequências — PASS (com nota `/api/auth/me` 401 na seq. 1)

| Sequência | console | errors | `pulsedesk/index.html` | `.aud` | falhas ≥400 |
|-----------|---------|--------|------------------------|--------|-------------|
| 1 (logout → `/inbox` sem sessão → login → `/inbox`) | 0 | 0 | 0 (47 reqs desde o clear) | 0 | 1× `401 GET /api/auth/me` (esperado: probe de sessão sem cookie antes do redirect para `/login`; sem entrada de console) |
| 2 (logout → `/login` direto → login → `/dashboard`) | 0 | 0 | 0 (14 reqs desde o clear) | 0 | 0 |

- Zero requisições a `pulsedesk/index.html` nas duas sequências; nenhuma mídia `.aud` abortada (`ERR_ABORTED`) nesta rodada.

## Screenshots (`.replica-evidence/round-09/`)

| Arquivo | Estado |
|---------|--------|
| `00-login-apos-logout.png` | `/login` após “Sair da conta” pela UI |
| `01-pos-login-inbox.png` | Pós-login via redirect de `/inbox` sem sessão → **view do inbox** (`/inbox?canal=…`), não dashboard |
| `02-login-direto-dashboard.png` | Login direto sem `from` → `/dashboard` íntegra (rail + resumo) |

## Conclusão

- **Redirect sem sessão + retorno pós-login para `/inbox`: PASS** (evidência direta round-09; corrige o FAIL da round-08).
- **Login direto sem `from` → `/dashboard`: PASS** (sem regressão do padrão).
- **Console 0/0 nas duas sequências; zero `pulsedesk/index.html`; nenhuma `.aud` abortada.**
- R-09 segue **parcial**: só `/dashboard` teve evidência direta de browser; `/campanhas`, `/conexoes` e demais rotas não foram abertas nesta série.
