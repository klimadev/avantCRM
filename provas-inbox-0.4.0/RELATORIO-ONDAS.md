# Caixa de entrada WhatsApp — relatório de refinamento

## Evidências visuais

- Baseline revisada: `onda-5/01-desktop.png` e `onda-5/02-mobile.png`.
- Produção: `producao-conexao-desconectada.webp` comprova o logout refletido e o retorno do botão **Parear**. O E2E também abriu o QR com sucesso pelo fluxo normal; a captura do QR fica apenas local por conter uma credencial temporária de pareamento.
- O escaneamento será feito pelo usuário exclusivamente em **Conexões**, em produção. As capturas finais da conversa conectada e a prova do histórico de 24 horas serão anexadas depois desse pareamento.

## Ondas e ganhos observáveis

| Onda | Problema encontrado pela revisão | Correção aplicada |
|---|---|---|
| 1–3 | Nome da própria instância atribuído ao contato; mensagens próprias no lado errado; grupos na inbox | Remetente de `fromMe` nunca nomeia contato; saída à direita com hora/ticks; somente DMs |
| 4 | Mobile não parecia um aplicativo de conversa | Conversa em tela cheia, composer fixo e fluxo de volta para a lista |
| 5 | Áudio invisível, contraste insuficiente e alvos pequenos | Player rotulado, tokens com contraste AA e alvos de 44 px |
| 6 | Foco inconsistente, chips pequenos, legenda de mídia apagada e safe-area incompleta | Foco sólido, chips de 44 px, legenda clara e `viewport-fit=cover` |
| 7 | Composer com botão grande de “Anexar” e header redundante | Clipe icon-only dentro do campo pill, Enviar circular, sub-linha com uma única intenção e bolhas com elevação única |
| 8 | Revisão m2 reprovou concorrência do histórico, reset incompleto de logout, cache entre conexões e zoom de vídeo invisível | Logout 401/403 antes de reopen; fila de histórico; drenagem com erros propagados; contagem por inserções únicas; cache `connectionId + chatId`; zoom visível de 44 px |
| 9 | Fila de fetch ficava rejeitada após falha; caminhos antigos de cache ainda usavam só `chatId` | Recuperação da cauda da fila, espera pela drenagem e chave composta também em deep link, paginação, retry, rascunho, anexos e citação |
| 10–11 | Fallback assíncrono e Voltar/Avançar podiam trocar o chat sem trocar o canal | Deep link filtra e valida `connectionId`; mudanças de `canal` na URL sincronizam a conversa sem loop |
| 12 | Revisão final independente | **APROVADO por m2 — zero P0/P1 e nenhuma regressão direta identificada** |

## Sincronização limitada a 24 horas

- O histórico automático de conexão persiste somente mensagens das últimas 24 horas por padrão.
- Histórico anterior continua disponível sob demanda por conversa.
- Lotes são processados em série; “sincronizado” só aparece depois da gravação terminar.
- O contador considera somente IDs novos realmente inseridos, sem duplicar mensagens sobrepostas ou já recebidas ao vivo.
- A busca sob demanda é serializada por instância e não abre bypass para outros chats.

## Reconexão depois de remover o aparelho no celular

- O gate limpa credenciais, chaves e snapshot da identidade morta em logout/banimento (401/403), sem tentar reabrir essa identidade.
- O CRM rebaixa o status apenas quando o gate informa `disconnected` explicitamente; indisponibilidade ou resposta desconhecida não derruba a lista nem altera o status.
- Ao abrir Conexões, uma conexão que estava marcada como conectada volta a mostrar o fluxo de pareamento quando o logout real é confirmado.

## Verificações executadas

- Baileygate: build TypeScript verde; **197 testes** focados de worker, mensagens, envio, restore, config e HTTP verdes.
- CRM: builds de contracts, API e web verdes.
- API: **68 testes** de conexões/pareamento verdes.
- Web: **8 testes** de inbox verdes, incluindo nome residual, mesmo `chatId` em duas conexões, deep link e troca de canal.
- Release feed: **10 testes** verdes; versão `0.4.1` presente como release atual.
- Typecheck completo verde. O lint completo ainda acusa erros preexistentes fora deste escopo; os arquivos alterados foram verificados separadamente, sem novos erros introduzidos.

## Produção e entrega

- avantCRM `0.4.1` publicado nos commits `3647dcd` e `36070c7`; Baileygate no commit `593a711`.
- Deploy concluído e E2E em produção validou: conexão `teste` desconectada, botão **Parear** disponível e QR gerado pelo fluxo normal.
- Revisor m2 aprovou com zero P0/P1; ntfy de prioridade alta emitido.
- Única etapa restante: depois do escaneamento pelo usuário, confirmar a janela de 24 horas e anexar as capturas finais desktop/mobile.
