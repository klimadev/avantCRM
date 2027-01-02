# Changelog

Todas as mudanças notáveis neste projeto serão documentadas neste arquivo.

O formato é baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere a [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [0.7.0] - 2027-01-01

### Novidade

**Novidade** — Teste de IA real: o botão "Testar IA" virou "Criar contato de teste" e o chat executa de verdade sobre esse contato. `create_contact` cria um contato real (origem 'Teste', telefone reservado, sufixo "(teste)" no nome) que aparece em Contatos, e `create_deal`/`add_note`/`mark_approved`/`schedule_follow_up`/`request_handoff` têm efeito real (Negócios, notas, tipo Cliente, Agenda e estado handoff). A conversa de teste aparece na lista do inbox (conexão sintética `ai-test`, sem WhatsApp) e clicar nela reabre o teste no agente certo. Só `send_text_message` não sai ao WhatsApp real — a fala fica no chat de teste. Turnos seguintes reutilizam o mesmo contato de teste.

Todo contato de teste é marcado como TESTE em todas as telas: badge roxo na lista de conversas, no cabeçalho da conversa/painel do contato, na lista de Contatos, no detalhe, no workspace do lead e nos cards/detalhe dos Negócios — com a marca estrutural `isTest` no DTO (derivada da origem 'Teste'), aviso explicando que não é lead real e botões de WhatsApp desabilitados (o número é reservado, DDD 00). No chat de teste, o turno que cria o contato deixa uma nota permanente na timeline.

## [0.5.0] - 2026-12-31

### Novidade

**Novidade** — Geração em massa de mensagens de campanha: gere mensagens para todos os destinatários pendentes de uma campanha em uma única chamada, com lote de IA, cancelamento e acompanhamento de eventos e métricas de funil.
**Novidade** — Caixa de entrada isolada por conexão: filtre conversas por canal (conexão WhatsApp) com match de telefone completo, evitando colisões de sufixo.
**Novidade** — Espaço de trabalho do lead: agrega perfil, campanhas, eventos, sinais e contatos associados em uma única tela.

### Melhoria

**Melhoria** — Contadores de pilha da inbox nunca zeram na busca: "Todas", "Não lidas", "Com IA", "Humano", "Com CRM" e "Sem CRM" descrevem a lista carregada.
**Melhoria** — Lightbox de mídia com retry e tratamento de erro de carregamento.
**Melhoria** — Abort de buscas em voo ao trocar canal, filtro ou paginação: respostas antigas nunca sobrescrevem a mais recente.

### Correção

**Correção** — Match de contato na inbox usa telefone completo (digits) primeiro, fallback tail-9 apenas quando não há telefone completo.

## [0.4.1] - 2026-12-14

### Melhoria

**Melhoria** — Sincronização inicial mais leve: Ao conectar um WhatsApp, o histórico automático fica limitado às últimas 24 horas. As mensagens mais antigas continuam disponíveis sob demanda, sem sobrecarregar o servidor nem deixar a caixa de entrada ocupada por uma sincronização longa.
**Melhoria** — Conversa mais próxima do WhatsApp: O campo de mensagem ficou compacto, com anexar e enviar representados apenas por ícones; no celular, a conversa ocupa a tela inteira e respeita as áreas seguras do aparelho. Fotos, vídeos, áudios, nomes e mensagens enviadas por você também receberam ajustes de apresentação e acessibilidade.

### Correção

**Correção** — Reconexão do WhatsApp sem travamento: Ao remover o aparelho conectado no celular, o CRM agora reconhece a desconexão e libera um novo pareamento pelo fluxo normal de Conexões. Não é mais necessário apagar e recriar a conexão.

## [0.4.0] - 2026-12-14

### Novidade

**Novidade** — Caixa de entrada do WhatsApp redesenhada: As conversas ganharam uma tela mais limpa e próxima do WhatsApp — lista com foto e nome, conversa com bolhas confortáveis e, no computador, um painel lateral com os dados do contato (nome no WhatsApp, telefone, canal e mídia recente). No celular, a conversa abre em tela cheia com o campo de mensagem fixo embaixo. Por enquanto, o acesso continua liberado apenas para a equipe de desenvolvimento.

### Melhoria

**Melhoria** — Sincronização visível: Enquanto o histórico ainda está sendo carregado, a caixa de entrada mostra o progresso real ("Sincronizando suas conversas… 64% · 67.883 mensagens carregadas") em vez de parecer travada. Você já pode usar as conversas que aparecem — as mais antigas chegam automaticamente.
**Melhoria** — Nomes, telefones e fotos reais: As conversas agora mostram o nome salvo no WhatsApp, a foto de perfil e o número de telefone real — inclusive quando o WhatsApp entrega a conversa por aqueles códigos longos (LIDs): nós identificamos o número certo para você.

### Correção

**Correção** — Histórico e prévias corretos: Corrigimos as prévias que apareciam como "(sem conteúdo)" e o histórico que não carregava direito. A caixa de entrada agora traz só conversas individuais — grupos e newsletters ficam fora dela.

## [0.3.0] - 2026-12-13

### Novidade

**Novidade** — Conexões WhatsApp mais simples: Agora você pode conectar um número de WhatsApp em poucos passos — escolha o provedor, crie a conexão e escaneie o QR code (ou use o código de pareamento) para começar a atender pelo CRM. A chave de acesso é configurada automaticamente, você não precisa digitar nada técnico. Por enquanto, o acesso às Conexões está liberado apenas para a equipe de desenvolvimento; em breve abriremos para todos os usuários. Já deixamos o espaço preparado para novos canais — o Instagram aparece como "em breve" ao conectar.

### Melhoria

**Melhoria** — Conexão identificada na lista: Cada conexão agora mostra o provedor (hoje, Baileygate), a instância, o telefone e o status, para você reconhecer tudo de uma olhada.

### Correção

**Correção** — QR que não aparecia: Corrigimos o pareamento para que o QR code seja gerado na hora, inclusive em conexões criadas antes desta atualização. Se um nome de instância já estiver em uso, avisamos você para escolher outro nome.

## [0.2.0] - 2026-12-04

### Novidade

**Novidade** — Campanhas Baileygate: Crie campanhas com conexões protegidas, importação de CSV ou contatos, variantes de mensagem, limite diário persistente e acompanhamento, pausa e edição de destinatários.
**Novidade** — Histórico de evolução do CRM: Acompanhe funcionalidades, melhorias e correções na nova página Novidades, com avisos de releases ainda não lidas.

### Melhoria

**Melhoria** — Releases no sino: Veja novas versões no centro de notificações com contador unificado e acesso direto ao histórico, usando a mesma leitura da página Novidades.

## [0.1.0] - 2026-12-03

### Novidade

**Novidade** — MVP Inicial: Plataforma Avant CRM funcional com autenticação, gestão de empresas, contatos, funis de vendas, negócios, tarefas e equipe.

### Melhoria

**Melhoria** — Configuração Inicial Assistida: Wizard de primeira execução para criar empresa, administrador e funil padrão em poucos passos.

### Correção

**Correção** — Persistência de Sessão: Correção no cookie HttpOnly para manter login entre reinicializações do navegador.
