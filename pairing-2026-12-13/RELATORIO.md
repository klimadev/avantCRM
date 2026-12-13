# Pareamento WhatsApp dinâmico — relatório (2026-12-13)

## Contrato Baileygate: REAL (não assumido)
Fonte: servidor real em `/var/www/baileygate/baileygate` (PM2 `baileygate`, porta 3000),
`dist/http/app.js` + probe HTTP ao vivo. Adaptador único: `apps/api/src/crm/baileygate-pairing.ts`.

| Endpoint real | Resposta | Uso no avantCRM |
|---|---|---|
| `GET /v1/instances/:instance` | `{instance,status:disconnected\|connecting\|connected,createdAt,userId,qr?}` (qr bruto pendente) | status + detecção de QR pendente |
| `GET /v1/instances/:instance/qr?format=svg&timeout=` | corpo SVG; 409 se conectado ou sem QR no timeout; `resolve()` revive a sessão (nunca cria instância nova) | QR renderizado |
| `POST /v1/instances/:instance/pairing-code {phone}` | `{code}` (phone só dígitos c/ DDI) | código de pareamento |

Divergências absorvidas no adaptador (a UI só vê o contrato interno):
- Gate **não informa expiração** do QR → `expiresAt = +60s` estimado (frescor); ao zerar, a UI pede QR novo ao **mesmo** endpoint.
- Gate **não devolve o telefone** conectado nestes endpoints → `phone: null`; número da lista segue do `syncPhone` existente.
- Estado `pairing` não existe no gate → derivado localmente quando um código foi emitido (Set no serviço).
- Erros do gate (`{error,code,requestId}`) → mensagens pt-BR com próximo passo; api key só no servidor (cofre/env), nunca no cliente.

Endpoints internos novos (`ConexoesController`, escopo tenant/dono via `scopeCondition`):
- `POST /api/conexoes/:id/qr` → `{status,qrSvg?,expiresAt?,phone?,message?}`
- `GET /api/conexoes/:id/status` → `{status,phone?,message?}` (polling leve)
- `POST /api/conexoes/:id/pairing-code {phone}` → `{status,code?,phone?,message?}`
Status normalizados: `disconnected|qr|pairing|connected|error`. Ao conectar/pedir QR, persiste `connected`/`connecting` na conexão (onboarding deriva daí, sem estado paralelo — verificado em `OnboardingService`).

## Jornada implementada
1. **Criar → Parear**: `NovaConexaoSheet` não fecha mais no 201; abre `ParearConexaoSheet` (stepper 1 Criar → 2 Parear, rail laranja no ativo) mantendo contexto. Fechar no meio volta à lista.
2. **Passo Parear**: QR SVG grande sobre fundo branco forçado (`--qr-bg`), cantos de trilho-rail 3px sem glow; abas QR | Código (código mono agrupado + Copiar→Copiado); countdown; expirado esmaece com overlay "Expirou" + "Gerar novo QR" (repete só o pedido do QR); polling 2,5s com backoff, pausa oculta/offline (padrão Inbox); textos de estado humanos; sucesso com check desenhado, telefone, "Começar a usar" → `/inbox` (dev-route) ou `/campanhas`; sem áudio; erro vira banner pt-BR + "Tentar de novo".
3. **Depois**: linha desconectada/conectando ganha botão texto primário **Parear** na célula de status (visível no desktop; os rótulos das ações-ícone são `display:none` fora do mobile); pill `connecting` virou "Aguardando QR" com pulso sutil (parado sob reduced-motion). Editar segue separado.
4. **Destinos**: `ParearConexaoSheet.successPath` permite ao chamador fixar o destino (Campanhas pode passar `/campanhas` se quiser).

## Gates (executados)
- contracts build ✓ · typecheck api ✓ · typecheck web ✓
- api: **156 testes** ✓ (inclui `test/pairing.service.test.ts` — 10 novos: normalização qr/connected/409, erro sem vazar chave/stack, escopo OWN 404 sem chamar o gate, pairing-code + estado local, expirado repete QR sem criar instância)
- web: **131 testes** ✓ (inclui `ParearConexaoSheet.test.tsx` — 8 novos, cenários (a)–(h) com fakes nomeados dos endpoints internos; nunca o gate real)
- lint: sem erro novo nos arquivos novos (`ParearConexaoSheet*`, adaptador, testes); erros pré-existentes em `InboxPage`/`ConexoesPage` (baseline 10 em ConexoesPage+NovaConexaoSheet) inalterados
- builds publicados: `apps/api/dist` + `pm2 reload avantcrm-api` ✓ · `apps/web/dist` servido pelo Apache ✓ (401 sem login / 200 web conferidos)

## Verificação logado em produção (limawebvision@gmail.com)
- Logado, abri `/conexoes` na conexão de teste `teste-inspecao-20261213` (não deletada, não pareada).
- **Resposta exata hoje**: a conexão não tem `api_key_encrypted` e o `.env` não define `BAILEYGATE_DEFAULT_API_KEY` → os 3 endpoints devolvem `status:error` com "Esta conexão ainda não tem credencial configurada…" (201/200, sem stack, sem chave). A UI está nos screenshots nesse estado honesto.
- **Gate real conferido por fora do avantCRM**: `api.baileygate.com` **não resolve DNS neste host** (o gate está em `127.0.0.1:3000`). Via probe local com a chave do limawebvision: criei a instância no gate (201 `connecting`) → `GET /` devolve `qr` bruto pendente; `GET /qr?format=svg` devolveu SVG 409 no timeout de 1s (sessão ainda girando o QR) e QR raw OK; `pairing-code` devolveu código. **Nada foi escaneado/pareado.**
- Screenshots: `01-lista-parear.png` (botão Parear visível) · `02-passo2-erro-credencial.png` (QR vazio + banner) · `03-codigo-aba.png` (aba código).

## Resíduo honesto
- Para o QR **real** aparecer na UI é preciso (a) a conexão apontar para a base alcançável (`http://127.0.0.1:3000` neste host, ou DNS de `api.baileygate.com` corrigido) **e** (b) `api_key_encrypted` (ou `BAILEYGATE_DEFAULT_API_KEY`) dessa conexão. Hoje a conexão de teste tem `baseUrl=https://api.baileygate.com` + chave null → erro legível (não sucesso fingido).
- Telefone conectado só aparece se o gate informar (hoje não informa) ou após o sync existente.
- Expiração de 60s é estimativa de frescor (o gate gira o QR ~20s e reemite; pedir de novo é idempotente).
- `main → sucesso` navega para `/inbox` só para a conta dev (limawebvision); demais usuários vão para `/campanhas`.
