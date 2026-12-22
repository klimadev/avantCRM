# Reteste browser — round-04 — `/inbox` 1440×900

- URL: `https://assessoriavant.com.br/inbox` (redirecionou para `?canal=conn-138db8a1ea93de63`)
- Viewport: 1440×900 (deviceScaleFactor observado 1.25)
- Sessão: já autenticada (sem login manual necessário)
- Restrições respeitadas: somente UI real, sem edição de código, sem build/testes, sem envio de mensagem, sem salvar contato.

## Resultado por item

### 1. Busca `Fabiano` — PASS
- Digitação no campo `Buscar conversas` com `Fabiano`: lista filtrou para 1 conversa (`Fabiano — Você: Áudio 18:17`, botão `Fabiano. Você: Áudio`).
- Evidência: `01-busca-fabiano.png`.
- Limpeza (campo esvaziado): lista restaurada (`Mae`, `Minha Vida💞`, `Gabriel Pagoto`, `Fabiano`, … voltam).

### 2. Busca vazia/limpeza — contadores não zeram — PASS (com ressalva de oscilação)
Valores observados (`tab` Todas / Não lidas / Com IA / Sem CRM):
- Inicial: 296 / 23 / 37 / 36
- Após buscar `Fabiano`: 296 / 23 / 55 / 54
- Após limpar (1,5s e +2s): 296 / 23 / 55 / 54 (estável nas duas leituras)
- Depois, com conversa aberta/polling: 296 / 23→22 / 253→271→289 / 252→270→288

Nenhum contador zerou por causa da busca/limpeza. Ressalva: `Com IA`/`Sem CRM` oscilam/subem progressivamente ao longo da sessão (37→289), sem relação com a limpeza em si — vale investigar separadamente, mas não é o defeito “zerar após busca”.

### 3. ChannelSwitcher — PASS
- Header da lista mostra chip compacto laranja `● t este 22` (varia 21→22→23 conforme contagem) dentro da área de filtros, abaixo de Todas/Não lidas/Com IA/Sem CRM.
- Não há texto solto `t este21` na UI visível. O `t este21` da leitura inicial era concatenação nome+contagem na extração de texto (`t este` + `21`).
- Evidências: `02-channel-header.png`, `02b-channel-header-crop.png`, `00-initial.png`.

### 4. AiChatControl — Escape — PASS
- Botão `IA nesta conversa` (descrição `IA desligada`, `expanded=false`) abre dropdown (`expanded=true`): combobox `Ativar IA com o agente` = `Teste`, botões `Ativar IA nesta conversa` / `Desativar`. Evidência: `03a-ia-aberta.png`.
- `Escape`: dropdown fecha (`expanded=false`, foco volta ao botão), nenhuma opção selecionada, estado continua `IA desligada`.
- Evidência pós-Escape: `03-ia-escape.png`.

### 5. Ações por bolha (hover) — FAIL
- Sem hover (mouse em área neutra 700,400, aguardado 600ms+): botões circulares de ação (Responder/Editar/Apagar, classe `inbox-bubble-action`) aparecem visíveis em **todas** as bolhas visíveis na tela, à esquerda de cada bolha.
- Medição DOM (sem hover, neutro e com hover na bolha `Opa, blz…`): todos os `.inbox-bubble-action` amostrados com `opacity:1`, `visibility:visible`, `display:grid` (44×44) — idêntico nos três estados.
- Com hover sobre uma bolha: visualmente igual (ações já estavam em todas).
- Evidências: `04-bolhas-sem-hover.png` (ações em todas as bolhas), `05-bolha-hover.png`.
- Sem overlap direto bolha×botões (ficam justapostos à esquerda), mas o requisito “ocultas sem hover em desktop” **não** é atendido.

### 6. Empty state — PASS
- Capturado no estado inicial, antes de abrir conversa (sem enviar nada): `06-empty-state.png`.
- Coluna 2 centralizada: ícone, título `Selecione uma conversa`, textos `Escolha um contato na lista ao lado…` / `Toque numa conversa… Sem conversa aberta, nada é enviado…` centralizados na coluna do meio.
- Observação: após abrir uma conversa não há botão óbvio de “voltar” testado; o teste foi feito no estado inicial acessível.

### 7. Regressões rápidas — PASS
- Conversa abre: clique em `Fabiano` abre histórico (datas, bolhas, áudio), header `Fabiano / WhatsApp`, composer `Mensagem`. Evidências: `04-bolhas-sem-hover.png`, `07-painel-direito.png`.
- Painel direito 3ª coluna: `Contato` abre painel à direita com `Fechar painel do contato`, Telefone `(51) 9888-6668`, `Copiar nº`, `Fora do cadastro`, `Adicionar como contato`, follow-ups, `Mídia recente`. Evidência: `07-painel-direito.png`.
- Copiar nº: botão `Copiar número para a área de transferência` → feedback `Copiado!` no lugar de `Copiar nº`; clipboard lido = `555198886668`. Evidência: `08-copiar-numero.png`.
- Quick-add: `Adicionar como contato` abre formulário (Nome `Fabiano`, Telefone, Tipo `Lead`, `Salvar contato`/`Cancelar` — `09-quickadd-aberto.png`); `Cancelar` fecha o formulário sem salvar (botão `Adicionar como contato` volta, `Salvar contato` some do texto). Evidência: `09b-quickadd-cancelado.png`. Nenhum salvamento/envio feito.

### 8. Console/rede — PASS (com registro separado)
- Console (`console({limit:200})`): 0 entradas.
- Errors: 2 entradas `requestfailed` — `GET /api/inbox/connections/conn-138db8a1ea93de63/media?path=teste%2F….aud: net::ERR_ABORTED` (áudio). Não é `.stk`.
- Rede: filtros `pulsedesk`, `.stk` e `pulsedesk/index.html` = 0 requisições; nas 200 requisições amostradas, nenhuma com status ≥400. Falha `.stk`: nenhuma observada nesta rodada (separada das `.aud` ERR_ABORTED acima).

## Defeitos restantes
1. **[FAIL item 5] Ações de bolha sempre visíveis** em todas as mensagens, sem depender de hover/foco (`opacity:1` permanente em `.inbox-bubble-action`).
2. Ressalva item 2: contadores `Com IA`/`Sem CRM` oscilam/subem durante a sessão (37/36 → 289/288); não zeram com busca/limpeza, mas a instabilidade merece acompanhamento.

## Conclusão honesta
**NÃO 100%.** 7 de 8 itens obrigatórios PASS (item 2 com ressalva de oscilação que não zera); item 5 (ações por bolha ocultas sem hover) **FAIL** confirmado por screenshot e medição DOM. Não houve envio de mensagem nem salvamento de contato.

## Evidências (`.replica-evidence/round-04/`)
- `00-initial.png`, `01-busca-fabiano.png`
- `02-channel-header.png`, `02b-channel-header-crop.png`
- `03a-ia-aberta.png`, `03-ia-escape.png`
- `04-bolhas-sem-hover.png`, `05-bolha-hover.png`
- `06-empty-state.png`
- `07-painel-direito.png`, `08-copiar-numero.png`
- `09-quickadd-aberto.png`, `09b-quickadd-cancelado.png`
