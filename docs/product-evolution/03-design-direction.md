# 03 — Direção de arte e sistema visual avantCRM

**Produto:** avantCRM — CRM multitenant + prospecção WhatsApp de alta densidade operacional.
**Sessão:** 02 — especificação de design (sem tocar código de produção).
**Status:** pronto para implementar. Baseado em leitura direta de `apps/web/src/styles.css` (tokens reais), `App.tsx` (rotas), componentes (`Sheet.tsx`, `DataTable.tsx`, `Ui.tsx`, `Icon.tsx`, `MessageBubble.tsx`, `CampaignFunnel.tsx`, `RecentActivities.tsx`) e design-specs existentes (`design-spec.md`, `design-spec-inbox-pulsedesk.md`, `design-spec-campanhas.md`, `design-spec-conexoes.md`).

---

## 1. Contexto e tema de identidade

### 1.1 Identidade preservada (não é tema genérico)

O avantCRM mantém a identidade **clara/quente** já implantada em código:

| Elemento | Valor real (styles.css) |
|---|---|
| Canvas base | `#FDFCFB` (`--bg-canvas`) |
| Superfícies de cards/panels | `#FFFFFF` (`--bg-surface`) |
| Sidebar / áreas laterais | `#F7F4F0` (`--bg-sidebar`) |
| Suave / zebra | `#F2EFEA` (`--bg-subtle`) |
| Hover | `#ECE7E0` (`--bg-hover`) |
| Input | `#FAF9F7` (`--bg-input`) |
| Borda principal | `#EAE3DA` (`--border`) |
| Borda forte | `#D7CEC2` (`--border-strong`) |
| Cabelo | `#EFEAE2` (`--border-hairline`, `--border-subtle`) |
| Tinta principal | `#111315` (`--ink-950`) |
| Secundária | `#1D2024` (`--ink-900`) |
| Mudo | `#6B7280` (`--ink-500`) |
| Acento laranja/coral | `#FA541C` (`--orange-500`) |
| Fonte sem serifa | `Plus Jakarta Sans`, system fallback |
| Fonte mono | `JetBrains Mono`, ui-monospace fallback |
| Esquema de cor | `color-scheme: light` |
| Densidade linhas | confortável 48px / compacto 40px (`--row-comfortable`, `--row-compact`) |

**Decisão (aberta, ver 04-art-direction-decisions.md):** o `DESIGN.md` (decisão de usuário em 2026-12-14) registra um tema escuro "Noite de Operação" (`#0E0E10`, acento `#FF6A2B`) aplicado apenas a shell + Contatos. O restante do app (incluindo Inbox, Campanhas, Campanha-details) já roda em **claro**. A direção desta sessão adota o **claro como tema único oficial**, alinhado ao que está rodando e aos tokens reais em `styles.css`. O tema escuro fica registrado como decisão pendente de revisão humana em `04-art-direction-decisions.md`.

### 1.2 Modo de superfície

Todas as quatro telas (Inbox, Campanhas, Prospecção, Leads/Contatos) são **Operate**: o visitante veio para executar tarefas (ler/responder mensagens, gerenciar campanhas, trabalhar funil, enriquecer contatos). A expressão visual vive em **detalhes precisos** (paleta, densidade, tipografia, estados), nunca em layout, navegação ou controles reinventados.

### 1.3 Componentes existentes (não inventar novos)

- `Sheet.tsx` — gaveta flush à direita (desktop A), bottom-sheet mobile, scrim sem blur, header título 18px/700 + X 44px, rodapé fora do scroll.
- `DataTable.tsx` — variantes operational/compact/selector, densidades comfortable/compact, paginação 10–100, visibilidade de colunas.
- `Ui.tsx` — `LoadingSkeleton`, `ErrorState`, `EmptyState`, `Tooltip`.
- `Icon.tsx` — ~55 nomes (chat, user, send, check, eye, reply, x-circle, flag, warning, chevron-left, etc.).
- Primitivas CSS: `.button`, `.button-primary`, `.button-secondary`, `.button-quiet`, `.button-danger`, `.icon-button`, `.badge`, `.tag-mini`, `.text-input`, `.search-box`, `.select-compact`, `.empty-box`, `.empty-state`, `.banner`, `.toast`, `.sheet-*`.
- Sheet widths: sm 400 / md 480 / lg 600 (min(token, 100vw)); rail 232px / colapsado 64px; topbar 56px.

