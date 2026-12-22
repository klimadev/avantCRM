# @avantcrm/api

## 0.5.0

### Minor Changes

- Agente de IA para campanhas e atendimento
  
  - Campanhas podem rodar em modo IA: agente escreve a mensagem de cada destinatário a partir do briefing e do contexto do contato, com fila de revisão (aprovar, editar, rejeitar) antes do envio.
  - Agendamento de campanhas: data/hora de início e janela comercial diária (horário de envio permitido).
  - Novo módulo `ai/`: agentes de IA por usuário, estado de conversa (off/ai/human/handoff), copilot de sugestão no inbox, follow-ups agendados e base de conhecimento.
  - Estatísticas de campanha passaram a incluir respondidos, aguardando revisão e rejeitados.
  - Usuário-sombra de IA (`kind='ai'`) não consegue fazer login.
  - Inbox mostra a origem de cada mensagem (humana, IA ou campanha) e permite fixar o agente padrão de cada conexão.

### Patch Changes

- Updated dependencies []:
  - @avantcrm/contracts@0.5.0

## 0.4.1

### Patch Changes

- **Correção** — Reconexão do WhatsApp sem travamento: ao remover o aparelho conectado no celular, o CRM agora reconhece a desconexão e libera um novo pareamento pelo fluxo normal de Conexões. Não é mais necessário apagar e recriar a conexão.
  
  **Melhoria** — Sincronização inicial mais leve: ao conectar um WhatsApp, o histórico automático fica limitado às últimas 24 horas. As mensagens mais antigas continuam disponíveis sob demanda, sem sobrecarregar o servidor nem deixar a caixa de entrada ocupada por uma sincronização longa.
  
  **Melhoria** — Conversa mais próxima do WhatsApp: o campo de mensagem ficou compacto, com anexar e enviar representados apenas por ícones; no celular, a conversa ocupa a tela inteira e respeita as áreas seguras do aparelho. Fotos, vídeos, áudios, nomes e mensagens enviadas por você também receberam ajustes de apresentação e acessibilidade.
- Updated dependencies []:
  - @avantcrm/contracts@0.4.1

## 0.4.0

### Minor Changes

- **Novidade** — Caixa de entrada do WhatsApp redesenhada: As conversas ganharam uma tela mais limpa e próxima do WhatsApp — lista com foto e nome, conversa com bolhas confortáveis e, no computador, um painel lateral com os dados do contato (nome no WhatsApp, telefone, canal e mídia recente). No celular, a conversa abre em tela cheia com o campo de mensagem fixo embaixo. Por enquanto, o acesso continua liberado apenas para a equipe de desenvolvimento.
  
  **Melhoria** — Sincronização visível: Enquanto o histórico ainda está sendo carregado, a caixa de entrada mostra o progresso real ("Sincronizando suas conversas… 64% · 67.883 mensagens carregadas") em vez de parecer travada. Você já pode usar as conversas que aparecem — as mais antigas chegam automaticamente.
  
  **Melhoria** — Nomes, telefones e fotos reais: As conversas agora mostram o nome salvo no WhatsApp, a foto de perfil e o número de telefone real — inclusive quando o WhatsApp entrega a conversa por aqueles códigos longos (LIDs): nós identificamos o número certo para você.
  
  **Correção** — Histórico e prévias corretos: Corrigimos as prévias que apareciam como "(sem conteúdo)" e o histórico que não carregava direito. A caixa de entrada agora traz só conversas individuais — grupos e newsletters ficam fora dela.

### Patch Changes

- Updated dependencies []:
  - @avantcrm/contracts@0.4.0

## 0.3.0

### Minor Changes

- **Novidade** — Conexões WhatsApp mais simples: Agora você pode conectar um número de WhatsApp em poucos passos — escolha o provedor, crie a conexão e escaneie o QR code (ou use o código de pareamento) para começar a atender pelo CRM. A chave de acesso é configurada automaticamente, você não precisa digitar nada técnico. Por enquanto, o acesso às Conexões está liberado apenas para a equipe de desenvolvimento; em breve abriremos para todos os usuários. Já deixamos o espaço preparado para novos canais — o Instagram aparece como "em breve" ao conectar.
  
  **Melhoria** — Conexão identificada na lista: Cada conexão agora mostra o provedor (hoje, Baileygate), a instância, o telefone e o status, para você reconhecer tudo de uma olhada.
  
  **Correção** — QR que não aparecia: Corrigimos o pareamento para que o QR code seja gerado na hora, inclusive em conexões criadas antes desta atualização. Se um nome de instância já estiver em uso, avisamos você para escolher outro nome.

### Patch Changes

- Updated dependencies []:
  - @avantcrm/contracts@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies []:
  - @avantcrm/contracts@0.2.0
