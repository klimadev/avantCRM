---
"@avantcrm/api": minor
"@avantcrm/web": minor
"@avantcrm/contracts": minor
---

O botão "Testar IA" virou "Criar contato de teste" e o chat executa de verdade sobre esse contato: `create_contact` cria um contato real (origem 'Teste', telefone reservado, sufixo "(teste)" no nome) que aparece em Contatos, e `create_deal`/`add_note`/`mark_approved`/`schedule_follow_up`/`request_handoff` têm efeito real (Negócios, notas, tipo Cliente, Agenda e estado handoff). A conversa de teste aparece na lista do inbox (conexão sintética `ai-test`, sem WhatsApp) e clicar nela reabre o teste no agente certo. Só `send_text_message` não sai ao WhatsApp real — a fala fica no chat de teste. Turnos seguintes reutilizam o mesmo contato de teste.

Todo contato de teste é marcado como TESTE em todas as telas: badge roxo na lista de conversas, no cabeçalho da conversa/painel do contato, na lista de Contatos, no detalhe, no workspace do lead e nos cards/detalhe dos Negócios — com a marca estrutural `isTest` no DTO (derivada da origem 'Teste'), aviso explicando que não é lead real e botões de WhatsApp desabilitados (o número é reservado, DDD 00). No chat de teste, o turno que cria o contato deixa uma nota permanente na timeline.