**Não existe shadcn/ui.** Não migrar para shadcn (ver decisão em `04-art-direction-decisions.md`).

---

## 2. Tokens do sistema visual

### 2.1 Cores semânticas (valores reais já em styles.css)

Todas as cores abaixo já existem como variáveis CSS. A especificação apenas as nomeia com intenção semântica para uso consistente nas quatro telas.

| Token | Valor | Uso |
|---|---|---|
| `--bg-canvas` | `#FDFCFB` | fundo da aplicação (páginas inteiras) |
| `--bg-surface` | `#FFFFFF` | cards, painéis, sheets, modais |
| `--bg-sidebar` | `#F7F4F0` | rail lateral, áreas de navegação |
| `--bg-subtle` | `#F2EFEA` | linhas zebra, estados inativos, inputs inativos |
| `--bg-hover` | `#ECE7E0` | hover de linhas e controles secundários |
| `--bg-input` | `#FAF9F7` | fundo de campos de texto |
| `--border` | `#EAE3DA` | bordas de cards, inputs, divisorios leves |
| `--border-strong` | `#D7CEC2` | bordas de painéis, foco de select |
| `--border-hairline` | `#EFEAE2` | divisórias internas, hairlines de sheet |
| `--ink-950` | `#111315` | texto principal, títulos |
| `--ink-900` | `#1D2024` | texto de destaque forte |
| `--ink-700` | `#374151` | rótulos de campo, texto secundário |
| `--ink-600` | `#4B5563` | ícones, texto terciário |
| `--ink-500` | `#6B7280` | texto mudo, placeholders, contadores |
| `--ink-400` | `#9CA3AF` | ícones desativados, bordas de desativado |
| `--ink-300` | `#D1D5DB` | linhas muito sutis |
| `--orange-500` | `#FA541C` | acento primário, botão primário, rail ativo, foco |
| `--orange-600` | `#DC410E` | hover do acento, bordas de erro laranja |
| `--orange-700` | `#B83309` | texto sobre fundos laranja claro |
| `--orange-50` | `#FFF7F1` | fundo de avisos/banners leves |
| `--orange-100` | `#FFEEE4` | fundo de badges de atenção |
| `--orange-200` | `#FFD5BF` | borda de badges de atenção |
| `--success-*` | verde `#05603A` / `#E6F7EE` / `#BFE8D1` | entregue, resposta, concluído |
| `--warning-*` | âmbar `#8A4503` / `#FEF3E2` / `#F8D9A8` | enviando, aguardando revisão, pausado |
| `--danger-*` | vermelho `#B3261E` / `#FBE7E6` / `#F5C2BF` | erro, falha, rejeitado, apagando |
| `--info-*` | azul `#1E40AF` / `#EFF6FF` / `#C7DCFE` | visualizado, resposta de campanha, info |
| `--neutral-*` | cinza `#374151` / `#F2F4F7` / `#E2E6EC` | pendente, ignorado, sem dados |

### 2.2 Tipografia

