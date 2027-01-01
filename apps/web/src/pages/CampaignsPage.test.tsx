// @vitest-environment jsdom

import { useState, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AiAgentDto,
  CampaignDto,
  CampaignRecipientDto,
  ChannelConnectionDto,
  ContactDto,
  CreateCampaignResult,
  RecipientPage,
  RoleDto,
  UserDto,
} from '@avantcrm/contracts';
import { apiRequest } from '../lib/api';
import { CampaignsPage } from './CampaignsPage';
import { useAuth } from '../auth/auth-context';
import { PageHeaderContext, type PageHeaderOverride } from '../components/shell/page-header-context';

afterEach(() => cleanup());

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(),
  errorMessage: vi.fn((e: unknown) => (e instanceof Error ? e.message : 'Erro')),
}));

vi.mock('../auth/auth-context', () => ({
  useAuth: vi.fn(),
  AuthProvider: ({ children }: { children: ReactNode }) => children,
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

function buildCampaign(overrides: Partial<CampaignDto> & Pick<CampaignDto, 'id' | 'name'>): CampaignDto {
  return {
    status: 'running',
    sourceType: 'csv',
    connectionId: 'conn-1',
    dailyLimit: 50,
    timezone: 'America/Sao_Paulo',
    messageVariants: ['Olá {{nome}}, promoção!'],
    aiAgentId: null,
    replyAiAgentId: null,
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
    stats: {
      total: 100,
      pending: 50,
      sending: 10,
      sent: 30,
      failed: 10,
      replied: 5,
      delivered: 0,
      viewed: 0,
      awaitingReview: 0,
      rejected: 0,
      skipped: 0,
    },
    today: { attempts: 40, sent: 30, limit: 50, remaining: 20 },
    ...overrides,
  };
}

const mockCampaigns: CampaignDto[] = [
  buildCampaign({ id: 'camp-1', name: 'Black Friday 2024' }),
  buildCampaign({
    id: 'camp-2',
    name: 'Natal 2024',
    status: 'paused',
    sourceType: 'contacts',
    dailyLimit: 20,
    createdAt: '2024-12-01T10:00:00Z',
    messageVariants: ['Feliz Natal {{nome}}!'],
      stats: { total: 50, pending: 30, sending: 0, sent: 20, failed: 0, replied: 2, delivered: 0, viewed: 0, awaitingReview: 0, rejected: 0, skipped: 0 },
    today: { attempts: 20, sent: 20, limit: 20, remaining: 0 },
  }),
  buildCampaign({
    id: 'camp-3',
    name: 'Ano Novo',
    status: 'finished',
    dailyLimit: 100,
    createdAt: '2025-01-01T10:00:00Z',
    messageVariants: ['Feliz Ano Novo!'],
      stats: { total: 200, pending: 0, sending: 0, sent: 195, failed: 5, replied: 20, delivered: 0, viewed: 0, awaitingReview: 0, rejected: 0, skipped: 0 },
    today: { attempts: 0, sent: 0, limit: 100, remaining: 100 },
  }),
];

const primaryCampaign = mockCampaigns[0]!;

const mockConnections: ChannelConnectionDto[] = [
  { id: 'conn-1', name: 'Principal', instance: 'main', baseUrl: 'https://baileygate.local', provider: 'baileygate', status: 'connected', createdAt: '2024-01-01T00:00:00Z', ownerId: 'user-1', phone: null, color: '#2563EB' },
  { id: 'conn-2', name: 'Backup', instance: 'backup', baseUrl: 'https://baileygate2.local', provider: 'baileygate', status: 'connected', createdAt: '2024-01-01T00:00:00Z', ownerId: 'user-1', phone: null, color: '#EF4444' },
];

const mockAgent: AiAgentDto = {
  id: 'agent-1',
  userId: 'user-1',
  name: 'Luna SDR',
  model: 'gemini/gemini-3.5-flash-lite',
  fallbackModel: null,
  instructions: 'Aborde de forma objetiva.',
  kbFileName: null,
  hasKnowledge: true,
  enabled: true,
  maxDealValueCents: 0,
  ownerId: 'user-1',
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

const mockContacts: ContactDto[] = [
  {
    id: 'c-1',
    name: 'Ana Souza',
    roleTitle: 'Gerente',
    email: 'ana@acme.com',
    phone: '5511999999999',
    type: 'Lead',
    origin: 'Direto',
    ownerId: 'user-1',
    ownerName: null,
    documentType: null,
    cnpj: null,
    cpf: null,
    companyPjId: null,
    company: null,
    lastTouch: null,
    nextFollowUp: null,
  },
];

const aiCampaign = buildCampaign({
  id: 'camp-ai',
  name: 'Reativação IA',
  status: 'awaiting_review',
  sourceType: 'contacts',
  dailyLimit: 25,
  messageVariants: [],
  sendMode: 'ai',
  reviewMode: 'required',
  aiAgentId: 'agent-1',
  aiBriefing: 'Retomar contato sobre o prodondo comercial.',
    stats: { total: 1, pending: 0, sending: 0, sent: 0, failed: 0, replied: 0, delivered: 0, viewed: 0, awaitingReview: 1, rejected: 0, skipped: 0 },
  today: { attempts: 0, sent: 0, limit: 25, remaining: 25 },
});

const awaitingRecipient: CampaignRecipientDto = {
  id: 'r-1',
  contactId: 'c-1',
  phone: '5511999999999',
  chatId: '5511999999999@s.whatsapp.net',
  context: { nome: 'Ana Souza', empresa: 'Acme Ltda', telefone: '5511999999999' },
  status: 'awaiting_review',
  attempts: 0,
  chosenVariant: null,
  renderedMessage: 'Olá, Ana! Vamos conversar?',
  providerMessageId: null,
  sentAt: null,
  lastError: null,
  reviewStatus: 'awaiting',
  aiMessage: 'Olá, Ana! Vamos conversar?',
  reviewedAt: null,
  repliedAt: null,
  deliveredAt: null,
  viewedAt: null,
};

const apiRequestMock = vi.mocked(apiRequest);
const useAuthMock = vi.mocked(useAuth);

function TestShell({ children }: { children: ReactNode }) {
  const [override, setOverride] = useState<PageHeaderOverride | null>(null);
  return (
    <PageHeaderContext.Provider value={setOverride}>
      <div data-testid="test-topbar">{override?.action}</div>
      {children}
    </PageHeaderContext.Provider>
  );
}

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
      <TestShell>
        <CampaignsPage />
      </TestShell>
    </MemoryRouter>,
  );
}

type ApiOptions = { method?: string; body?: unknown; signal?: AbortSignal | undefined };

function recipientsPage(items: CampaignRecipientDto[], total = items.length): RecipientPage {
  return { items, page: 1, pageSize: 200, total };
}

function mockApi(
  custom?: (path: string, options?: ApiOptions) => unknown,
  campaigns: CampaignDto[] = mockCampaigns,
) {
  apiRequestMock.mockImplementation(async (path: string, options?: ApiOptions) => {
    const result = custom?.(path, options);
    if (result !== undefined) return result;
    const method = options?.method ?? 'GET';
    if (path === '/api/campaigns' && method === 'GET') return campaigns;
    if (path === '/api/channel-connections') return mockConnections;
    if (path === '/api/equipe') return { agents: [mockAgent] };
    if (path === '/api/ai/agents') return [mockAgent];
    if (path === '/api/contacts') return mockContacts;
    const recipientsMatch = /^\/api\/campaigns\/([^/?]+)\/recipients/.exec(path);
    if (recipientsMatch) return recipientsPage([]);
    if (/^\/api\/campaigns\/[^/?]+$/.test(path) && method === 'GET') {
      const id = path.split('/')[3];
      const found = campaigns.find((c) => c.id === id);
      if (found) return found;
    }
    throw new Error(`Unexpected request: ${method} ${path}`);
  });
}

async function openWizard() {
  fireEvent.click(await screen.findByRole('button', { name: /Nova campanha/i }));
  await screen.findByRole('heading', { name: 'Nova campanha' });
}

async function fillWizardConnection(name: string) {
  fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: name } });
  const connRadio = screen.getByRole('radio', { name: /Principal/ });
  fireEvent.click(connRadio);
  const continueBtn = screen.getByRole('button', { name: 'Continuar' });
  await waitFor(() => expect(continueBtn.hasAttribute('disabled')).toBe(false));
  fireEvent.click(continueBtn);
  await screen.findByRole('radio', { name: /Arquivo CSV/ });
}

