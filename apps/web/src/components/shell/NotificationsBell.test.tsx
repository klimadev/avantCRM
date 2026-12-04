// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import type { NotificationDto } from '@avantcrm/contracts';
import type { ReleaseDto, ReleaseFeedDto } from '@avantcrm/contracts';
import type { ReleasesContextValue } from '../../releases/releases-context';
import { ReleasesContext } from '../../releases/releases-context';
import { apiRequest, errorMessage } from '../../lib/api';
import { NotificationsBell } from './NotificationsBell';

afterEach(() => cleanup());

vi.mock('../../lib/api', () => ({
  apiRequest: vi.fn(),
  errorMessage: vi.fn((error: unknown) => String(error)),
}));

const apiRequestMock = vi.mocked(apiRequest);
const errorMessageMock = vi.mocked(errorMessage);

const notifications: NotificationDto[] = [
  { id: 'n-1', type: 'task', title: 'Tarefa vencida', body: 'Finalize a proposta.', at: '2026-12-03T09:00:00Z', readAt: null },
  { id: 'n-2', type: 'task', title: 'Reunião agendada', body: 'Reunião com o cliente.', at: '2026-12-03T10:00:00Z', readAt: null },
];

function buildRelease(version: string, readAt: string | null): ReleaseDto {
  return {
    version,
    releasedAt: `2026-12-${version.endsWith('0') ? '03' : '02'}`,
    summary: `Resumo da versão ${version}.`,
    readAt,
    items: [],
  };
}

function buildFeed(unreadCount: number): ReleaseFeedDto {
  const releases: ReleaseDto[] = [];
  for (let i = 1; i <= unreadCount; i++) releases.push(buildRelease(`1.${i}.0`, null));
  releases.push(buildRelease('1.0.0', '2026-10-01T00:00:00.000Z'));
  return { currentVersion: '1.2.0', unreadCount, releases };
}

const feed = buildFeed(2);

function releasesContext(feedValue: ReleaseFeedDto | null): ReleasesContextValue {
  return {
    feed: feedValue,
    loading: false,
    error: null,
    refresh: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  };
}

function NavCapture() {
  const location = useLocation();
  return <span data-testid="current-location">{location.pathname}{location.search}</span>;
}

function renderBell(contextValue: ReleasesContextValue) {
  return render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <NavCapture />
      <ReleasesContext.Provider value={contextValue}>
        <NotificationsBell />
      </ReleasesContext.Provider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  apiRequestMock.mockReset();
  errorMessageMock.mockClear();
  apiRequestMock.mockImplementation(async (path: string) => {
    if (path === '/api/notifications') return notifications;
    if (path === '/api/notifications/unread-count')
      return { count: notifications.filter((n) => n.readAt === null).length };
    if (path === '/api/notifications/read') return undefined;
    throw new Error(`Rota não mockada: ${path}`);
  });
});

const bellButton = () => screen.getByRole('button', { name: /Notificações/ });
const badge = () => bellButton().closest('.shell-popover-anchor')?.querySelector('.shell-notification-count');
const ariaLabel = () => bellButton().getAttribute('aria-label') ?? '';

function openBell() {
  fireEvent.click(bellButton());
  return screen.findByText('Novidades do sistema');
}