| Escala | Tamanho | Peso | Linha | Uso |
|---|---|---|---|---|
| Display (login/marca) | 38px | 800 | 1.08 | somente marca/login, nunca nas telas operacionais |
| Título de página / seção | 15–18px | 700–800 | 1.25–1.3 | h2 de painéis, sheet-title |
| Título de card | 15px | 800 | 1.25 | panel-header h2 |
| Corpo padrão | 13px | 400–500 | 1.45 | body, parágrafos |
| Corpo denso | 12px | 400–500 | 1.45 | células de tabela, legendas de linha |
| Rótulo de campo | 11–12px | 600 | — | `.field-label` |
| Legenda / mudo | 10–11px | 400–500 | 1.4 | `.field-hint`, `.ink-500` |
| Badge / pílula | 11px | 700 | 1.4 | `.badge`, `.tag-mini` |
| Métrica grande (KPI) | 27px | 800 | 1.12 | `.metric-card strong` |
| Número tabular (mono) | 11–13px | 600 | — | `.mono`, `tabular-nums` |
| Mínimo absoluto | 11px | — | — | piso de todo texto (design-spec P0) |

Regras:
- Corpo entre 65–75 caracteres por linha onde houver leitura contínua (mensagens longas, notas, enriquecimento).
- Tracking: nunca abaixo de `-0.04em`; display `-0.035em` a `-0.01em`.
- Text-wrap: `balance` em títulos, `pretty` em parágrafos, `anywhere` em mensagens longas e variáveis (não quebrar grid).
- Números de métrica e contadores: `font-variant-numeric: tabular-nums`.

### 2.3 Espaçamento e densidade

| Token | Valor | Uso |
|---|---|---|
| `--space-1` | 4px | gap ícone+texto minúsculo |
| `--space-2` | 8px | gap interno de controles compactos |
| `--space-3` | 12px | gap entre elementos de uma linha |
| `--space-4` | 16px | padding padrão de painéis, gap entre seções |
| `--space-5` | 20px | padding de seções maiores |
| `--sheet-pad-block` | 16px | padding vertical de sheet |
| `--sheet-pad-inline` | 18px | padding horizontal de sheet |
| `--row-comfortable` | 48px | altura de linha de tabela confortável |
| `--row-compact` | 40px | altura de linha de tabela compacta |

Regras de hierarquia espacial:
- Mais espaço **acima** do título que abaixo (título acompanha seu conteúdo).
- Grupos apertados (gap 8–12px); separação entre seções (20–24px).
- Alvos de toque ≥ 44px em mobile e dentro de sheets; 28px sistêmico em abas de página.
- Padding de card/panel: 14–16px.

### 2.4 Raio, sombra e movimento

| Token | Valor | Uso |
|---|---|---|
| `--r-sm` | 6px | inputs pequenos, ícones |
| `--r-md` | 8px | controles, botões, avatares |
| `--r-lg` | 12px | cards, painéis, bubbles de mídia |
| `--r-xl` | 14px | sheets, painéis maiores |
| `--r-full` | 999px | badges, pílulas, avatares |
| `--radius-control` | 9px | inputs e botões primários |
| `--radius-card` | 10px | métricas, cards de campanha |
| `--radius-panel` | 16px | estados vazios, painéis de destaque |
| `--shadow-rest` | 0 1px 2px rgba(60,38,20,0.04) | repouso de cards |
| `--shadow-raised` | 0 1px 2px…, 0 8px 24px -6px rgba(17,19,21,0.12) | hover de métrica, sheet |
| `--shadow-sheet` | -8px 0 32px -4px rgba(17,19,21,0.12), -1px 0 0 var(--border) | sheet flush direito |
| `--shadow-pop` | 0 8px 24px -6px…, 0 2px 6px rgba(17,19,21,0.06) | toast, flutuantes |
| `--shadow-floating` | var(--shadow-pop) | tooltip, popover |
| `--motion-fast` | 150ms | pressionar, hover rápido |
| `--motion-base` | 200ms | entrada de sheet, toast |
| `--ease-out-expo` | cubic-bezier(0.16,1,0.3,1) | todas as transições do app |
| `--focus-bg` / `--focus-border` | fundo sutil / borda `--orange-600` | foco clean: sem outline nem halo em nenhum lugar (2027-01-01) |
| `--z-overlay` | 40 | scrim |
| `--z-sheet` | 50 | sheet |

