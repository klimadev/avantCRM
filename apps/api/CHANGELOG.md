# @avantcrm/api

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
