# Correção de consistência do Inbox

## Problema
O inbox omnichannel apresentava vazamento de estado entre conexões/canais e filtros:
- Conversa de um canal aparecia após trocar de conexão (mesmo chatId em conexões diferentes cruzava respostas/cache).
- Filtros rápidos ("Não lidas" / "Todas") e busca deixavam resultados anteriores visíveis.
- Mensagem de outra conversa aparecia em conversa recém-aberta sem mensagens.
- Mensagem atrasada fora de ordem invertia a thread.

## Alterações
- `apps/web/src/hooks/useInboxChatList.ts` — reescrito: escopo de cache por conexão (chave composta `connectionId + chatId`), carregamento por conexão com `limit/offset`, enriquecimento de chats com `connectionId/instanceColor/instancePhone/instanceName/icon`, paginação via `mergeConversationPages` sem await prévio no corpo do try.
- `apps/web/src/components/unified/UnifiedConversationList.tsx` — removido `renderFilter` (useState separado + efeito de um frame); `individualChats` filtra diretamente; declaração de `favorites` restaurada.
- `apps/web/src/pages/InboxPage.test.tsx` — 6 novos testes de consistência (isolamento de conexão, troca de filtros, busca + filtro combinado, conversa vazia, resposta atrasada fora de ordem, trocar contato sem vazamento). Seletores: pílulas via `role="tab"` dentro do `tablist` "Filtrar conversas" (`/Não lidas/`, `/Todas/`), busca via `aria-label="Buscar conversas"`, asserts por texto usam `getAllByText`/`queryAllByText` (múltiplos elementos com mesmo nome).

## Estatística
- InboxPage.test.tsx: 17/17 passando (incluindo os 6 novos).

## Edge cases cobertos
1. Mesma `chatId` em duas conexões não cruza respostas (cache composto por conexão).
2. Trocar filtros rapidamente não deixa resultados anteriores visíveis.
3. Busca + filtro combinado mostra apenas o que bate em ambos.
4. Conversa sem mensagens abre vazia (não mostra mensagem de outra conversa).
5. Resposta atrasada fora de ordem não inverte a thread.
6. Trocar contato não vaza mensagem do contato anterior.