Movimento: **um único authored moment por interação** (entrada de sheet 200ms, toast 200ms, pressionar 150ms com scale 0.97–0.98). Nenhum bounce decorativo. `prefers-reduced-motion` desliga todo movimento globalmente (ponto único em styles.css:813).

### 2.5 Estados vazios, erro e loading

Padrão único (componentes `Ui.tsx` + CSS `.empty-state`, `.empty-state--flat`, `.state-panel`, `.skeleton-*`):

- **Vazio:** ícone de estado (38px, fundo `--orange-100`, cor `--orange-600`), título 15px/800 `--ink-950`, descrição 11px `--ink-500` (máx 52ch), ação primária opcional. Nunca card-dentro-de-card (`.empty-state--flat` dentro de card existente).
- **Erro:** banner `.banner.is-danger` (fundo `--danger-bg`, borda `--danger-border`, texto `--danger-fg`), ícone de aviso, botão "Dispensar" (`.button-quiet`), ou `.form-error`/`.inline-error` com ícone + mensagem + campo com borda `--danger-fg` no foco (sem halo). Nunca `confirm()` nativo.
- **Loading:** `LoadingSkeleton` (shimmer `--bg-subtle` → `--bg-hover`, 1.25s), spinner 12px (`--t-fast` 650–700ms linear), texto "Carregando…" 11px `--ink-500`. Skeleton de métrica 72px, de painel 140px.
- **Sucesso:** `.form-success` (fundo `--success-bg`, cor `--success-fg`, borda `--success-border`), animação `successIn` 200ms.

---

## 3. Arquitetura funcional — Inbox (padrão WhatsApp real)

**Rota:** `/inbox` (App.tsx). **Shell:** `AppLayout` com Rail 232px (colapsável 64px) + topbar 56px + workspace.

### 3.1 Estrutura de tela (split-screen)

- **Esquerda (lista de conversas):** `inbox-sidebar` com cabeçalho (`inbox-list-header`): busca, pílulas de filtro (todas/não lidas/com IA/humano/com CRM/sem CRM), `ChannelSwitcher` (conexões WhatsApp com badge de status), `UnifiedConversationList` (linhas de conversa: avatar, nome, preview da última mensagem, hora, badge não lida, contador). Scroll com `scrollbar-gutter: stable`.
- **Direita (thread):** `inbox-thread` com cabeçalho (avatar com anel de cor da conexão, nome, subtítulo contato CRM/telefone, `AiChatControl` para modo IA, toggle contato), `InboxSyncBanner` (status de sincronização), banners de erro/offline, área de mensagens (`inbox-messages`, role="log"), composer fixo abaixo (`InboxComposer`).

### 3.2 Bolhas de mensagem (padrão WhatsApp)

Componente: `MessageBubble` (memo, props `message`, `isOwn`, `bubbleColor`, `showAvatar`, `isNew`, handlers estáveis via `useCallback` na página).

| Elemento | Especificação |
|---|---|
| Wrapper | `.message-wrapper`, flex, alinhamento: own = flex-end, incoming = flex-start |
| Bolha entrada | fundo `#FFFFFF` (`--bubble-incoming-bg`), texto `#111315`, raio 12px, raio inferior-esquerdo arredondado (incoming) |
| Bolha saída | fundo `#E1F5D6` (`--wa-out` = saída WhatsApp), texto `#111315`, raio 12px, raio inferior-direito arredondado, borda `--wa-out-border` |
| Texto | 13px, `--ink-950`, `overflow-wrap: anywhere`, white-space pre-wrap para preservar quebras |
| Legenda de mídia | abaixo da mídia, 13.5px, line-height 1.4, `word-break: break-word`, padding 6px 8px 2px |
| Dia separador | `.inbox-day` com linha e label centrado, data curta |
| Meta (hora/status) | 9–10px, `--bubble-meta` / `--ink-500`, alinhada à bolha |
| Badges de origem | "Mensagem da IA" (origin='ai', tag-mini.is-ai: laranja claro) e "campanha" (origin='campaign') — já implementados em MessageBubble |
| Avatar do remetente | apenas incoming sem nome de contato ou tipo system; 28px `.avatar`, iniciais com `initials()` + `avatarStyleFor()` (hueOf, cor estável por contato) |
| Status de leitura | check azul (`--bubble-read #2563EB`) quando lido |
| Mensagem nova | `.is-new` badge/ponto na bolha |
| Retry / edição | handlers `onRetry`, `onEdit`, `onDelete`, `onReply` estáveis; confirmação de apagar (role="alertdialog", nunca `confirm()` nativo) |
| Long press / menu de ações | dropdown de ações por bolha (responder, editar, apagar, encaminhar, copiar) — alvo ≥44px em mobile |