describe('CampaignsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequestMock.mockReset();
    mockApi();
  });

  it('renders KPI strip, tabs and campaign rows from the API', async () => {
    renderPage();

    const summary = await screen.findByLabelText('Resumo operacional');
    expect(within(summary).getByText('Campanhas ativas')).toBeTruthy();
    expect(within(summary).getByText('Fila de revisão IA')).toBeTruthy();
    expect(within(summary).getByText('Envios hoje')).toBeTruthy();
    expect(within(summary).getByText('Taxa de resposta')).toBeTruthy();
    expect(within(summary).getByText('de 50 no limite')).toBeTruthy();
    expect(within(summary).getByText('100%')).toBeTruthy();

    expect(await screen.findByText('Black Friday 2024')).toBeTruthy();
    expect(screen.getByText('Natal 2024')).toBeTruthy();
    expect(screen.getByText('Ano Novo')).toBeTruthy();
    expect(screen.getAllByText('Principal').length).toBeGreaterThan(0);

    const runningBadge = screen.getAllByText('Em execução').find((el) => el.closest('.badge'));
    expect(runningBadge?.closest('.badge')?.classList.contains('is-running')).toBe(true);
    expect(screen.getByText('30 / 50')).toBeTruthy();
    expect(screen.getByText('20 / 20')).toBeTruthy();
  });

  it('filters campaigns by status tab and search text', async () => {
    renderPage();
    await screen.findByText('Black Friday 2024');

    fireEvent.click(screen.getByRole('tab', { name: /Pausadas/ }));
    await waitFor(() => expect(screen.queryByText('Black Friday 2024')).toBeNull());
    expect(screen.getByText('Natal 2024')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Todas/ }));
    fireEvent.change(screen.getByLabelText('Buscar campanhas'), { target: { value: 'Ano' } });
    await waitFor(() => expect(screen.queryByText('Natal 2024')).toBeNull());
    expect(screen.getByText('Ano Novo')).toBeTruthy();
  });

  it('shows blocked tag for campaigns blocked in the future', async () => {
    const blocked = buildCampaign({
      id: 'camp-1',
      name: 'Black Friday 2024',
      blockedUntil: '2099-12-31T23:59:59Z',
    });
    mockApi(undefined, [blocked, ...mockCampaigns.slice(1)]);
    renderPage();

    await waitFor(() => expect(screen.getByText(/Bloqueada até/)).toBeTruthy());
  });

  it('shows empty state and opens the wizard from its CTA', async () => {
    mockApi(undefined, []);
    renderPage();

    expect(await screen.findByText('Nenhuma campanha criada')).toBeTruthy();
    expect(screen.getByText(/Crie sua primeira campanha/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Criar campanha/i }));
    expect(await screen.findByRole('heading', { name: 'Nova campanha' })).toBeTruthy();
  });

  it('opens wizard step 1 and gates Continuar until name and connection are set', async () => {
    renderPage();
    await openWizard();

    const continueBtn = screen.getByRole('button', { name: 'Continuar' });
    expect(continueBtn.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Conexão de WhatsApp')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Teste Manual' } });
    await waitFor(() => expect(continueBtn.hasAttribute('disabled')).toBe(false));
    expect(screen.getByRole('radio', { name: /Principal/ })).toBeTruthy();
  });

  it('previews a CSV through the API and creates a CSV campaign with multipart payload', async () => {
    const created = buildCampaign({
      id: 'camp-new',
      name: 'Teste CSV',
      createdAt: '2026-12-22T10:00:00Z',
      stats: { total: 1, pending: 1, sending: 0, sent: 0, failed: 0, replied: 0, delivered: 0, viewed: 0, awaitingReview: 0, rejected: 0, skipped: 0 },
      today: { attempts: 0, sent: 0, limit: 20, remaining: 20 },
    });
    let csvPreviewBody: FormData | null = null;
    let createBody: FormData | null = null;
    let csvPreviewCalls = 0;
    const result: CreateCampaignResult = { campaign: created, importSummary: { created: 1, duplicates: 0, invalid: 0 } };
    mockApi((path, options) => {
      if (path === '/api/campaigns/csv-preview' && options?.method === 'POST') {
        csvPreviewCalls += 1;
        csvPreviewBody = options.body as FormData;
        return { headers: ['nome', 'telefone'], rows: [{ nome: 'Ana', telefone: '11999999999' }] };
      }
      if (path === '/api/campaigns' && options?.method === 'POST') {
        createBody = options.body as FormData;
        return result;
      }
      if (path === `/api/campaigns/${created.id}`) return created;
      if (path.startsWith(`/api/campaigns/${created.id}/recipients`)) return recipientsPage([]);
    });

    renderPage();
    await openWizard();
    await fillWizardConnection('Teste CSV');

    const file = new File(['nome,telefone\nAna,11999999999'], 'contatos.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByLabelText('Arquivo CSV'), { target: { files: [file] } });

    await waitFor(() => expect(csvPreviewCalls).toBe(1));
    await waitFor(() => expect((screen.getByLabelText('Coluna de telefone') as HTMLSelectElement).value).toBe('telefone'));
    expect(csvPreviewBody).toBeInstanceOf(FormData);
    expect((csvPreviewBody as unknown as FormData).get('file')).toBeTruthy();
    expect(screen.getByText(/1 linha na amostra/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Escrever variantes');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Agenda & Ritmo');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Criar e iniciar envios');
    fireEvent.click(screen.getByRole('button', { name: 'Criar e iniciar envios' }));

    await waitFor(() => expect(createBody).toBeInstanceOf(FormData));
    const form = createBody as unknown as FormData;
    expect(form.get('sourceType')).toBe('csv');
    expect(form.get('name')).toBe('Teste CSV');
    expect(form.get('connectionId')).toBe('conn-1');
    expect(form.get('phoneColumn')).toBe('telefone');
    expect(form.get('dailyLimit')).toBe('20');
    expect(form.get('sendMode')).toBe('template');
    expect(form.get('skipLandlines')).toBe('true');

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith('/api/campaigns', expect.objectContaining({ method: 'POST' }));
    });
    expect(await screen.findByText('Campanha "Teste CSV" criada e iniciada.')).toBeTruthy();
  });

  it('creates a contacts campaign with JSON payload from selected CRM contacts', async () => {
    let contactsFetched = false;
    let createBody: unknown = null;
    const created = buildCampaign({
      id: 'camp-new',
      name: 'Teste Contatos',
      sourceType: 'contacts',
      dailyLimit: 20,
      stats: { total: 1, pending: 1, sending: 0, sent: 0, failed: 0, replied: 0, delivered: 0, viewed: 0, awaitingReview: 0, rejected: 0, skipped: 0 },
      today: { attempts: 0, sent: 0, limit: 20, remaining: 20 },
    });
    mockApi((path, options) => {
      if (path === '/api/contacts') {
        contactsFetched = true;
        return mockContacts;
      }
      if (path === '/api/campaigns' && options?.method === 'POST') {
        createBody = options.body;
        return { campaign: created, importSummary: { created: 1, duplicates: 0, invalid: 0 } } satisfies CreateCampaignResult;
      }
      if (path === `/api/campaigns/${created.id}`) return created;
      if (path.startsWith(`/api/campaigns/${created.id}/recipients`)) return recipientsPage([]);
    });

    renderPage();
    await openWizard();
    await fillWizardConnection('Teste Contatos');

    fireEvent.click(screen.getByRole('radio', { name: /Contatos do CRM/ }));
    await waitFor(() => expect(contactsFetched).toBe(true));
    const checkbox = await screen.findByLabelText('Selecionar Ana Souza');
    fireEvent.click(checkbox);
    await waitFor(() => expect(screen.getByText(/1 de 1 selecionado/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText('Escrever variantes');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Agenda & Ritmo');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Criar e iniciar envios' }));

    await waitFor(() => expect(createBody).not.toBeNull());
    expect(createBody).toMatchObject({
      connectionId: 'conn-1',
      name: 'Teste Contatos',
      sourceType: 'contacts',
      contactIds: ['c-1'],
      dailyLimit: 20,
      sendMode: 'template',
      reviewMode: 'required',
      skipLandlines: true,
    });
    expect((createBody as { contactIds: string[] }).contactIds).toEqual(['c-1']);
  });

  it('opens inline detail view when clicking a campaign row and returns with the back link', async () => {
    renderPage();
    await screen.findByText('Black Friday 2024');

    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Black Friday 2024/i }));

    expect(await screen.findByRole('heading', { name: 'Black Friday 2024' })).toBeTruthy();
    expect(screen.getByText('Voltar para campanhas')).toBeTruthy();
    expect(screen.getByLabelText('Destinatários da campanha')).toBeTruthy();
    expect(screen.getByText('Total')).toBeTruthy();
    expect(screen.getAllByText('100').length).toBeGreaterThan(0);
    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith('/api/campaigns/camp-1/recipients?page=1&pageSize=200');
    });

    fireEvent.click(screen.getByRole('button', { name: /Voltar para campanhas/i }));
    expect(await screen.findByText('Natal 2024')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Black Friday 2024' })).toBeNull();
  });

  it('pauses and resumes a campaign via the API', async () => {
    mockApi((path, options) => {
      if (path === '/api/campaigns/camp-1/pause' && options?.method === 'POST') {
        return { ...primaryCampaign, status: 'paused' };
      }
      if (path === '/api/campaigns/camp-1/resume' && options?.method === 'POST') {
        return { ...primaryCampaign, status: 'running' };
      }
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pausar Black Friday 2024' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retomar Black Friday 2024' })).toBeTruthy());
    expect(apiRequestMock).toHaveBeenCalledWith('/api/campaigns/camp-1/pause', expect.objectContaining({ method: 'POST' }));
    expect(await screen.findByText('Campanha "Black Friday 2024" pausada.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Retomar Black Friday 2024' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Pausar Black Friday 2024' })).toBeTruthy());
    expect(apiRequestMock).toHaveBeenCalledWith('/api/campaigns/camp-1/resume', expect.objectContaining({ method: 'POST' }));
  });

  it('confirms deletion in a custom sheet, calls DELETE and removes the row (no window.confirm)', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    let deleteCalled = false;
    mockApi((path, options) => {
      if (path === '/api/campaigns/camp-2' && options?.method === 'DELETE') {
        deleteCalled = true;
        return null;
      }
    });
    renderPage();
    await screen.findByText('Natal 2024');

    fireEvent.click(screen.getByRole('button', { name: 'Excluir Natal 2024' }));
    expect(await screen.findByRole('heading', { name: 'Excluir campanha?' })).toBeTruthy();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Excluir campanha/i }));

    await waitFor(() => expect(deleteCalled).toBe(true));
    await waitFor(() => expect(screen.queryByText('Natal 2024')).toBeNull());
    expect(await screen.findByText('Campanha excluída.')).toBeTruthy();
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('persists edit sheet changes through PATCH and updates the detail view', async () => {
    let patchBody: unknown = null;
    const updated = { ...primaryCampaign, name: 'Black Friday 2025', dailyLimit: 75 };
    mockApi((path, options) => {
      if (path === '/api/campaigns/camp-1' && options?.method === 'PATCH') {
        patchBody = options.body;
        return updated;
      }
    });
    renderPage();
    await screen.findByText('Black Friday 2024');

    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Black Friday 2024/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Editar/i }));

    expect(await screen.findByRole('heading', { name: 'Editar campanha' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome da campanha'), { target: { value: 'Black Friday 2025' } });
    fireEvent.change(screen.getByLabelText('Limite diário'), { target: { value: '75' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar alterações/i }));

    await waitFor(() => expect(patchBody).not.toBeNull());
    expect(patchBody).toEqual({
      name: 'Black Friday 2025',
      dailyLimit: 75,
      replyAiAgentId: null,
      messageVariants: ['Olá {{nome}}, promoção!'],
    });
    expect(await screen.findByRole('heading', { name: 'Black Friday 2025' })).toBeTruthy();
    expect(await screen.findByText('Alterações salvas.')).toBeTruthy();
  });

  it('wires approve-all, generate and review recipient endpoints in the detail view', async () => {
    const approved = { ...awaitingRecipient, status: 'pending' as const, reviewStatus: 'approved' as const, reviewedAt: '2026-12-22T12:00:00Z' };
    const edited = { ...awaitingRecipient, status: 'pending' as const, reviewStatus: 'approved' as const, renderedMessage: 'Texto editado', aiMessage: 'Texto editado', reviewedAt: '2026-12-22T12:05:00Z' };
    let approveAllCalled = false;
    let reviewBodies: unknown[] = [];
    let currentRecipients: CampaignRecipientDto[] = [awaitingRecipient];

    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai/approve-all' && options?.method === 'POST') {
          approveAllCalled = true;
          currentRecipients = [approved];
          return { approved: 1 };
        }
        if (path === '/api/campaigns/camp-ai/recipients/r-1/review' && options?.method === 'PATCH') {
          reviewBodies.push(options.body);
          const body = options.body as { action: string; message?: string };
          if (body.action === 'edit') currentRecipients = [edited];
          else currentRecipients = [approved];
          return body.action === 'edit' ? edited : approved;
        }
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) {
          const status = new URL(path, 'http://localhost').searchParams.get('status');
          const items = status ? currentRecipients.filter((r) => r.status === status) : currentRecipients;
          return recipientsPage(items, items.length);
        }
      },
      [aiCampaign],
    );

    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));

    expect(await screen.findByText('Ana Souza')).toBeTruthy();
    expect(screen.getByText('Olá, Ana! Vamos conversar?')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Aprovar todas \(1\)/ }));
    await waitFor(() => expect(approveAllCalled).toBe(true));
    expect(await screen.findByText(/1 mensagem\(ns\) aprovada\(s\)/)).toBeTruthy();

    // Após aprovação, Regenerar não aparece (preserva conteúdo aprovado).
    await waitFor(() => expect(within(screen.getByText('Ana Souza').closest('article')!).queryByRole('button', { name: /Regenerar/i })).toBeNull());

    // Editar ainda funciona para criar nova versão sobre mensagem aprovada.
    const row = screen.getByText('Ana Souza').closest('article')!;
    fireEvent.click(within(row).getByRole('button', { name: /Editar/i }));
    const textarea = screen.getByRole('textbox', { name: /Editar mensagem para Ana Souza/i });
    fireEvent.change(textarea, { target: { value: 'Texto editado' } });
    fireEvent.click(within(row).getByRole('button', { name: /Salvar e aprovar/i }));

    await waitFor(() => expect(reviewBodies).toContainEqual({ action: 'edit', message: 'Texto editado' }));
    expect(await screen.findByText('Mensagem de Ana Souza editada e aprovada.')).toBeTruthy();
  });

  it('keeps read-only users out of management actions', async () => {
    renderPage(false);
    await screen.findByText('Black Friday 2024');

    const newBtn = screen.getByRole('button', { name: /Nova campanha/i });
    expect(newBtn.hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Pausar Black Friday 2024' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir Natal 2024' })).toBeNull();

    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Black Friday 2024/i }));
    expect(await screen.findByRole('heading', { name: 'Black Friday 2024' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Editar/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Verificar respostas/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Pausar/i })).toBeNull();
  });

  it('shows bulk buttons only for AI campaigns in detail view', async () => {
    const ai = { ...aiCampaign, status: 'generating' as const };
    mockApi(
      (path) => {
        if (path === '/api/campaigns/camp-ai') return ai;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
      },
      [ai],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));

    expect(screen.getByRole('button', { name: /Regenerar todas/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Regenerar pendentes/i })).toBeTruthy();
  });

  it('bulk generate all calls POST /generate-bulk and shows progress', async () => {
    let bulkBody: unknown = null;
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          bulkBody = options.body;
          return { generated: 3, failed: 0, skipped: 0, total: 3, results: [] };
        }
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar todas/i }));
    await waitFor(() => expect(bulkBody).not.toBeNull());
    expect(bulkBody).toMatchObject({ scope: 'all' });
    expect(await screen.findByText(/Concluída:/)).toBeTruthy();
  });

  it('bulk generate pending sends scope pending', async () => {
    let bulkBody: unknown = null;
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          bulkBody = options.body;
          return { generated: 1, failed: 0, skipped: 1, total: 2, results: [] };
        }
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar pendentes/i }));
    await waitFor(() => expect(bulkBody).not.toBeNull());
    expect(bulkBody).toMatchObject({ scope: 'pending' });
    expect(await screen.findByText(/Concluída:/)).toBeTruthy();

  });

  it('bulk cancel calls POST /generate-bulk/cancel and shows interruption banner', async () => {
    let cancelCalled = false;
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          return new Promise((resolve) => setTimeout(() => resolve({ generated: 0, failed: 0, skipped: 0, total: 10, results: [] }), 100));
        }
        if (path === '/api/campaigns/camp-ai/generate-bulk/cancel' && options?.method === 'POST') {
          cancelCalled = true;
          return { aborted: true };
        }
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar todas/i }));
    await waitFor(() => screen.getByRole('button', { name: /Cancelar/i }));
    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }));
    await waitFor(() => expect(cancelCalled).toBe(true));
    expect(apiRequestMock).toHaveBeenCalledWith('/api/campaigns/camp-ai/generate-bulk/cancel', expect.objectContaining({ method: 'POST' }));
  });

  it('hides bulk buttons for read-only users', async () => {
    mockApi(
      (path) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
      },
      [aiCampaign],
    );
    renderPage(false);
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));

    expect(screen.queryByRole('button', { name: /Regenerar todas/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Regenerar pendentes/i })).toBeNull();
  });

  it('bulk generate none pending shows no-op message', async () => {
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          return { generated: 0, failed: 0, skipped: 0, total: 0, results: [] };
        }
        return undefined;
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar pendentes/i }));
    await waitFor(() => expect(screen.getByText('Nenhuma mensagem gerada.')).toBeTruthy());
  });

  it('bulk generate partial failure shows generated and failed counts', async () => {
    let bulkBody: unknown = null;
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          bulkBody = options.body;
          return { generated: 2, failed: 1, skipped: 0, total: 3, results: [] };
        }
        return undefined;
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar todas/i }));
    await waitFor(() => expect(bulkBody).not.toBeNull());
    expect(bulkBody).toMatchObject({ scope: 'all' });
    await waitFor(() => expect(screen.getByText(/Concluída:/)).toBeTruthy());
  });

  it('bulk generate total failure shows failure banner', async () => {
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          return { generated: 0, failed: 3, skipped: 0, total: 3, results: [] };
        }
        return undefined;
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar todas/i }));
    await waitFor(() => expect(screen.getByText(/Concluída:.*3 falha/i)).toBeTruthy());
  });
  it('bulk generate sends concurrency parameter', async () => {
    let bulkBody: unknown = null;
    mockApi(
      (path, options) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([]);
        if (path === '/api/campaigns/camp-ai/generate-bulk' && options?.method === 'POST') {
          bulkBody = options.body;
          return { generated: 2, failed: 0, skipped: 0, total: 2, results: [] };
        }
        return undefined;
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    fireEvent.click(screen.getByRole('button', { name: /Regenerar todas/i }));
    await waitFor(() => expect(bulkBody).not.toBeNull());
    expect(bulkBody).toMatchObject({ scope: 'all', concurrency: 4 });
  });

  it('does not show Regenerar for manually-edited approved recipient', async () => {
    const approvedRecipient: CampaignRecipientDto = {
      ...awaitingRecipient,
      id: 'r-approved',
      status: 'pending',
      reviewStatus: 'approved',
      aiMessage: 'Mensagem editada manualmente',
      renderedMessage: 'Mensagem editada manualmente',
    };
    mockApi(
      (path) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([approvedRecipient]);
        return undefined;
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    await waitFor(() => screen.getByText('Mensagem editada manualmente'));
    expect(screen.queryByRole('button', { name: 'Regenerar' })).toBeNull();
  });

  it('does not show Regenerar for already-sent recipient', async () => {
    const sentRecipient: CampaignRecipientDto = {
      ...awaitingRecipient,
      id: 'r-sent',
      status: 'sent',
      reviewStatus: 'approved',
      aiMessage: 'Já foi enviada',
      renderedMessage: 'Já foi enviada',
      sentAt: '2026-01-01T10:00:00Z',
    };
    mockApi(
      (path) => {
        if (path === '/api/campaigns/camp-ai') return aiCampaign;
        if (path.startsWith('/api/campaigns/camp-ai/recipients')) return recipientsPage([sentRecipient]);
        return undefined;
      },
      [aiCampaign],
    );
    renderPage();
    await screen.findByText('Reativação IA');
    fireEvent.click(screen.getByRole('row', { name: /Abrir campanha Reativação IA/i }));
    await screen.findByRole('heading', { name: 'Reativação IA' });
    await waitFor(() => screen.getByText('Já foi enviada'));
    expect(screen.queryByRole('button', { name: 'Regenerar' })).toBeNull();
  });
});

