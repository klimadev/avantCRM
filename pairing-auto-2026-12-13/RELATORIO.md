# Pareamento WhatsApp automático — prova real (2026-12-13)

## Diagnóstico do fluxo anterior
- QR buscado 1x na abertura; countdown fixo de 60s (`QR_FRESH_MS=60_000` no adaptador) dessincronizado da rotação real do WhatsApp (~20s, log do gate). Ao zerar, overlay "Expirou" exigia clique — mesmo com QR já girado no servidor.
- Erros transitórios (409 "no QR within timeout", 500/502, timeout) viraram banner seco na 1ª falha (`phase='error'`), exigindo clique manual em "Tentar de novo"/"Gerar novo QR".
- Abertura podia ficar até ~20s em "Gerando seu código…" esperando o gate (`QR_WAIT_MS=20_000`), sem skeleton/aria-busy.
- Aba Código sempre vazia (telefone não pré-preenchido); sucesso exigia clique em "Começar a usar" (lista só atualizava via `onConnected`, sem banner).

## SSE do gate — decisão com evidência
O gate expõe `GET /v1/instances/:instance/events` (SSE: `session.status` imediato, `session.qr`, heartbeat 15s; ver `/var/www/baileygate/baileygate/dist/http/app.js:647-691`). **Não usado server-side**: o handler registra `gate.bus.on("session.qr", ...)` **sem filtrar por instância** (linhas 688-691 — `session.status`/`message` filtram, `session.qr` não), então um cliente receberia QR de outra instância; somado a streams longas por conexão num host com ~3,9 GiB de RAM. Ficou polling bem-feito com dedupe + troca por `version` (latência ≈ poll, sem stream aberto). Decisão registrada em `baileygate-pairing.ts:23-27` e PAIR-010.

## Melhorias (item → arquivo:linha)
1. **QR sempre fresco sem clique**: `version` (sha256[0:16] do QR bruto) + `rotatedAt` (1ª observação) no adaptador (`baileygate-pairing.ts:58`, `:113-121`; teto `QR_FRESH_MS=25_000` em `:50`); UI troca o `<img>` (key por versão) quando `version` muda, via refresh silencioso agendado por `expiresAt` (`ParearConexaoSheet.tsx:196` apply, `:306` schedule, `:402` efeito). Contrato: `packages/contracts/src/index.ts:810,814`.
2. **Countdown honesto**: removido o 60s fixo; texto é "Atualiza sozinho em mm:ss" ancorado em `rotatedAt`+teto (25s) e, sem versão observada, "Atualiza sozinho…" sem número (`ParearConexaoSheet.tsx:521-540`, render `:677-685`). Regra no design-spec: PAIR-009 (+ PAIR-004 superseded).
3. **Retry em camadas**: backend classifica transitório com `retryable:true` (409 sem QR, 5xx, rede/timeout) vs imediato (`retryable:false`: sem credencial, 401/403, 404) — `baileygate-pairing.ts:109-110,153,165,187,202,207`; UI "Tentando novamente… n/3" backoff 1s→2s→4s teto ~40s, só depois banner com "Tentar de novo" reiniciando o ciclo sem recriar instância (`ParearConexaoSheet.tsx:36-41,227-246,261-289,538,648-653`). Dedupe backend: `pairingQrInflight` 1 chamada ao gate p/ pedidos simultâneos à mesma conexão (`campaigns.service.ts:302-326,394`).
4. **Primeira resposta rápida**: skeleton "Preparando seu QR…" na moldura + stepper visível + `aria-busy` (`ParearConexaoSheet.tsx:662-666,573`; CSS `.parear-qr-skeleton-box`); retry cobre a demora.
5. **Pairing code 1 clique a menos**: telefone conhecido (sync da conexão ou `localStorage["parear-phone:<id>"]`, sem segredo) pré-preenche (máscara BR) e a aba Código já abre com o código gerado automaticamente (`ParearConexaoSheet.tsx:57-68,348,367-385,496`); sem telefone: máscara + validação pt-BR junto ao campo; Copiar→Copiado mantido.
6. **Sucesso automágico**: check + ~1,2s (`AUTO_CLOSE_MS`) → fecha sozinho, lista com pill Conectado + banner "WhatsApp conectado" 8s (`ConexoesPage.tsx:62,112-121,307-315`); com foco dentro do Sheet NÃO fecha (adia até blur; "Começar a usar" manual equivalente) (`ParearConexaoSheet.tsx:170-193,573-593`). Onboarding lê estado na montagem (sem estado paralelo novo).
7. **Não martelar nem vazar**: polling/refresh/retry pausam oculta/offline (retry reagenda a mesma tentativa), api key só server-side, escopo `connectionRowOrThrow` (tenant+dono) intacto em todos os endpoints.

