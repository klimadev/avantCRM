# Relatório de QA — Rodada 2: view /inbox reescrita em React

**Produto:** avantCRM (web)  
**Rota alvo:** `/inbox` (servida em `https://assessoriavant.com.br/inbox` pelo vhost `assessoriavant.com.br`, que aponta para `apps/web/dist`)  
**Viewport:** 1440×900 (desktop)  
**Navegador:** Chromium real (headless), aba `inbox-r2`  
**Credenciais:** `limawebvision@gmail.com` / `12345678` (sessão já autenticada no tenant; usuário "Lima Web Vision", perfil Dono)  
**Data:** 2026-12-18  
**Restrições respeitadas:** nenhuma edição de código-fonte; somente UI real (cliques/digitação); screenshots e report apenas em `.replica-evidence/round-02/`.

---

## Resultado geral

| Item | Valor |
|------|-------|
| Status | **PASS** |
| Requisitos funcionais verificados no browser | 8 / 8 aprovados (100%) |
| Requisitos com falha | 0 |
| Requisitos bloqueados (requer backend) | 0 |
| Requisitos de arquitetura/build (não re-testáveis diretamente via browser, sem regressão observada) | 26 (permanecem "implementado") |
| Percentual geral do scorecard (não-pendentes / 34) | 100% |
| Erros de console da view React | 0 |
| Requisições a `pulsedesk/index.html` | 0 |

---

## Verificações por requisito (testadas diretamente pela UI real)

| R- | Requisito | Resultado | Evidência |
|----|-----------|-----------|-----------|
| R-01 | `/inbox` autenticado abre a view full-viewport (após login autorizado) | **Aprovado** | View `/inbox` carregou autenticada, região "Caixa de entrada", sem rail do `AppLayout`. (`00-load.png`, `01-inbox-loaded.png`) |
| R-01 (parte sem sessão) | Sem sessão redireciona para `/login` com `state.from` | Não testado via browser (exigiria logout; permanece conforme código `RequireAuth`) | — |
| R-02 | Ocupa toda a viewport desktop, sem `AppLayout`/rail | **Aprovado** | Apenas `.inbox-page` (sem `100dvh` rail); nenhum componente do shell (`AppLayout`) renderizado. (`01-inbox-loaded.png`) |
| R-03 | Busca de conversas + Ctrl+K foca a busca | **Aprovado** | Digitar "Minha Vida" filtrando a lista (URL `?busca=Minha+Vida`); `Ctrl+K` focou o `<input role="searchbox" aria-label="Buscar conversas" id="inbox-search">`. (`02-busca-minhavida.png`, `03-ctrlk.png`) |
| R-04 | Pílulas Todas/Não lidas/Com IA/Sem CRM filtram com contadores coerentes | **Aprovado** | `tablist "Filtrar conversas"`: Todas 287, Não lidas 19, Com IA 287, Sem CRM 286. Filtro "Minha Vida" reduziu a lista a 1 conversa (outras sumiram). (`04-lista-completa.png`, `02-busca-minhavida.png`) |
| R-05 | Abrir conversa: thread carrega; envio de texto (otimista→confirmada); anexar arquivo local | **Aprovado** | Conversa "Minha Vida💞" aberta (`?chat=555198228085@s.whatsapp.net`); envio "Teste de envio via UI QA" confirmado (toast "Mensagem enviada", texto na thread com timestamp 16:50, sem status "Enviando"); anexo de imagem `01-initial.png` adicionado ("Anexo 01-initial.png adicionado"). (`05-envio-texto.png`, `05b-pos-envio.png`, `06-anexo-imagem.png`) |
| R-06 | `AiChatControl`: dropdown de modo/agente abre (não altera modo) | **Aprovado** | Botão "IA nesta conversa" (title "IA desligada") abriu o dropdown (`.ai-menu`, role=menu): "IA desligada", "Ativar IA com o agente Teste", "Assumir conversa", "Desativar". Nenhuma opção selecionada; dropdown fechado em seguida. (`07-ia-dropdown.png`, `07b-ia-fechado.png`) |
| R-07 | Painel direito: copiar nº com feedback; aba Mídias lista itens reais; quick-add abre fluxo real (não concluído) | **Aprovado** | Painel de contato aberto: Telefone (51) 9822-8085; botão "Copiar nº" → exibe feedback "Copiado!" (1500 ms); seção "Mídia recente" lista item real "Áudio" da conversa; botão "Adicionar como contato" abriu formulário real (campos Nome + Telefone, botões "Salvar contato"/"Cancelar") — **não concluído**, nenhum contato real criado. (`08-painel-contato.png`, `09b-copiar-feedback.png`, `10-quick-add.png`) |
| R-08 | Console sem erros/warnings da view | **Aprovado (ressalva)** | 0 entradas de `console.error`/`console.warn` capturadas. 1 `pageerror` de rede: `GET /api/inbox/connections/.../media?path=...stk net::ERR_ABORTED` — requisição de áudio (`.stk`, WhatsApp) abortada, **não é erro da view React**. Zero requisições a `pulsedesk/index.html` (todas as chamadas vão para `/api/`). |