describe('NotificationsBell (releases)', () => {
  it('combina notificações operacionais não lidas e releases não lidas no badge e rótulo acessível', async () => {
    renderBell(releasesContext(feed));
    await waitFor(() => expect(badge()?.textContent).toBe('4'));
    await waitFor(() => expect(ariaLabel()).toBe('Notificações, 4 não lidas'));
  });

  it('não exibe badge quando não há nada não lido', async () => {
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/notifications') return [];
      if (path === '/api/notifications/unread-count') return { count: 0 };
      if (path === '/api/notifications/read') return undefined;
      throw new Error(`Rota não mockada: ${path}`);
    });
    renderBell(releasesContext({ currentVersion: '1.0.0', unreadCount: 0, releases: [] }));
    await waitFor(() => expect(ariaLabel()).toBe('Notificações'));
    expect(badge()).toBeNull();
  });

  it('abrir e fechar o sino não marca releases como lidas', async () => {
    const markReadMock = vi.fn();
    renderBell({ ...releasesContext(feed), markRead: markReadMock });
    await openBell();
    expect(screen.getByText('Versão 1.2.0').closest('.shell-release')!.className).toContain('is-unread');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar notificações' }));
    await waitFor(() => expect(screen.queryByText('Novidades do sistema')).toBeNull());

    expect(markReadMock).not.toHaveBeenCalled();
    expect(feed.releases[0]!.readAt).toBeNull();
    expect(feed.unreadCount).toBe(2);
    await waitFor(() => expect(badge()?.textContent).toBe('2'));
  });

  it('lista no máximo cinco releases derivados e dá acesso à página completa sem ocultar não lidas', async () => {
    const many = buildFeed(6);
    renderBell(releasesContext(many));
    await openBell();
    expect(screen.getAllByText(/^Versão 1\.\d\.0$/).length).toBe(5);
    expect(screen.getByText(/Existem mais versões não lidas em/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver todas as novidades' }).getAttribute('href')).toBe('/novidades');
    await waitFor(() => expect(badge()?.textContent).toBe('8'));
  });

  it('clicar na release fecha o sino, marca como lida e navega para o deep link correto', async () => {
    const markReadMock = vi.fn();
    renderBell({ ...releasesContext(feed), markRead: markReadMock });
    await openBell();

    const entry = screen.getByRole('link', { name: /Versão 1\.2\.0/ });
    expect(entry.getAttribute('href')).toBe('/novidades?release=1.2.0');
    expect(entry.className).toContain('is-unread');

    fireEvent.click(entry);

    expect(markReadMock).toHaveBeenCalledWith('1.2.0');
    expect(screen.getByTestId('current-location').textContent).toBe('/novidades?release=1.2.0');
    expect(screen.queryByRole('region', { name: 'Notificações' })).toBeNull();
  });

  it('release já lida aparece sem estilo de não lida e não incrementa badge como não lida', async () => {
    const readFeed: ReleaseFeedDto = {
      ...feed,
      unreadCount: 1,
      releases: [feed.releases[0]!, { ...feed.releases[1]!, readAt: '2026-12-03T01:00:00.000Z' }, feed.releases[2]!],
    };
    renderBell(releasesContext(readFeed));
    await openBell();
    const link = screen.getByRole('link', { name: /Versão 1\.2\.0/ });
    expect(link.className).not.toContain('is-unread');
    await waitFor(() => expect(badge()?.textContent).toBe('1'));
  });
});

describe('NotificationsBell (operacionais - não regressão)', () => {
  it('lista notificações, marca como lidas ao abrir e atualiza o badge combinado', async () => {
    renderBell(releasesContext(feed));
    await openBell();
    await waitFor(() =>
      expect(apiRequestMock).toHaveBeenCalledWith('/api/notifications/read', expect.objectContaining({ method: 'POST', body: { ids: ['n-1', 'n-2'] } })),
    );
    expect(screen.getByText('Tarefa vencida').closest('.shell-notification')!.className).not.toContain('is-unread');
    await waitFor(() => expect(badge()?.textContent).toBe('2'));
  });

  it('erro de um feed não quebra o outro', async () => {
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/notifications/unread-count') return { count: 0 };
      if (path === '/api/notifications') throw new Error('fora do ar');
      if (path === '/api/notifications/read') return undefined;
      throw new Error(`Rota não mockada: ${path}`);
    });
    renderBell(releasesContext(feed));
    await openBell();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('fora do ar'));
    expect(screen.getByText('Resumo da versão 1.2.0.').closest('.shell-release')!.className).toContain('is-unread');
  });
});