### 3.3 Mídia (padrão WhatsApp, ver design-spec-inbox-pulsedesk.md + 05-media-rendering.md)

- Container `.inbox-media`: position relative, display flex column, overflow hidden, border-radius `--r-lg` (12px).
- Imagem/vídeo: width 100%, height auto, max-height 380px, object-fit cover, background `--ds-surface-low`.
- Figurinha (sticker): 168×168, fundo transparente, sem borda.
- Botão de zoom: canto inferior direito, rgba(17,19,21,0.72), aria-label.
- Legenda: abaixo da mídia, texto envolvente, não quebra o grid da conversa.
- Áudio: player compacto nativo, altura fixa, cor de destaque `--orange-500`.
- Documento: ícone de arquivo + nome + tamanho, toque para baixar.

### 3.4 Badges IA vs Humano

Componente `AiChatControl` (cabeçalho do thread) + `AiAgentConnectionPin`:

- Modo `off`: sem badge, IA desativada.
- Modo `ai`: badge "IA ativa" (tag-mini.is-ai, laranja), processamento mostra "processando…" (aria-live polite).
- Modo `human` / `handoff`: badge "Humano" (azul info), "Transferido" em handoff.
- Filtros da lista de conversas (já implementados): `comIA` (mode === 'ai' estrito), `humano` (human/handoff), `comCRM` (!!contact), `semCRM` (!contact).
- Contadores das pílulas descrevem a lista carregada, nunca a busca ativa.

### 3.5 Dropdowns e ações

- Dropdown de ações da conversa (arquivar, silenciar, atribuir agente IA, definir modo, anexar contato CRM).
- Dropdown de ações da bolha (responder, editar, apagar para todos, encaminhar, copiar).
- Todos os dropdowns: alvo ≥44px, foco visível, Esc fecha, clique fora fecha, role="menu", itens role="menuitem".
- Nenhum dropdown substitui um botão direto quando a ação é frequente (enviar, anexar).

### 3.6 Composer

`InboxComposer` + `useInboxComposer` / `useInboxSend`:

- Textarea com crescimento automático, mínimo 1 linha, máximo razoável, Enter envia (Shift+Enter quebra linha).
- Botões: anexar (arquivo/mídia/câmera), citar resposta (quoted reply, remoção com ×), enviar (primário `--orange-500`, desabilitado sem texto/anexo).
- Estado de envio: otimista (mensagem aparece imediatamente como "enviando" com tempId), spinner no botão, retry em falha.
- Erro de envio: banner de erro inline, não limpa rascunho nem anexos (INBOX-199 corrigido).
- Cache de mensagens por conversa na sessão (msgCacheRef) para não reesqueletar ao voltar.

### 3.7 Edge cases a especificar

- Conversa não encontrada (deep link inválido): banner "Conversa não encontrada" + botão Dispensar.
- Sem conexão: polling pausado, banner "Sem conexão", envio na fila.
- Mensagens mais antigas: carregamento por rolagem para cima (sentinel top), hint "Suba para carregar mensagens mais antigas".
- Conversa vazia: "Nenhuma mensagem ainda" + incentivo a enviar.
- Seleção múltipla: useInboxSelection, ações em lote (apagar, marcar lida).

