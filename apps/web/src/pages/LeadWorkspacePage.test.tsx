// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ContactDto, ContactSignalDto, ContactEnrichmentDto, ContactProfileDto,
  ContactCampaignRecipientDto, CompanyDto, ContactWorkspaceDto,
  DealDto,
} from '@avantcrm/contracts';
import { LeadWorkspacePage } from './LeadWorkspacePage';

vi.mock('../lib/api', () => ({
  apiRequest: vi.fn(),
  apiUrl: (path: string) => path,
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
}));

import { apiRequest } from '../lib/api';

vi.mock('../components/shell/page-header-context', () => ({
  PageHeaderContext: { Provider: ({ children }: { children: React.ReactNode }) => children },
  usePageHeader: () => undefined,
}));

const apiRequestMock = vi.mocked(apiRequest);

function contact(overrides: Partial<ContactDto> = {}): ContactDto {
  return {
    id: 'contact-1',
    name: 'Ana Souza',
    roleTitle: 'Gerente Comercial',
    email: 'ana@empresa.com.br',
    phone: '(11) 99999-0000',
    type: 'Cliente',
    origin: 'Direto',
    ownerId: 'user-owner',
    ownerName: 'João Silva',
    documentType: 'CPF',
    cnpj: null,
    cpf: '11222333444',
    companyPjId: null,
    company: null,
    lastTouch: null,
    nextFollowUp: null,
    ...overrides,
  };
}

const company: CompanyDto = {
  id: 'company-1', razao: 'Empresa Base Ltda', documentType: 'CNPJ',
  cnpj: '11222333000144', cpf: null, segment: 'Tecnologia',
};

const deal: DealDto = {
  id: 'deal-1', title: 'Negócio A', valueCents: 500000, status: 'OPEN',
  contactId: 'contact-1', stageName: 'Proposta',
} as unknown as DealDto;

function recipient(overrides: Partial<ContactCampaignRecipientDto> = {}): ContactCampaignRecipientDto {
  return {
    campaignId: 'campaign-1',
    campaignName: 'Campanha de Lançamento',
    status: 'sent',
    reviewStatus: 'none',
    sentAt: '2026-12-01T10:00:00Z',
    deliveredAt: '2026-12-01T10:01:00Z',
    viewedAt: '2026-12-01T10:02:00Z',
    repliedAt: null,
    lastError: null,
    ...overrides,
  };
}

function signal(overrides: Partial<ContactSignalDto> = {}): ContactSignalDto {
  return {
    key: 'signal-1',
    label: 'Respondeu mensagem',
    value: 'Alto interesse',
    kind: 'positive',
    ...overrides,
  };
}

function enrichmentItem(overrides: Partial<ContactEnrichmentDto> = {}): ContactEnrichmentDto {
  return {
    source: 'LinkedIn',
    field: 'cargo',
    value: 'Gerente',
    state: 'available',
    ...overrides,
  };
}

function profile(overrides: Partial<ContactProfileDto> = {}): ContactProfileDto {
  return {
    contact: contact(),
    deals: [],
    totalCents: 0,
    ...overrides,
  };
}

