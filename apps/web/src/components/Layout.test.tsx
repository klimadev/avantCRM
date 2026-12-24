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
  it('mostra a pill de escopo oculta com tooltip (sem utility bar visível)', () => {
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

  it('rail expõe Agenda real, sem Empresas duplicada e Console SaaS só p/ super admin', () => {
    const owner: UserDto = { ...user, role: { ...user.role, permissions: ['tarefas.self'] as UserDto['role']['permissions'] } };
    const ownerValue: AuthContextValue = { ...authValue, user: owner };
    render(
      <MemoryRouter initialEntries={['/agenda']}>
        <AuthContext.Provider value={ownerValue}>
          <ReleasesContext.Provider value={releasesValue}>
            <AppLayout />
          </ReleasesContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('agenda-link').getAttribute('href')).toBe('/agenda');
    expect(screen.queryByTestId('companies-link')).toBeNull();
    expect(screen.queryByTestId('platform-link')).toBeNull();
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
    const aside = container.querySelector('aside');
    expect(aside?.getAttribute('data-collapsed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Recolher navegação/ }));
    expect(aside?.getAttribute('data-collapsed')).toBe('true');
    expect(localStorage.getItem('avant-rail-collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: /Expandir navegação/ }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Expandir navegação/ }));
    expect(aside?.getAttribute('data-collapsed')).toBe('false');
    expect(localStorage.getItem('avant-rail-collapsed')).toBe('0');
  });

  it('menu da conta segue montado (oculto) sem duplicar o logout', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={authValue}>
          <ReleasesContext.Provider value={releasesValue}>
            <AppLayout />
          </ReleasesContext.Provider>
        </AuthContext.Provider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId('account-menu-anchor').querySelector('button')!);
    expect(screen.getByText('lima@test.com')).toBeTruthy();
    expect(screen.getAllByLabelText('Sair da conta')).toHaveLength(1);
    expect(screen.getByTestId('logout-button')).toBeTruthy();
  });
});
