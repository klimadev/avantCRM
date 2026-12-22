import { describe, expect, it } from 'vitest';
import type { UnifiedConversationDto } from '@avantcrm/contracts';
import { mergeConversationPages } from './useInboxChatList';

function conversation(timestamp: number, text: string): UnifiedConversationDto {
  return {
    chatId: '5551999309404@s.whatsapp.net', connectionId: 'conn-1', displayName: 'eu mesmo',
    isGroup: false, lastMessage: {
      id: `m-${timestamp}`, instance: 'teste', chatId: '5551999309404@s.whatsapp.net',
      sender: { id: 'self' }, fromMe: true, type: 'text', timestamp, text,
    },
    instanceColor: '#FF6A2B', instancePhone: null, instanceName: 'teste', icon: 'whatsapp',
    totalMessages: 1, contact: null,
  };
}

describe('mergeConversationPages', () => {
  it('deduplica páginas sobrepostas e mantém a última versão da conversa', () => {
    const merged = mergeConversationPages([conversation(100, 'antiga')], [conversation(200, 'nova')]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.lastMessage?.text).toBe('nova');
  });

  it('mantém conversas de conexões diferentes separadas', () => {
    const other = { ...conversation(200, 'outra conexão'), connectionId: 'conn-2' };
    expect(mergeConversationPages([conversation(100, 'antiga')], [other])).toHaveLength(2);
  });
});
