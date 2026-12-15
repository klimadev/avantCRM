// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContactDto } from '@avantcrm/contracts';
import { ContactsPage } from './ContactsPage';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../lib/api', () => ({
  apiRequest: apiRequestMock,
  apiUrl: (path: string) => path,
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
}));

vi.mock('../auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 'user-owner', tenantId: 'tenant-1', email: 'dono@test.com', name: 'Dono Teste', initials: 'DT', color: '#111111',
      isSuperAdmin: false, impersonatedTenantId: null, homeTenantId: 'tenant-1', teamId: 'team-1',
      role: { id: 'role-1', name: 'Dono', level: 4, dataScope: 'ALL', permissions: ['vendas.create', 'vendas.archive'] },
    },
    loading: false, error: null, needsSetup: false,
    login: async () => undefined, logout: async () => undefined, setup: async () => undefined, retry: () => undefined,
  }),
}));

function contact(overrides: Partial<ContactDto>): ContactDto {
  return {
    id: 'contact-1',
    name: 'Ana Souza',
    roleTitle: 'Gerente',
    email: 'ana@empresa.com.br',
    phone: '(11) 99999-0000',
    type: 'Cliente',
    ownerId: 'user-owner',
    ownerName: null,
    documentType: null,
    cnpj: null,
    cpf: null,
    companyPjId: null,
    company: null,
    ...overrides,
  };
}

afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

function mockData(contacts: ContactDto[]) {
  apiRequestMock.mockImplementation(async (path: string) => {
    if (path === '/api/contacts') return contacts;
    if (path === '/api/companies') return [];
    if (path === '/api/equipe') return { teams: [], members: [], load: null, roles: [] };
    if (path.startsWith('/api/contacts/')) return { contact: contacts[0], deals: [], totalCents: 0 };
    return [];
  });
}

describe('ContactsPage Noite (dados reais)', () => {
  it('mostra o nome real do responsável quando ownerName existe', async () => {
    mockData([contact({ ownerName: 'Beatriz Lima' })]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    expect(await screen.findByText('Beatriz Lima')).toBeTruthy();
  });

  it('cai para Sem responsável quando não há dono', async () => {
    mockData([contact({ ownerName: null })]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    expect((await screen.findAllByText('Sem responsável')).length).toBeGreaterThan(0);
  });

  it('busca por documento sem máscara encontra o contato', async () => {
    mockData([contact({ documentType: 'CPF', cpf: '11144477735' })]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    const input = await screen.findByPlaceholderText(/telefone, e-mail ou CPF\/CNPJ/);
    fireEvent.change(input, { target: { value: '11144477735' } });
    expect(screen.getByText('Ana Souza')).toBeTruthy();
  });
});