---

## 4. Arquitetura funcional — Campanhas

**Rota:** `/campanhas` (App.tsx). **Componente:** `CampaignsPage`. **Design-spec:** `design-spec-campanhas.md` (220 specs, 34 P0, 107 P1, 79 P2, 34 manter).

### 4.1 Visão geral da tela

Lista de campanhas com toolbar superior (busca, filtro de status, botão "Nova campanha"), tabela de campanhas (DataTable, variant operational), e painel de detalhe aberto como Sheet (flush direita) ao selecionar uma campanha.

### 4.2 Hierarquia de KPIs

Acima da tabela, strip de KPIs (`.metrics-grid`, 4 colunas):

| KPI | Label | Formato | Cor do ícone |
|---|---|---|---|
| Total de campanhas | Campanhas | número inteiro | laranja |
| Ativas | Ativas | número inteiro | verde (sucesso) |
| Pausadas | Pausadas | número inteiro | âmbar (warning) |
| Concluídas | Concluídas | número inteiro | cinza (neutral) |

Cada métrica: `.metric-card` (padding 14px, border 1px `--border`, raio 10px, shadow rest), header com label 11px/600 `--ink-500` + ícone, valor 27px/800 tabular-nums `--ink-950`, footer com variação 10px `--ink-500` + seta `--orange-500` se houver detalhe.

Regra: **número nunca sozinho** — sempre com label e, quando aplicável, variação com seta. Métrica sem dado mostra `0` (não "indisponível").

### 4.3 Funil de prospecção (dentro do detalhe da campanha)

Componente `CampaignFunnel` (rota GET `/api/campanhas/:id/funnel` já existe):

Estágios em sequência (barra horizontal, largura proporcional ao máximo do funil):

| Estágio | Ícone | Label | Taxa |
|---|---|---|---|
| reviewTotal | users | Revisados | — |
| sentTotal | send | Enviados | deliveryRate |
| deliveredTotal | check | Entregues | viewRate |
| viewedTotal | eye | Visualizados | responseRate |
| repliedTotal | check | Respostas | — |

Regras de renderização:
- Barra de progresso proporcional (count/max × 100%); estágio máximo destaca (`is-max`).
- Contador + taxa ao lado de cada estágio.
- Taxa: `${(rate*100).toFixed(1)}%` quando disponível; **"indisponível" apenas quando não há denominador** (não inventar, não esconder).
- Estado vazio: "Sem atividades no funil desta campanha." (não deixar em branco).
- Erro de carregamento: mensagem de erro com retry.
- Nunca mostrar "indisponível" como padrão; só quando denominador é zero ou dados ausentes.

### 4.4 Atividade recente cronológica

Componente `RecentActivities` (rota GET `/api/campanhas/:id/events` já existe):

- Lista de eventos da campanha (sent, delivered, viewed, replied, failed, skipped, reviewed, rejected) com label, ícone, badge de status, carimbo de data/hora (`formatDateTime`).
- Dedup por destinatário (não repetir o mesmo destinatário em vários eventos seguidos).
- Limite padrão 20 itens, carregamento mais antigo por rolagem.
- Estados: loading (skeleton), error (banner com retry), vazio ("Sem atividade recente").
- Cada linha: avatar da campanha (ou iniciais), ícone do evento, label, badge (sent=sucesso, delivered=sucesso, viewed=resposta, replied=resposta, failed=erro, skipped=ignorado, reviewed=aguardando revisão, rejected=rejeitado), hora à direita.

### 4.5 Exibição de mensagens longas sem quebrar o grid

Padrão estabelecido em `CampaignSheet` / `RecipientRow` (design-spec-campanhas):

