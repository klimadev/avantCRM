// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CampaignDto, ChannelConnectionDto, UserDto, RoleDto } from '@avantcrm/contracts';
import { apiRequest } from '../lib/api';
import { CampaignsPage } from './CampaignsPage';
import { useAuth } from '../auth/auth-context';

afterEach(() => cleanup());

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(),
  errorMessage: vi.fn((e: unknown) => (e instanceof Error ? e.message : 'Erro')),
}));

vi.mock('../auth/auth-context', () => ({
  useAuth: vi.fn(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const mockRole: RoleDto = {
  id: 'role-1',
  name: 'Vendedor',
  level: 1,
  permissions: ['vendas.create', 'campaigns.view', 'campaigns.manage'],
  dataScope: 'OWN',
};

const mockUser: UserDto = {
  id: 'user-1',
  tenantId: 'tenant-1',
  homeTenantId: 'tenant-1',
  impersonatedTenantId: null,
  name: 'Test User',
  email: 'test@test.com',
  initials: 'TU',
  color: '#fa541c',
  role: mockRole,
  isSuperAdmin: false,
  teamId: 'team-1',
};

const mockCampaigns: CampaignDto[] = [
  {
    id: 'camp-1',
    name: 'Black Friday 2024',
    status: 'running',
    sourceType: 'csv',
    connectionId: 'conn-1',
    dailyLimit: 50,
    timezone: 'America/Sao_Paulo',
    messageVariants: ['Olá {{nome}}, promoção!'],
    sendMode: 'template',
    reviewMode: 'required',
    aiBriefing: null,
    blockedUntil: null,
    skipLandlines: false,
    createdAt: '2024-11-01T10:00:00Z',
    updatedAt: '2024-11-01T10:00:00Z',
    startsAt: null,
    windowStartHour: null,
    windowEndHour: null,
    ownerId: 'user-1',
    teamId: 'team-1',
    stats: { total: 100, pending: 50, sending: 10, sent: 30, failed: 10, replied: 5, skipped: 0 },
    today: { attempts: 40, sent: 30, limit: 50, remaining: 20 },
  },
  {
    id: 'camp-2',
    name: 'Natal 2024',
    status: 'paused',
    sourceType: 'contacts',
    connectionId: 'conn-1',
    dailyLimit: 20,
    timezone: 'America/Sao_Paulo',
    messageVariants: ['Feliz Natal {{nome}}!'],
    sendMode: 'template',
    reviewMode: 'required',
    aiBriefing: null,
    blockedUntil: null,
    skipLandlines: false,
    createdAt: '2024-12-01T10:00:00Z',
    updatedAt: '2024-12-01T10:00:00Z',
    startsAt: null,
    windowStartHour: null,
    windowEndHour: null,
    stats: { total: 50, pending: 30, sending: 0, sent: 20, failed: 0, replied: 2, skipped: 0 },
    today: { attempts: 20, sent: 20, limit: 20, remaining: 0 },
    ownerId: 'user-1',
    teamId: 'team-1',
  },
  {
    id: 'camp-3',
    name: 'Ano Novo',
    status: 'finished',
    sourceType: 'csv',
    connectionId: 'conn-1',
    dailyLimit: 100,
    timezone: 'America/Sao_Paulo',
    messageVariants: ['Feliz Ano Novo!'],
    sendMode: 'template',
    reviewMode: 'required',
    aiBriefing: null,
    blockedUntil: null,
    skipLandlines: false,
    createdAt: '2025-01-01T10:00:00Z',
    updatedAt: '2025-01-01T10:00:00Z',
    startsAt: null,
    windowStartHour: null,
    windowEndHour: null,
    ownerId: 'user-1',
    teamId: 'team-1',
    stats: { total: 200, pending: 0, sending: 0, sent: 195, failed: 5, replied: 20, skipped: 0 },
    today: { attempts: 0, sent: 0, limit: 100, remaining: 100 },
  },
];

const primaryCampaign = mockCampaigns[0]!;

const mockConnections: ChannelConnectionDto[] = [
  { id: 'conn-1', name: 'Principal', instance: 'main', baseUrl: 'https://baileygate.local', provider: 'baileygate', status: 'connected', createdAt: '2024-01-01T00:00:00Z', ownerId: 'user-1', phone: null, color: '#2563EB' },
  { id: 'conn-2', name: 'Backup', instance: 'backup', baseUrl: 'https://baileygate2.local', provider: 'baileygate', status: 'connected', createdAt: '2024-01-01T00:00:00Z', ownerId: 'user-1', phone: null, color: '#EF4444' },
];

const apiRequestMock = vi.mocked(apiRequest);
const useAuthMock = vi.mocked(useAuth);

function renderPage(canManage = true) {
  useAuthMock.mockReturnValue({
    user: {
      ...mockUser,
      role: {
        ...mockRole,
        permissions: canManage ? mockRole.permissions : ['campaigns.view'],
      },
    },
    loading: false,
    error: null,
    retry: vi.fn(),
    needsSetup: false,
    login: vi.fn(),
    setup: vi.fn(),
    logout: vi.fn(),
  });

  return render(
    <MemoryRouter initialEntries={['/campanhas']}>
      <CampaignsPage />
    </MemoryRouter>
  );
}

async function openCreateDrawer() {
  fireEvent.click(await screen.findByRole('button', { name: /Nova campanha/i }));
  await screen.findByRole('heading', { name: 'Nova campanha' });
}

async function completeCsvSourceStep() {
  const file = new File(['nome,telefone\nAna,11999999999'], 'contatos.csv', { type: 'text/csv' });
  fireEvent.change(screen.getByLabelText('Arquivo CSV', { selector: 'input[type="file"]' }), { target: { files: [file] } });
  apiRequestMock.mockResolvedValueOnce({ headers: ['nome', 'telefone'], rows: [{ nome: 'Ana', telefone: '11999999999' }] });
  fireEvent.click(screen.getByRole('button', { name: /Visualizar amostra/i }));
  await waitFor(() => expect(screen.getByLabelText('Coluna de telefone').hasAttribute('disabled')).toBe(false));
  fireEvent.change(screen.getByLabelText('Coluna de telefone'), { target: { value: 'telefone' } });
  fireEvent.click(screen.getByRole('button', { name: /Continuar para Mensagem/i }));
}

describe('CampaignsPage', () => {
  beforeEach(() => {
    try { sessionStorage.clear(); } catch { /* jsdom sem storage */ }
    vi.clearAllMocks();
    apiRequestMock.mockReset();
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return mockCampaigns;
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      if (path === '/api/campaigns/camp-1') return primaryCampaign;
      if (path.startsWith('/api/campaigns/camp-1/recipients')) {
        return { items: [], page: 1, pageSize: 20, total: 0 };
      }
      throw new Error(`Unexpected request: ${path}`);
    });
  });

  it('renders campaign list with status counts', async () => {
    renderPage();

    const summary = await screen.findByLabelText('Resumo de campanhas');
    await waitFor(() => expect(within(summary).getByText('3')).toBeTruthy(), { timeout: 3000 });
    expect(screen.getByText('Em execução')).toBeTruthy();
    expect(screen.getByTitle('Pausadas')).toBeTruthy();
    expect(screen.getByTitle('Finalizadas')).toBeTruthy();
  });

  it('renders campaign rows with correct data', async () => {
    renderPage();

    await waitFor(() => expect(screen.getByText('Black Friday 2024')).toBeTruthy());
    expect(screen.getByText('Natal 2024')).toBeTruthy();
    expect(screen.getByText('Ano Novo')).toBeTruthy();
    expect(screen.getAllByText('Principal').length).toBeGreaterThan(0);
    expect(screen.getAllByText('CSV').length).toBeGreaterThan(0);
    expect(screen.getByText('Contatos')).toBeTruthy();
  });

  it('shows status badges with correct colors', async () => {
    renderPage();

    await waitFor(() => {
      const runningBadge = screen.getByText('Em execução').closest('.status-badge');
      expect(runningBadge?.classList.contains('running')).toBe(true);
      const pausedBadge = screen.getByText('Pausada').closest('.status-badge');
      expect(pausedBadge?.classList.contains('paused')).toBe(true);
      const finishedBadge = screen.getByText('Finalizada').closest('.status-badge');
      expect(finishedBadge?.classList.contains('finished')).toBe(true);
    });
  });

  it('shows today progress with limit', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('30 / 50')).toBeTruthy(); // camp-1 today
      expect(screen.getByText('20 / 20')).toBeTruthy(); // camp-2 today
    });
  });

  it('shows blocked badge when campaign is blocked', async () => {
    const blockedCampaign: CampaignDto = { ...primaryCampaign, blockedUntil: '2027-12-31T23:59:59Z' };
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return [blockedCampaign, ...mockCampaigns.slice(1)];
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      if (path === '/api/campaigns/camp-1') return blockedCampaign;
      if (path.startsWith('/api/campaigns/camp-1/recipients')) return { items: [], page: 1, pageSize: 20, total: 0 };
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage();

    await waitFor(() => expect(screen.getByText('Bloqueada')).toBeTruthy());
  });

  it('hides blocked badge when blockedUntil is in the past', async () => {
    const blockedCampaign: CampaignDto = { ...primaryCampaign, blockedUntil: '2024-12-31T23:59:59Z' };
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return [blockedCampaign, ...mockCampaigns.slice(1)];
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      if (path === '/api/campaigns/camp-1') return blockedCampaign;
      if (path.startsWith('/api/campaigns/camp-1/recipients')) return { items: [], page: 1, pageSize: 20, total: 0 };
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage();

    await waitFor(() => expect(screen.getByText('Black Friday 2024')).toBeTruthy());
    expect(screen.queryByText('Bloqueada')).toBeNull();
  });

  it('hides blocked badge when campaign is finished', async () => {
    const finishedCampaign: CampaignDto = { ...primaryCampaign, status: 'finished', blockedUntil: '2027-12-31T23:59:59Z' };
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return [finishedCampaign, ...mockCampaigns.slice(1)];
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      if (path === '/api/campaigns/camp-1') return finishedCampaign;
      if (path.startsWith('/api/campaigns/camp-1/recipients')) return { items: [], page: 1, pageSize: 20, total: 0 };
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage();

    await waitFor(() => expect(screen.getByText('Black Friday 2024')).toBeTruthy());
    expect(screen.queryByText('Bloqueada')).toBeNull();
  });
  it('shows empty state when no campaigns', async () => {
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return [];
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage();

    await waitFor(() => expect(screen.getByText('Nenhuma campanha ainda')).toBeTruthy());
    expect(screen.getByText(/Crie sua primeira campanha/)).toBeTruthy();
  });

  it('opens create campaign drawer when button clicked', async () => {
    renderPage();

    await waitFor(() => expect(screen.getByRole('button', { name: /Nova campanha/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /Nova campanha/i }));

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Nova campanha' })).toBeTruthy());
    expect(screen.getByText('Conexão Baileygate')).toBeTruthy();
  });

  it('create drawer step 1 requires connection and name', async () => {
    renderPage();
    await openCreateDrawer();

    await waitFor(() => {
      const nextButton = screen.getByRole('button', { name: /Continuar para/i });
      expect(nextButton.hasAttribute('disabled')).toBe(true);
    });

    // Select connection - use the select inside the drawer
    fireEvent.change(screen.getByLabelText('Conexão', { selector: 'select' }), { target: { value: 'conn-1' } });
    // Fill name
    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Test Campaign' } });

    await waitFor(() => {
      const nextButton = screen.getByRole('button', { name: /Continuar para/i });
      expect(nextButton.hasAttribute('disabled')).toBe(false);
    });
  });

  it('create drawer step 2 shows CSV and contacts options', async () => {
    renderPage();
    await openCreateDrawer();

    // Complete step 1
    fireEvent.change(screen.getByLabelText('Conexão', { selector: 'select' }), { target: { value: 'conn-1' } });
    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Test Campaign' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuar para/i }));

    await waitFor(() => expect(screen.getByText('Origem dos destinatários')).toBeTruthy());
    expect(screen.getAllByText('Arquivo CSV').length).toBeGreaterThan(0);
    expect(screen.getByText('Contatos existentes')).toBeTruthy();
  });

  it('create drawer step 2 CSV requires file and phone column', async () => {
    renderPage();
    await openCreateDrawer();

    fireEvent.change(screen.getByLabelText('Conexão', { selector: 'select' }), { target: { value: 'conn-1' } });
    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Test Campaign' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuar para/i }));

    await waitFor(() => {
      const nextButton = screen.getByRole('button', { name: /Continuar para/i });
      expect(nextButton.hasAttribute('disabled')).toBe(true);
    });
  });

  it('create drawer step 3 shows message variants with preview', async () => {
    renderPage();
    await openCreateDrawer();

    fireEvent.change(screen.getByLabelText('Conexão', { selector: 'select' }), { target: { value: 'conn-1' } });
    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Test Campaign' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuar para/i }));

    await completeCsvSourceStep();

    // Wait for message step
    await waitFor(() => expect(screen.getAllByText('Mensagem').length).toBeGreaterThan(0));
    expect(screen.getByText('Escrever variantes')).toBeTruthy();
    expect(screen.getByText('Escrever com IA')).toBeTruthy();
    expect(screen.getByPlaceholderText('Olá {{nome}}, tudo bem?')).toBeTruthy();
    expect(screen.getByText('Pré-visualização da interpolação')).toBeTruthy();
  });

  it('create drawer step 4 shows review summary', async () => {
    renderPage();
    await openCreateDrawer();

    fireEvent.change(screen.getByLabelText('Conexão', { selector: 'select' }), { target: { value: 'conn-1' } });
    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Test Campaign' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuar para/i }));
    await completeCsvSourceStep();

    // Fill message
    fireEvent.change(screen.getByPlaceholderText('Olá {{nome}}, tudo bem?'), { target: { value: 'Olá {{nome}}!' } });
    fireEvent.click(screen.getByRole('button', { name: /Continuar para/i }));

    await waitFor(() => expect(screen.getAllByText('Revisão').length).toBeGreaterThan(0));
    expect(screen.getByText('Test Campaign')).toBeTruthy();
    expect(screen.getAllByText('Principal').length).toBeGreaterThan(0);
    expect(screen.getByText('Início do envio')).toBeTruthy();
    expect(screen.getByText('Horário comercial')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Criar campanha e iniciar envios/i })).toBeTruthy();
  });

  it('opens detail drawer when clicking campaign row', async () => {
    const detailCampaign: CampaignDto = { ...primaryCampaign, stats: { ...primaryCampaign.stats, total: 100 } };
    const detailRecipients = { items: [], page: 1, pageSize: 20, total: 0 };
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return mockCampaigns;
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      if (path === '/api/campaigns/camp-1') return detailCampaign;
      if (path.startsWith('/api/campaigns/camp-1/recipients')) return detailRecipients;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage();

    // Click the "Ver detalhes" action in the row actions menu
    await waitFor(() => {
      fireEvent.click(screen.getByRole('row', { name: /Black Friday 2024/i }));
    });

    const detail = await screen.findByTestId('campaign-detail-drawer');
    expect(within(detail).getByText('Black Friday 2024')).toBeTruthy();
    expect(within(detail).getByText('Destinatários')).toBeTruthy();
    expect(within(detail).getByText('Total')).toBeTruthy();
    expect(within(detail).getByText('100')).toBeTruthy();
  });

  it('shows pause button for running campaign', async () => {
    renderPage();

    await waitFor(() => {
      // Find the pause button in the row actions for the running campaign
      const pauseButton = screen.getByRole('button', { name: /Pausar/i });
      expect(pauseButton).toBeTruthy();
    });
  });

  it('shows resume button for paused campaign', async () => {
    renderPage();

    await waitFor(() => {
      // Find the resume button in the row actions for the paused campaign
      const resumeButton = screen.getByRole('button', { name: /Retomar/i });
      expect(resumeButton).toBeTruthy();
    });
  });

  it('keeps read-only users out of management actions', async () => {
    renderPage(false);
    expect(await screen.findByText('Black Friday 2024')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Nova campanha/i }).hasAttribute('disabled')).toBe(true);
      expect(screen.queryByRole('button', { name: /Pausar campanha/i })).toBeNull();
  });

  it('shows edit button in detail drawer', async () => {
    const detailCampaign: CampaignDto = primaryCampaign;
    const detailRecipients = { items: [], page: 1, pageSize: 20, total: 0 };
    apiRequestMock.mockImplementation(async (path: string) => {
      if (path === '/api/campaigns') return mockCampaigns;
      if (path === '/api/channel-connections') return mockConnections;
      if (path === '/api/equipe' || path === '/api/ai/agents') return [];
      if (path === '/api/campaigns/camp-1') return detailCampaign;
      if (path.startsWith('/api/campaigns/camp-1/recipients')) return detailRecipients;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderPage();

    await waitFor(() => {
      fireEvent.click(screen.getByText('Black Friday 2024').closest('tr')!);
    });

    await waitFor(() => expect(screen.getByRole('button', { name: /Editar/i })).toBeTruthy());
  });
});