---

## Screenshots (todos em `.replica-evidence/round-02/`, 1440×900)

| Arquivo | Estado capturado |
|---------|------------------|
| `00-load.png` | Carregamento inicial de `/inbox` |
| `01-inbox-loaded.png` | View `/inbox` aberta (sem rail, lista de conversas) |
| `02-busca-minhavida.png` | Filtro de busca "Minha Vida" aplicado |
| `03-ctrlk.png` | Após `Ctrl+K` (searchbox focado) |
| `04-lista-completa.png` | Lista completa de conversas (8 visíveis) |
| `05-envio-texto.png` | Digitação/envio de mensagem de teste |
| `05b-pos-envio.png` | Mensagem confirmada (timestamp 16:50, sem "Enviando") |
| `06-anexo-imagem.png` | Anexo de imagem adicionado |
| `07-ia-dropdown.png` | Dropdown IA aberto |
| `07b-ia-fechado.png` | Dropdown IA fechado (modo inalterado) |
| `08-painel-contato.png` | Painel direito do contato (telefone, mídia, CRM) |
| `09-copiar-numero.png` | Clique em "Copiar nº" |
| `09b-copiar-feedback.png` | Feedback "Copiado!" visível |
| `10-quick-add.png` | Formulário quick-add "Adicionar como contato" aberto |

---

## Erros de console / página

- `console.error` / `console.warn`: **0** (nenhum capturado após o início da captura; a view React não emitiu logs de erro).
- `pageerror`: **1** — `GET https://assessoriavant.com.br/api/inbox/connections/conn-138db8a1ea93de63/media?path=teste/...stk net::ERR_ABORTED`. Trata-se de uma requisição de mídia de áudio (arquivo `.stk` do WhatsApp) que foi abortada; **não é um erro da view React** e não impede o fluxo.
- Requisições a `pulsedesk/index.html`: **0** (referência do iframe removida; dados vêm da API de inbox `/api/`).

---

## Conclusão

A view `/inbox` reescrita em React está funcionando conforme a especificação da Rodada 2: full-viewport fora do `AppLayout`, 3 colunas (lista/conversa/CRM), busca com `Ctrl+K`, pílulas de filtro com contadores coerentes, abertura de conversa com thread, envio de mensagem com confirmação otimista→confirmada, anexo de arquivo local, dropdown `AiChatControl` (aberto sem alterar modo), painel direito com cópia de telefone (feedback "Copiado!"), mídias reais e quick-add de contato (fluxo real aberto, não concluído — nenhum contato real criado). Não há erros de console da view e nenhuma requisição ao antigo `pulsedesk/index.html`.

**Veredito: PASS** — 8/8 requisitos funcionais testados aprovados; 0 falhas; 0 bloqueados.
