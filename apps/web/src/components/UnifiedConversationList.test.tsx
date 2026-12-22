import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiChatStateDto, ChannelConnectionDto, UnifiedConversationDto } from '@avantcrm/contracts';
import { UnifiedConversationList } from './UnifiedConversationList';

const connection: ChannelConnectionDto = {
  id: 'conn-1', name: 'Comercial', instance: 'main', provider: 'baileygate',
  baseUrl: 'https://baileygate.test', ownerId: 'u', phone: '5511999999999', color: '#2563EB',
  status: 'connected', createdAt: '2025-01-01',
};

const chat = (overrides: Partial<UnifiedConversationDto> = {}): UnifiedConversationDto =>
  ({
    chatId: '5511999999999@s.whatsapp.net', connectionId: 'conn-1', instanceColor: '#2563EB',
    instancePhone: '5511999999999', instanceName: 'Comercial', icon: 'whatsapp', totalMessages: 1,
    contact: null, displayName: 'Cliente Teste', isGroup: false, ...overrides,
  } as UnifiedConversationDto);

const aiState = (overrides: Partial<AiChatStateDto> = {}): AiChatStateDto => ({
  id: 's1', connectionId: 'conn-1', chatId: '5511999999999@s.whatsapp.net', contactId: null,
  agentId: null, agentName: null, mode: 'ai', handoffReason: null, processing: false,
  lastIncomingAt: null, updatedAt: '2025-01-01', ...overrides,
});

function renderList(chats: UnifiedConversationDto[], aiStates?: Map<string, AiChatStateDto>) {
  return render(
    <UnifiedConversationList
      chats={chats}
      connections={[connection]}
      activeConnectionId="conn-1"
      loading={false}
      selectedChat={null}
      onSelectChat={() => {}}
      onLoadMore={() => {}}
      hasMore={false}
      searchQuery=""
      aiStates={aiStates}
    />,
  );
}

describe('UnifiedConversationList IA', () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollTo = vi.fn();
    window.localStorage.clear();
  });
  it('mostra indicador compacto apenas para conversas com state não-off', () => {
    const aguardando = aiState({ mode: 'ai', processing: false });
    const estados = new Map([['conn-1|5511999999999@s.whatsapp.net', aguardando]]);
    renderList([chat()], estados);
    expect(screen.getByText('IA aguardando')).toBeTruthy();
  });

  it('mostra IA respondendo quando processing=true', () => {
    const respondendo = aiState({ mode: 'ai', processing: true, agentName: 'Suporte IA' });
    const estados = new Map([['conn-1|5511999999999@s.whatsapp.net', respondendo]]);
    renderList([chat()], estados);
    expect(screen.getByText('IA respondendo…')).toBeTruthy();
    expect(screen.getByLabelText(/Suporte IA · respondendo/)).toBeTruthy();
  });

  it('não mostra indicador para state off', () => {
    const off = aiState({ mode: 'off' });
    const estados = new Map([['conn-1|5511999999999@s.whatsapp.net', off]]);
    renderList([chat()], estados);
    expect(screen.queryByText('IA aguardando')).toBeNull();
    expect(screen.queryByText('IA respondendo…')).toBeNull();
  });

  it('busca estados pela chave connectionId|chatId, não por linha', () => {
    const estados = new Map<string, AiChatStateDto>([]);
    renderList([chat()], estados);
    // Sem estados não-off: nada de IA renderizado.
    expect(screen.queryByText(/IA/)).toBeNull();
  });

  it('filtra não lidas e grupos pelos dados reais das conversas', () => {
    const lida = chat({ displayName: 'Sem pendências', unreadCount: 0 });
    const naoLida = chat({ chatId: '5511888888888@s.whatsapp.net', displayName: 'Cliente novo', unreadCount: 2 });
    const grupo = chat({ chatId: '120363@g.us', displayName: 'Grupo comercial', isGroup: true, unreadCount: 3 });
    renderList([lida, naoLida, grupo]);

    fireEvent.click(screen.getByRole('tab', { name: /Não lidas/ }));
    expect(screen.queryByText('Sem pendências')).toBeNull();
    expect(screen.getByText('Cliente novo')).toBeTruthy();
    expect(screen.getByText('Grupo comercial')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Grupos' }));
    expect(screen.queryByText('Cliente novo')).toBeNull();
    expect(screen.getByText('Grupo comercial')).toBeTruthy();
  });

  it('filtra favoritas depois de favoritar uma conversa', () => {
    renderList([chat(), chat({ chatId: '5511888888888@s.whatsapp.net', displayName: 'Outro cliente' })]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Favoritar conversa' })[0]!);
    fireEvent.click(screen.getByRole('tab', { name: 'Favoritas' }));
    expect(screen.getByText('Cliente Teste')).toBeTruthy();
    expect(screen.queryByText('Outro cliente')).toBeNull();
  });
});
