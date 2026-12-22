# Resumo de evidências — PulseDesk AI (referência Stitch)

**Arquivo de referência:** `/tmp/stitch_ref/code.html` (imagens relativas em `/tmp/stitch_ref/images/`)  
**Navegador:** Chromium real (headless), aba `pulsedesk-ref-v4`  
**Viewport:** 1440×900 (desktop) — forçado via `page.setViewport` + `deviceScaleFactor: 1` e capture por `clip`  
**Pasta de evidências:** `/var/www/avantCRM/.replica-evidence/reference/`  
**Alterações ao repositório/ZIP:** nenhuma. Apenas evidências criadas nesta pasta.

## Console / erros
- Erros de console: **0** (nenhum `console.error`/`console.warn` capturado)
- Erros de página (`pageerror`): **0**
- Todas as interações feitas pela UI (cliques reais nos botões e preenchimento de inputs), sem simulação de estados via script.

## Capturas de estado (screenshots reais do browser)

| # | Ação / estado alcançado | Resultado | Caminho da evidência | Dimensões |
|---|-------------------------|-----------|----------------------|-----------|
| 01 | Estado inicial (página carregada, State 1 — Modo Humano, lista de conversas, contato Camila) | OK | `01-initial.png` | 1440×900 |
| 02 | Dropdown de IA aberto (clique em "Modo Humano" / agent-switcher) | OK | `02-ai-dropdown-open.png` | 1440×900 |
| 03 | IA ativa após selecionar "Qualificação de Leads IA" (State 3) | OK | `03-ia-ativa-qualificacao.png` | 1440×900 |
| 04 | Cadastro Rápido CRM aberto (State 4, formulário pré-preenchido) | OK | `04-cadastro-rapido-crm.png` | 1440×900 |
| 05 | CRM sincronizado após "Salvar no CRM" (State 5, badge "CRM Sincronizado") | OK | `05-crm-sincronizado.png` | 1440×900 |
| 06 | Aba "Mídias" aberta no drawer lateral (State 5 mantido) | OK | `06-aba-midias.png` | 1440×900 |
| 08 | Após bateria de testes de interação (busca, filtros, envio, copilot, anotação) | OK | `08-apos-testes-interacao.png` | 1440×900 |

> Nota: não há `07` pois a captura de busca/filtros foi integrada à mesma imagem final `08`.

## Testes de interação (exercidos pela UI)

| Teste | Ação | Resultado |
|-------|------|-----------|
| Busca | Digitar "rafael" no `#chat-search` | Filtra e mostra apenas Rafael Mendes; Camila some da lista |
| Busca (limpar) | Limpar o campo de busca | Lista volta a mostrar Camila Ferreira e todos |
| Filtro "Sem CRM" | Clicar pill "Sem CRM" | Mostra Beatriz Costa com pill "Sem CRM" |
| Filtro (voltar) | Clicar pill "Todas" | Lista completa restaurada |
| Envio de texto | Digitar "Teste de envio via UI PulseDesk" no composer e enviar | Mensagem aparece na thread da conversa |
| Copilot | Clicar "Sugerir resposta" | Status "Rascunho sugerido pela IA" aparece; composer é preenchido com sugestão da IA |
| Anotação | Digitar "Anotação de teste via UI" no `#note-input` e salvar | Anotação salva e exibida na lista de anotações |

Todos os testes: **OK**. Nenhuma falha registrada.

## Descrição objetiva da referência

### Layout
Interface de mensagens/CRM em 3 colunas (para viewports `lg`+), tema escuro:
- **Coluna 1 (Lista de conversas):** cabeçalho "Conversas" com badge de 5 não lidas, input de busca (`⌘K`), pills de filtro (Todas / Não lidas / Com IA / Sem CRM / Etiquetas), e a lista de chats.
- **Coluna 2 (Conversa ativa):** cabeçalho do contato com Agent Mode Switcher ("Modo Humano" ↔ IA), dropdown de delegação de IA, botão "Vincular CRM", badge "CRM Sincronizado"; thread de mensagens; composer rico com anexos, voz, copilot e envio.
- **Coluna 3 (Detalhes do Contato e CRM):** perfil do contato, painel de CRM (não vinculado / cadastro rápido / sincronizado), abas secundárias "Anotações" e "Mídias", seção de notas (IA + equipe) e seção de mídias/arquivos recentes.

### Máquina de estados (JS)
Estados 1–5 controlados por `setWorkflowState(n)`:
- `1` = humano, CRM não vinculado
- `2` = dropdown de IA aberto
- `3` = IA ativa (workflow selecionado)
- `4` = cadastro rápido CRM aberto
- `5` = CRM sincronizado

### Cores (tema escuro, Tailwind)
- `dark-background`: `#0F0F11` (fundo)
- `dark-surface`: `#131315` (painéis laterais)
- `dark-primary`: `#FFB690` (laranja suave); `dark-primary-container`: `#F97316`
- `dark-secondary`: `#4EDEA3` (verde/teal, usado em "online", CRM sincronizado)
- `dark-tertiary`: `#93CCFF` (azul)
- Superfícies: `surface-container-lowest` `#0E0E10` … `surface-container-highest` `#353437`
- Texto: `dark-on-surface` `#E5E1E4`, `dark-on-surface-variant` `#C8C6C8`, `dark-primary` para destaques

### Tipografia (Google Fonts)
- Títulos/headings: **Red Hat Text** (600)
- Corpo e rótulos: **Instrument Sans** (400/600)
- Monoespaçado: **Red Hat Mono** (500)
- Ícones: **Material Symbols Outlined**

Tamanhos de tokens usados: `headline-lg/md`, `title-md/sm`, `body-md/sm`, `label-lg/sm`, `mono-sm`.

## Conclusão
Todos os 6 estados solicitados foram alcançados e capturados via UI real, as 7 screenshots têm 1440×900, os testes de busca/filtros/envio/copilot/anotação passaram, e não houve erros de console.