- Campo de mensagem: `white-space: pre-wrap`, `overflow-wrap: anywhere`, clamp de 3 linhas (`-webkit-line-clamp: 3`) por padrão.
- Botão "ler mais / ler menos" alterna `is-clamped`.
- Variáveis de interpolação `{{coluna}}`: `.var-chip` (fonte mono, 11px, borda sutil, hover laranja claro), preview com dados reais.
- Pré-visualização da mensagem: até 5 linhas de amostra de cliente (CSV), com linha real de dados.
- Nunca reticências soltas (`…`) sem mecanismo de expansão.
- Texto de desbloqueio de data via `formatDate` único (não inventar formatos locais).

### 4.6 Fluxo de criação (wizard)

Sheet (Desktop B, troca de etapa com slide/fade 180ms):

1. **Origem:** CSV (dropzone única, drag + teclado, controle nativo focável "Enviar arquivo CSV", preview até 5 linhas, amostra de cliente) ou contatos do CRM.
2. **Variantes:** criação de variantes de mensagem com interpolação `{{coluna}}`, preview real.
3. **Revisão:** resumo completo com estimativa de disparos, botão final "Criar e iniciar", linha de consequência ao iniciar.
4. **Agendamento:** fuso horário, horário de início, janela de disparo, limite diário (type=number, min=1, max=500, clamp no blur).

Regras do wizard (design-spec P0):
- "Próximo" desabilitado apenas com motivo explicado (não silencioso).
- Dropzone: role adequado, teclado + drag, estado "arrastar sobre", foco nativo.
- Contadores visíveis (não só `title=`).
- `useId()` para IDs de sheet (não estático duplicado).
- Confirmação de descarte (overlay/Esc/X) antes de fechar com alterações não salvas.
- Rascunho salvo em sessionStorage.
- URL do passo: `?step=…`, `?detail={id}` via pushState.
- Nunca `confirm()` nativo.

---

## 5. Arquitetura funcional — Prospecção (funil completo)

**Rota:** `/funnel` (App.tsx). **Componente:** `FunnelPage`.

### 5.1 Os 5 estágios do funil de prospecção

Sequência obrigatória (não pular estágios):

1. **Revisão** — destinatários aguardando aprovação (reviewStatus = awaiting). Ação: aprovar/rejeitar/editar individualmente ou em lote.
2. **Enviados** — mensagens disparadas (status = sending/sent). Ação: acompanhar, pausar campanha.
3. **Recebidos / Entregues** — entregue no WhatsApp (status = delivered). Taxa de entrega.
4. **Visualizados** — lido pelo contato (status = viewed, check azul). Taxa de visualização.
5. **Respondidos** — contato respondeu (status = replied). Taxa de resposta.

### 5.2 Visualização do funil

- Barra horizontal idêntica à de Campanhas (CampaignFunnel reutilizado), com os 5 estágios e taxas de conversão entre estágios consecutivos.
- Cada estágio clicável → leva à lista de destinatários naquele estágio (DataTable com filtro de status).
- Taxas nunca inventadas; denominador zero → "indisponível" com explicação curta ("sem mensagens enviadas ainda").
- Estado vazio: "Nenhuma prospecção ativa."

### 5.3 Gestão de destinatários

- Tabela de destinatários (DataTable, variant selector/operational): contato, telefone, status da mensagem, estágio do funil, data/hora, ações (visualizar conversa no Inbox, reenviar se falhou, editar se em revisão).
- Aprovação individual e em lote (aprovar/rejeitar variantes).
- Filtro por estágio do funil, por campanha, por conexão WhatsApp.
- Limite diário de disparo exibido e respeitado (1 a 500).

---

## 6. Arquitetura funcional — Leads / Contatos

**Rota:** `/contacts` (ContactsPage) + `/leads/:contactId` (LeadWorkspacePage, já implementado, 10 testes). **Design-spec:** `10-lead-workspace.md`.

### 6.1 Lista de contatos (ContactsPage)

- DataTable (variant operational) com colunas: avatar/iniciais, nome, empresa, tipo (Lead|Cliente), telefone, documento (CNPJ|CPF), origem (default 'Direto'), status, ações.
- Busca por nome/telefone/empresa.
- Filtro por tipo, origem, funil/estágio.
- Ação por linha: "Ver workspace" (navega para `/leads/${id}`).
- Criação: sheet com formulário de contato (nome, empresa, telefone, documento, tipo, origem).

