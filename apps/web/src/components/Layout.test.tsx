// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserDto } from '@avantcrm/contracts';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { ReleasesContext, type ReleasesContextValue } from '../releases/releases-context';
import { AppLayout } from './Layout';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(async () => []),
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
}));

const user: UserDto = {
  id: 'user-1', tenantId: 'tenant-1', homeTenantId: 'tenant-1', impersonatedTenantId: null,
  teamId: 'team-1', email: 'lima@test.com', name: 'Lima Vision', initials: 'LV', color: '#2563EB',
  isSuperAdmin: false,
  role: { id: 'role-1', name: 'Dono', level: 4, dataScope: 'ALL', permissions: [] },
};

const authValue: AuthContextValue = {
  user,
  loading: false,
  error: null,
  needsSetup: false,
  login: async () => undefined,
  logout: async () => undefined,
  setup: async () => undefined,
  retry: () => undefined,
};

const releasesValue: ReleasesContextValue = {
  feed: null,
  loading: false,
  error: null,
  refresh: () => undefined,
  markRead: async () => undefined,
  markAllRead: async () => undefined,
};

afterEach(() => cleanup());

describe('AppLayout escopo e logout únicos', () => {
  it('mostra a pill de escopo na topbar com tooltip e nenhum card na sidebar', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={authValue}>
          <ReleasesContext.Provider value={releasesValue}>
            <AppLayout />
          </ReleasesContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    expect(container.querySelector('.scope-card')).toBeNull();
    const pill = container.querySelector('.scope-pill');
    expect(pill?.textContent).toBe('Todos os dados');
    expect(pill?.getAttribute('title')).toContain('Escopo de acesso');
    expect(screen.getByTestId('logout-button')).toBeTruthy();
  });

  it('toggle recolhe/expande o rail e persiste o estado', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={authValue}>
          <ReleasesContext.Provider value={releasesValue}>
            <AppLayout />
          </ReleasesContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    const aside = container.querySelector('.sidebar.rail');
    expect(aside?.getAttribute('data-collapsed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Recolher navegação/ }));
    expect(aside?.getAttribute('data-collapsed')).toBe('true');
    expect(localStorage.getItem('avant-rail-collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: /Expandir navegação/ }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Expandir navegação/ }));
    expect(aside?.getAttribute('data-collapsed')).toBe('false');
    expect(localStorage.getItem('avant-rail-collapsed')).toBe('0');
  });

  it('menu do avatar abre sem entrada de logout', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={authValue}>
          <ReleasesContext.Provider value={releasesValue}>
            <AppLayout />
          </ReleasesContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Lima/ }));
    expect(screen.getByText('lima@test.com')).toBeTruthy();
    expect(screen.getAllByLabelText('Sair da conta')).toHaveLength(1);
    expect(screen.getByTestId('logout-button')).toBeTruthy();
  });
});
