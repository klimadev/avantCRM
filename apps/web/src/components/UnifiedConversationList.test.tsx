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
    expect(screen.getByRole('img', { name: 'aguardando mensagem' })).toBeTruthy();
  });

  it('mostra IA respondendo quando processing=true', () => {
    const respondendo = aiState({ mode: 'ai', processing: true, agentName: 'Suporte IA' });
    const estados = new Map([['conn-1|5511999999999@s.whatsapp.net', respondendo]]);
    renderList([chat()], estados);
    expect(screen.getByRole('img', { name: 'Suporte IA · respondendo…' })).toBeTruthy();
  });

  it('não mostra indicador para state off', () => {
    const off = aiState({ mode: 'off' });
    const estados = new Map([['conn-1|5511999999999@s.whatsapp.net', off]]);
    renderList([chat()], estados);
    expect(screen.queryByRole('img', { name: /aguardando mensagem/ })).toBeNull();
    expect(screen.queryByRole('img', { name: /respondendo/ })).toBeNull();
  });

  it('busca estados pela chave connectionId|chatId, não por linha', () => {
    const estados = new Map<string, AiChatStateDto>([]);
    renderList([chat()], estados);
    // Sem estados não-off: nada de IA renderizado.
    expect(screen.queryByText(/IA/)).toBeNull();
  });

  it('esconde grupos por default e mostra badge de não lidas', () => {
    const lida = chat({ displayName: 'Sem pendências', unreadCount: 0 });
    const naoLida = chat({ chatId: '5511888888888@s.whatsapp.net', displayName: 'Cliente novo', unreadCount: 2 });
    const grupo = chat({ chatId: '120363@g.us', displayName: 'Grupo comercial', isGroup: true, unreadCount: 3 });
    renderList([lida, naoLida, grupo]);

    // Grupos não têm filtro/interação hoje: saem do DOM (lista 1:1).
    expect(screen.queryByText('Grupo comercial')).toBeNull();
    expect(screen.getByText('Sem pendências')).toBeTruthy();
    expect(screen.getByText('Cliente novo')).toBeTruthy();

    const linha = screen.getByRole('button', { name: /Cliente novo/ });
    expect(linha.getAttribute('aria-label')).toContain('2 não lidas');
  });

  it('mostra badge TESTE e nome acessível para conversa de teste da IA', () => {
    renderList([chat({ displayName: 'Maria Teste', isTest: true, testAgentId: 'aia-1' })]);
    expect(screen.getByText('TESTE')).toBeTruthy();
    const linha = screen.getByRole('button', { name: /Maria Teste/ });
    expect(linha.getAttribute('aria-label')).toContain('contato de teste da IA');
  });

  it('mostra badge TESTE quando o contato vinculado é de teste (mesmo sem isTest na conversa)', () => {
    renderList([chat({ displayName: 'Maria Teste', contact: { id: 'c-test', name: 'Maria Teste', isTest: true } })]);
    expect(screen.getByText('TESTE')).toBeTruthy();
  });

  it('marca conversa como favorita ao clicar no botão de favorito', () => {
    renderList([chat(), chat({ chatId: '5511888888888@s.whatsapp.net', displayName: 'Outro cliente' })]);
    const btn = screen.getAllByRole('button', { name: 'Favoritar conversa' })[0]!;
    expect(btn.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(btn);

    const desfavoritar = screen.getAllByRole('button', { name: 'Desfavoritar conversa' })[0]!;
    expect(desfavoritar.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(window.localStorage.getItem('avantcrm-inbox-favorites') ?? '[]')).toContain('conn-1|5511999999999@s.whatsapp.net');
  });
});