function workspace(overrides: Partial<ContactWorkspaceDto> = {}): ContactWorkspaceDto {
  return {
    contact: contact(),
    profile: profile(),
    recipients: [],
    events: [],
    signals: [],
    enrichment: [],
    associatedContacts: [],
    ...overrides,
  } as ContactWorkspaceDto;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/leads/contact-1']}>
      <Routes>
        <Route path="/leads/:contactId" element={<LeadWorkspacePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

function textPresent(text: string | RegExp) {
  return waitFor(() => expect(screen.getAllByText(text).length).toBeGreaterThan(0));
}

function expectAnaLoaded() {
  return textPresent('Ana Souza');
}

function clickTab(label: string) {
  const btn = screen.getAllByText(label)[0]!;
  fireEvent.click(btn);
}

describe('LeadWorkspacePage', () => {
  it('render lead completo com todos os dados', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ company }),
      profile: profile({
        deals: [deal],
        totalCents: 500000,
      }),
      recipients: [
        recipient(),
        recipient({ campaignName: 'Campanha de Lançamento', sentAt: '2026-12-02T10:00:00Z' }),
      ],
      signals: [
        signal(),
        signal({ key: 'signal-2', kind: 'negative', label: 'Não respondeu', value: 'Baixo interesse' }),
      ],
      enrichment: [
        enrichmentItem(),
        enrichmentItem({ source: 'Clearbit', field: 'telefone', value: '(11) 99999-0000', state: 'available' }),
      ],
      associatedContacts: [contact({ id: 'contact-2', name: 'Bruno Costa', email: 'bruno@empresa.com.br' })],
    }));

    renderPage();
    await expectAnaLoaded();

    // Perfilamento (default tab) - company visible here
    await textPresent('Gerente Comercial');
    await textPresent('Empresa Base Ltda');

    // Atividade - campaigns
    clickTab('Atividade');
    await textPresent(/Lançamento/);

    // Sinais
    clickTab('Sinais');
    await textPresent('Alto interesse');
    await textPresent('Baixo interesse');

    // Enriquecimento
    clickTab('Enriquecimento');
    await textPresent('LinkedIn');
    await textPresent('Clearbit');

    // Bruno Costa is in Empresa section (associated contacts)
    clickTab('Empresa');
    await textPresent('Bruno Costa');

    // 7 section tabs
    await textPresent('Perfilamento');
    await textPresent('Empresa');
    await textPresent('Atividade');
    await textPresent('Sinais');
    await textPresent('Enriquecimento');
    await textPresent('Notas');
    await textPresent('Detalhes');
  });

  it('render lead sem empresa', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ company: null, companyPjId: null }),
    }));

    renderPage();

    await waitFor(() => expect(apiRequestMock).toHaveBeenCalled());
    await expectAnaLoaded();
    await textPresent(/não possui empresa associada/);
  });

  it('render lead sem atividade (timeline vazio)', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ lastTouch: null }),
      recipients: [],
      events: [],
    }));

    renderPage();

    await waitFor(() => expect(apiRequestMock).toHaveBeenCalled());
    await expectAnaLoaded();

    clickTab('Atividade');

    await textPresent(/Sem atividade registrada/);
  });

  it('render workspace em estado de loading', () => {
    apiRequestMock.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText(/carregando/i)).toBeTruthy();
  });

  it('render workspace em estado de erro', async () => {
    apiRequestMock.mockRejectedValue(new Error('Falha ao carregar'));
    renderPage();
    await textPresent(/Não foi possível carregar/);
  });

  it('navega entre seções por clique nas abas', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ company }),
      signals: [signal()],
      enrichment: [enrichmentItem()],
    }));

    renderPage();

    await waitFor(() => expect(apiRequestMock).toHaveBeenCalled());
    await expectAnaLoaded();
    await textPresent('Empresa Base Ltda');

    clickTab('Sinais');
    await textPresent('Alto interesse');

    clickTab('Enriquecimento');
    await textPresent('LinkedIn');

    clickTab('Detalhes');
    await expectAnaLoaded();
  });
  it('render lead sem foto (avatar por iniciais)', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ name: 'Maria Oliveira' }),
    }));

    renderPage();
    await textPresent('Maria Oliveira');
    // Avatar deve mostrar iniciais "MO"
    await textPresent('MO');
  });

  it('render lead com várias campanhas', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ company }),
      recipients: [
        recipient({ campaignName: 'Campanha A', status: 'sent', sentAt: '2026-12-01T10:00:00Z' }),
        recipient({ campaignName: 'Campanha B', status: 'delivered', deliveredAt: '2026-12-02T11:00:00Z' }),
        recipient({ campaignName: 'Campanha C', status: 'viewed', viewedAt: '2026-12-03T12:00:00Z' }),
        recipient({ campaignName: 'Campanha D', status: 'replied', repliedAt: '2026-12-04T13:00:00Z' }),
      ],
    }));

    renderPage();
    await expectAnaLoaded();

    clickTab('Atividade');
    await textPresent(/Campanha A/);
    await textPresent(/Campanha B/);
    await textPresent(/Campanha C/);
    await textPresent(/Campanha D/);
  });

  it('render lead com histórico extenso (timeline com vários itens)', async () => {
    const manyEvents = Array.from({ length: 10 }, (_, i) => ({
      id: `event-${i}`,
      campaignId: `camp-${i}`,
      campaignName: `Campanha ${i + 1}`,
      event: 'sent' as const,
      source: 'worker' as const,
      occurredAt: `2026-12-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
    }));

    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({ company }),
      events: manyEvents,
      recipients: manyEvents.map((e) => recipient({
        campaignId: e.campaignId,
        campaignName: e.campaignName,
        status: 'sent' as const,
        sentAt: e.occurredAt,
      })),
    }));

    renderPage();
    await expectAnaLoaded();

    clickTab('Atividade');
    await textPresent(/Campanha 1/);
    await textPresent(/Campanha 10/);
  });

  it('render lead incompleto (dados mínimos)', async () => {
    apiRequestMock.mockResolvedValue(workspace({
      contact: contact({
        name: 'Contato Mínimo',
        roleTitle: '',
        email: '',
        phone: '',
        origin: 'Direto',
        ownerName: null,
        documentType: null,
        cnpj: null,
        cpf: null,
        companyPjId: null,
        company: null,
        lastTouch: null,
        nextFollowUp: null,
      }),
      profile: profile({ deals: [], totalCents: 0 }),
      recipients: [],
      events: [],
      signals: [],
      enrichment: [],
      associatedContacts: [],
    }));

    renderPage();
    await textPresent('Contato Mínimo');
    await textPresent(/não possui empresa associada/);
  });
});
