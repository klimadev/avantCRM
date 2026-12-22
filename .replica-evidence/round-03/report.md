# QA Browser — Rodada 03 (`/inbox` React)

- **URL:** https://assessoriavant.com.br/inbox
- **Viewport:** desktop 1440×900 (Chromium headless gerenciado)
- **Sessão:** já autenticada (sem login; nenhum credencial digitada)
- **Método:** somente UI real via browser (clique/tecla/typing). Nenhum envio de mensagem nova, nenhuma alteração de modo de IA, nenhum salvamento de contato, nenhuma edição de código-fonte, nenhum build/teste.
- **Data/hora da sessão:** 2026-12-18 (~19:09–19:11)

## Evidências

| Arquivo | Conteúdo |
|---|---|
| `01-loaded.png` | (rodada anterior, reusado) lista inicial |
| `02-conversa-aberta.png` | conversa "Minha Vida💞" aberta |
| `03-painel-direito.png` | painel Contato aberto (3ª coluna) |
| `04-copiar-feedback.png` | feedback "Copiado!" após Copiar nº |
| `05-ia-dropdown.png` | dropdown do AiChatControl aberto |
| `06-quickadd.png` | formulário "Adicionar como contato" aberto (não salvo) |
| `07-busca.png` | busca por "Fabiano" → "Nenhum resultado" |

## Checagens

### 2. Conversa aberta — PASS (com ressalvas menores)
- Header: avatar medido **40×40px contido** (x=336,y=12.5), nome "Minha Vida💞", canal "WhatsApp". PASS
- AiChatControl visível no header (ícone sparkles, botão "IA nesta conversa", descrição "IA desligada"). PASS
- Thread rolável: elemento `.inbox-messages` scrollHeight=3473 > clientHeight=745. PASS
- Bolhas sem overlap visível; horários/"Entregue" legíveis; mídia e player de áudio renderizados. PASS
- Composer no rodapé ("Mensagem…", anexar, agendar follow-up, enviar). PASS
- Ressalva: botões de ação (responder/editar/apagar) aparecem permanentemente à esquerda de cada bolha enviada — não sobrepõem o texto, mas poluem/ruído visual em telas densas (ver defeitos).

### 3. Painel de contato à direita — PASS
- 3ª coluna **à direita** em 1440×900: `ASIDE.inbox-contact-panel` x=1111, **w=319px** (wrapper `.inbox-panel` w=320). Não full-width abaixo. PASS
- Avatar do painel **56×56px contido** (x=1242.5,y=74). PASS
- Telefone formatado "(51) 9822-8085" + botão "Copiar nº". PASS
- Campos: Nome no WhatsApp, "Mensagens nesta conversa 1.173", bloco "Fora do cadastro", "Adicionar como contato", "Próximos follow-ups", "Mídia recente". PASS

### 4. Copiar nº — PASS
- Clique em "Copiar número para a área de transferência" → botão muda para **"Copiado!"** (visível em `04-copiar-feedback.png`, captura imediata ~150ms).
- Área de transferência confirmada: `555198228085`. PASS

### 5. Dropdown IA (sem selecionar) — PASS (1 defeito menor)
- Aberto via botão "IA nesta conversa" (`expanded=true`): título "IA nesta conversa", estado "IA desligada", combobox "Ativar IA com o agente" = "Teste", aviso "Sem base de conhecimento…", botões "Ativar IA nesta conversa" / "Assumir conversa" / "Desativar". PASS
- Fechado **sem alterar o modo**: clique toggle no mesmo botão (`expanded=false`; estado segue "IA desligada"). PASS
- Defeito: **Escape não fecha** o dropdown (permaneceu `expanded=true` após Escape; só o clique toggle fechou).

### 6. Quick-add aberto, sem salvar — PASS
- "Adicionar como contato" expande formulário no painel: Nome pré-preenchido "Minha Vida💞", Telefone (com DDD) `555198228085`, Tipo `Lead`, botões "Salvar contato"/"Cancelar". PASS
- **Não salvo**: cliquei "Cancelar"; formulário fechou ("Salvar contato" ausente após cancelar). PASS