### 6.2 Perfil do lead / contato (LeadWorkspacePage, 7 abas)

| Aba | Conteúdo | Fonte de dados |
|---|---|---|
| Perfilamento | dados pessoais, tipo, origem, tags, avatar (via gate WhatsApp ou iniciais) | GET /api/contacts/:id |
| Empresa | dados da empresa, CNPJ, setor, tamanho, responsável | contato.company (assumido existente) |
| Atividade | timeline cronológica: mensagens do inbox, campanhas em que participou, tarefas, notas | eventos agregados |
| Sinais | sinais de engajamento (respostas, visualizações, cliques), score de calor | badge positive/neutral/negative |
| Enriquecimento | dados enriquecidos (se houver fonte), últimos enriquecimentos, botão enriquecer | placeholder se não houver endpoint |
| Notas | lista de notas, criar nota, editar, excluir | ações placeholder sem fio a endpoints (documentado) |
| Detalhes | todos os campos brutos, IDs, datas de criação/atualização | exibição de dados |

### 6.3 Timeline de atividade

- Lista cronológica inversa (mais recente primeiro).
- Cada item: ícone do tipo (mensagem WhatsApp, campanha, tarefa, nota), resumo, data/hora (`formatDateTime`), ator se aplicável.
- Link para abrir conversa no Inbox quando for mensagem.
- Estados: loading, vazio ("Sem atividade registrada"), erro.

### 6.4 Enriquecimento e sinais

- Sinais exibidos como badges: `positive` (verde), `neutral` (cinza), `negative` (vermelho).
- Enriquecimento: se não houver endpoint real, exibir estado vazio com ação "Enriquecer" (placeholder documentado, não inventar endpoint).
- Foto de perfil: apenas via gate (`GET /v1/instances/:instance/contacts/:jid/picture`); não há coluna de foto em `contacts` (não inventar upload/local).

### 6.5 Notas

- Criação, listagem, edição, exclusão de notas associadas ao contato.
- Cada nota: texto, autor, data/hora, ações (editar/excluir com confirmação).
- Ações de nota são placeholder sem fio a endpoints reais — documentar como "a fioar".

---

## 7. Regras gerais de interface (todas as telas)

1. **Nunca "Indisponível" como rótulo padrão.** Só use quando o dado realmente não existe e não há denominador; caso contrário mostre `0`, estado vazio ou esqueleto.
2. **Nunca texto apenas em `title=` (atributo).** Todo dado importante deve estar visível.
3. **Nunca `confirm()` nativo.** Usar sheet/dialog próprio com confirmação.
4. **Nunca reticências soltas (`…`)** sem mecanismo de expansão ("ler mais").
5. **IDs de sheet via `useId()`** (não estático duplicado).
6. **Foco visível** em todos os controles; foco restaurado ao fechar sheet; foco primeiro campo inválido ao avançar em formulários.
7. **Alvos de toque ≥ 44px** em mobile e dentro de sheets.
8. **Paleta única (claro).** Não misturar tema escuro sem decisão humana explícita.
9. **Mensagens longas** usam `overflow-wrap: anywhere` + clamp + "ler mais", nunca quebram o grid.
10. **Estados de carga/vazio/erro** em todo componente assíncrono (funnel, activities, contato, campanha).

---

## 8. Critério de conclusão deste documento

- [x] Tokens mapeados a valores reais de `styles.css`.
- [x] Quatro telas com arquitetura funcional detalhada.
- [x] Padrão WhatsApp definido para bolhas, mídia, legendas, badges IA/Humano, dropdowns.
- [x] Funil de 5 estágios de prospecção definido.
- [x] Decisão sobre tema claro vs escuro registrada (ver `04-art-direction-decisions.md`).