## Contrato novo
`PairingQrDto.version?: string|null`, `rotatedAt?: string|null`, `retryable?: boolean`; `PairingStatusDto.retryable?: boolean` (`packages/contracts/src/index.ts:803-833`). Nenhuma dependência nova. DTO aditivo (retrocompatível).

## Gates
- contracts build ✓ · typecheck api ✓ web ✓ (sequencial; paralelo estourou SIGTERM por RAM)
- api vitest: **20 arquivos / 159 testes** ✓ (incl. pairing: retryable vs não, dedupe=1 chamada, version muda c/ payload, escopo)
- web vitest: **15 arquivos / 142 testes** ✓ (Sheet 13/13: rotação sem clique, retry c/ contador, esgotar→manual, auto-close ± foco, préfill código, reduced-motion)
- lint: sem erro novo nos arquivos tocados (restam pré-existentes alheios; 1 warning de disable removido)
- Publicação: contracts→api build (`dist/main.js` conferido) → `pm2 reload avantcrm-api` (online, HTTP 401 não-autenticado esperado) → web build `✓ built`
- Testes pinados atualizados só onde o comportamento mudou legitimamente: (b) countdown honesto, (c) overlay→refresh silencioso, (e) auto-close, (f) erro não-retryable imediato — motivos nos títulos/comentários.

## Prova real logada em produção (sem parear/escanear)
Credencial do assignment (limawebvision@gmail.com). Conexão `teste-inspecao-20261213` ("Teste QR inspeção", Aguardando QR).

| Hora (Brasília) | O que aconteceu | Evidência |
|---|---|---|
| 16:15:45-03 | Clique "Parear" → QR real renderizou (~2,5s depois da captura), `version=33042358274e0197`, texto "Atualiza sozinho em 0:24" | `01-abertura-qr.png` |
| 16:16:02-03 (~17s depois) | **Sem nenhum clique**: `version` mudou p/ `67e46faaa89c3ddf`, countdown voltou a 0:25 — troca automática provada por DOM + screenshots com QRs diferentes | `03-pos-rotacao.png` (comparar com 01) |
| 16:16:4x-03 | Aba "Código de pareamento" abre com campo (sem telefone conhecido nesta conexão — campo vazio, como esperado) | `04-aba-codigo.png` |
| 16:17:0x-03 | "Parear depois" fecha; lista mantém pill "Aguardando QR" + botão "Parear" | `05-lista-apos-fechar.png` |
| 16:16-16:17-03 | Segunda sessão de captura (Puppeteer): rotação `67e46faaa89c3ddf` → `f2daf6a3e4d5f9eb` aguardada via `waitForFunction` sem clique | (mesmos PNGs sobrescritos) |

Log do gate (correlação): `2026-12-13T16:15:46` socket abriu e emitiu QR (`"connectReason":"USER_ACTIVATED"`) logo após a abertura; o ciclo de rotação ~20s aparece nas trocas de `version` acima. NÃO escaneei, NÃO pareei, NÃO enviei mensagens. A conexão segue desconectada/aguradando QR.

Nota de captura: as 1ªs tentativas via `tab.screenshot()` salvaram 27 bytes (texto) em vez de PNG; recapturei via `tab.run`/Puppeteer — PNGs reais (97–132 KB, 1706×960) conferidos com `file`.

## Resíduo honesto
- Sucesso ponta-a-ponta (escanear de verdade) **não** foi exercido — proibido pelo assignment; coberto por testes de cenário com fakes nomeados (auto-close ± foco, banner na lista).
- `expiresAt` continua teto estimado (backend +25s); a verdade é a troca de `version` no refresh — se o gate demorar > teto, o countdown pode chegar a 0:00 e o refresh seguinte corrige (nunca exibe número negativo nem QR velho como fresco por mais que um ciclo de poll).
- SSE do gate segue não usado (motivo acima); se o gate filtrar `session.qr` por instância, dá para plugar o stream no backend mantendo o mesmo contrato `version/retryable`.
- Host com RAM crítica: typechecks/testes em paralelo levam SIGTERM — gates rodados sequenciais.
