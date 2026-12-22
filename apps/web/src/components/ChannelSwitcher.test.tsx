import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ChannelConnectionDto, UnifiedConversationDto, UserDto } from '@avantcrm/contracts';
import { ChannelSwitcher } from './ChannelSwitcher';

const connections: ChannelConnectionDto[] = [
  { id: 'conn-1', name: 'Comercial', instance: 'main', provider: 'baileygate', baseUrl: 'https://baileygate.test', ownerId: 'user-1', phone: '11999999999', color: '#2563EB', status: 'connected', createdAt: '2025-01-01' },
  { id: 'conn-2', name: 'Suporte', instance: 'support', provider: 'baileygate', baseUrl: 'https://baileygate.test', ownerId: 'user-1', phone: null, color: '#EF4444', status: 'disconnected', createdAt: '2025-01-02' },
];

function user(dataScope: UserDto['role']['dataScope']): UserDto {
  return {
    id: 'user-1', tenantId: 'tenant-1', homeTenantId: 'tenant-1', impersonatedTenantId: null,
    teamId: 'team-1', email: 'user@test.com', name: 'Usuário', initials: 'US', color: '#000000', isSuperAdmin: false,
    role: { id: 'role-1', name: 'Cargo', level: dataScope === 'ALL' ? 4 : 3, dataScope, permissions: ['campaigns.view'] },
  };
}

describe('ChannelSwitcher', () => {
  it('selects omnichannel or a channel and persists the choice', () => {
    const onChange = vi.fn();
    render(<ChannelSwitcher connections={connections} activeConnectionId={null} user={user('ALL')} onChange={onChange} />);
    expect(screen.getByText(/\(11\) 99999-9999/)).toBeTruthy();

    fireEvent.click(screen.getByTestId('channel-chip-all'));
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(localStorage.getItem('avantcrm.inbox.connectionId')).toBe('null');

    fireEvent.click(screen.getByTestId('channel-chip-conn-2'));
    expect(onChange).toHaveBeenLastCalledWith('conn-2');
    expect(localStorage.getItem('avantcrm.inbox.connectionId')).toBe('conn-2');
  });

  it('hides omnichannel from OWN users', () => {
    render(<ChannelSwitcher connections={connections} activeConnectionId="conn-1" user={user('OWN')} onChange={() => undefined} />);
    expect(screen.queryByTestId('channel-chip-all')).toBeNull();
    expect(screen.getByTestId('channel-chip-conn-1')).toBeTruthy();
  });

  it('shows unread conversations in the omnichannel badge', () => {
    const chats: UnifiedConversationDto[] = [{
      chatId: 'chat-1', connectionId: 'conn-1', instanceColor: '#2563EB', instancePhone: null,
      instanceName: 'Comercial', icon: 'whatsapp', totalMessages: 1, contact: null, displayName: 'Contato', isGroup: false,
      lastMessage: { id: 'message-1', instance: 'main', chatId: 'chat-1', sender: { id: 'contact-1' }, fromMe: false, type: 'text', timestamp: 1, status: 'delivered' },
    }];
    render(<ChannelSwitcher connections={connections} activeConnectionId={null} user={user('ALL')} onChange={() => undefined} chats={chats} />);
    // Rodada 13: badge aparece no chip "Todas" E no chip do canal com não-lida.
    expect(screen.getAllByText('1')).toHaveLength(2);
    expect(screen.getByTestId('channel-chip-conn-1').querySelector('.inbox-badge')?.textContent).toBe('1');
  });
});