### 7. Busca + Ctrl+K — PARCIAL / FAIL na busca
- **Ctrl+K foca a busca**: PASS — `document.activeElement` = INPUT com aria-label "Buscar conversas" (classe `text-input`), com foco confirmado via observe (`focused`).
- **Busca textual: FAIL** — digitar "Fabiano" (conversa visível na lista) e também "Mae" resultou em **"Nenhum resultado para …"**, contadores zerados (Todas 0 / Não lidas 0 / Com IA 0 / Sem CRM 0), apesar de as conversas existirem na lista não filtrada. Lista foi restaurada ao limpar o campo (Ctrl+A + Backspace).
- Screenshot: `07-busca.png` (campo com "Fabiano", empty-state).

### 8. Sem envio de mensagem — PASS
Nenhuma mensagem enviada nesta rodada; apenas abertura de conversa/painel/dropdown/quick-add (cancelado), copiar nº e busca (limpa em seguida).

### 9. Console / rede — PASS (com erro `.stk` classificado à parte)
- Console: **0 entradas** (erros/warnings capturados: nenhum texto além do abaixo).
- Errors: **1 entrada**, classificada separadamente conforme instrução:
  `GET /api/inbox/connections/conn-138db8a1ea93de63/media?path=teste%2F5250722b58536e6a4f4236364e5a3663.stk: net::ERR_ABORTED`
  → mídia de áudio `.stk` abortada (relacionada ao player de áudio na thread; não é erro de renderização da página).
- Rede: 162 requisições inspecionadas; **zero requisições a `pulsedesk/index.html`**. PASS

## Divergências já observadas (registradas, não corrigidas)

1. **Capsula/empty-state sem conversa** (de `01-loaded.png`, rodada anterior): card solto no topo + grande área preta vazia. Não revalidado nesta rodada (conversa foi aberta de imediato). Permanece registrada.
2. **"teste21" / "t este21" texto solto**: o ChannelSwitcher ("t este") aparece como texto solto abaixo das pílulas, com número de contagem colado ("21", "20", "12" variando) — visível em `02`–`07`. Sem pill/contêiner consistente com as demais abas.
3. **Busca não encontra conversas existentes** (novo, item 7): "Fabiano"/"Mae" → "Nenhum resultado", contadores 0.
4. **Escape não fecha dropdown IA** (novo, item 5).
5. **Contadores da lista oscilam entre cargas** (36 ↔ 54 em "Conversas/Todas/Com IA" entre 01 e 02–06; 18–22 durante a lista virtualizada) — provável total de lista virtualizada/carregamento progressivo; registrado como inconsistência observada, sem conclusão sobre causa.
6. **Botões de ação por bolha sempre visíveis** (responder/editar/apagar à esquerda de cada mensagem enviada) — ruído visual; sem overlap de texto.
7. **Telefone no quick-add sem máscara** (`555198228085`) vs. formatado "(51) 9822-8085" no painel — inconsistência menor de apresentação.
8. Bolha de mídia no topo da thread aparece parcialmente cortada sob o header na posição de scroll atual (`02`) — provavelmente posição de scroll, não overlap de layout; registrado como observação menor.

## Severidades (resumo)

- **Alta/Média:** busca não encontra conversas existentes (item 3) — funcional.
- **Baixa:** ChannelSwitcher "t este21" solto (item 2); Escape não fecha dropdown IA (item 4); empty-state sem conversa (item 1); botões de ação permanentes (item 6); oscilação de contadores (item 5); telefone sem máscara no quick-add (item 7).
- **Info:** 1× `ERR_ABORTED` em mídia `.stk` (áudio) — separado dos demais erros de console (zero).

## Conclusão honesta

**Não declaro 100%.** Conversa aberta, header (avatar 40px), thread rolável, composer, painel direito em 3ª coluna 319–320px com avatar 56px/telefone/Copiar nº ("Copiado!" + clipboard conferido), dropdown IA aberto e fechado sem alterar o modo, quick-add aberto e **cancelado sem salvar**, Ctrl+K focando a busca e rede sem `pulsedesk/index.html` foram evidenciados item a item (`02`–`07`). **Falha:** a busca textual não retorna conversas que estão visíveis na lista ("Fabiano", "Mae" → "Nenhum resultado", contadores 0). Permanecem registrados os defeitos menores acima, incluindo os dois já conhecidos da rodada anterior.
