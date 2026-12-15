// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CompanyDto, ContactDto, ProductDto } from '@avantcrm/contracts';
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
    origin: 'Direto',
    ownerId: 'user-owner',
    ownerName: null,
    documentType: null,
    cnpj: null,
    cpf: null,
    companyPjId: null,
    company: null,
    lastTouch: null,
    nextFollowUp: null,
    ...overrides,
  };
}

afterEach(() => { cleanup(); apiRequestMock.mockReset(); });

const company: CompanyDto = {
  id: 'company-1', razao: 'Empresa Base E2E Ltda', documentType: 'CNPJ',
  cnpj: '11222333000144', cpf: null, segment: 'Tecnologia',
};
const product: ProductDto = { id: 'product-1', name: 'Produto E2E', priceCents: 123450, active: true };

function mockData(contacts: ContactDto[], opts?: { companies?: CompanyDto[]; products?: ProductDto[]; deals?: unknown[] }) {
  apiRequestMock.mockImplementation(async (path: string) => {
    if (path === '/api/contacts') return contacts;
    if (path === '/api/companies') return opts?.companies ?? [];
    if (path === '/api/deals') return opts?.deals ?? [];
    if (path === '/api/funnels') return [];
    if (path === '/api/products') return opts?.products ?? [];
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

  it('abre via ?secao=empresas e lista a empresa real (sem abas de seção na página)', async () => {
    mockData([contact({ companyPjId: 'company-1', company })], { companies: [company] });
    render(<MemoryRouter initialEntries={['/contacts?secao=empresas']}><ContactsPage /></MemoryRouter>);
    expect(await screen.findByText(/Empresa Base E2E Ltda/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /contato de Empresa Base E2E/ })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Empresas/ })).toBeNull();
  });

  it('abre via ?secao=produtos e lista o produto real', async () => {
    mockData([contact({})], { products: [product] });
    render(<MemoryRouter initialEntries={['/contacts?secao=produtos']}><ContactsPage /></MemoryRouter>);
    expect(await screen.findByText('Produto E2E')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Produtos/ })).toBeNull();
  });

  it('empty de filtro usa o formato do protótipo (.empty) sem link para /base', async () => {
    mockData([contact({})]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    const input = await screen.findByPlaceholderText(/telefone, e-mail ou CPF/);
    fireEvent.change(input, { target: { value: 'zzz-sem-resultado' } });
    expect(await screen.findByText('Nenhum contato nesta view ainda.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /cadastro base/i })).toBeNull();
  });

  it('empty de empresas vazio orienta PJ/PF sem exigir empresa', async () => {
    mockData([contact({})], { companies: [] });
    render(<MemoryRouter initialEntries={['/contacts?secao=empresas']}><ContactsPage /></MemoryRouter>);
    expect(await screen.findByText('Nenhuma empresa cadastrada')).toBeTruthy();
    expect(screen.getByText(/Pessoas físicas sem empresa/)).toBeTruthy();
  });

  it('busca por documento sem máscara encontra o contato', async () => {
    mockData([contact({ documentType: 'CPF', cpf: '11144477735' })]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    const input = await screen.findByPlaceholderText(/telefone, e-mail ou CPF/);
    fireEvent.change(input, { target: { value: '11144477735' } });
    expect(screen.getByText('Ana Souza')).toBeTruthy();
  });

  it('criar com telefone longo mostra erro pt-BR por campo sem chamar o servidor', async () => {
    mockData([contact({})]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Novo contato/ }));
    fireEvent.change(screen.getByPlaceholderText(/Nome completo/), { target: { value: 'Teste' } });
    fireEvent.change(screen.getByPlaceholderText(/Cargo \/ função/), { target: { value: 'Teste' } });
    fireEvent.change(screen.getByPlaceholderText(/nome@empresa\.com\.br/), { target: { value: 'teste@teste.com' } });
    fireEvent.change(screen.getByPlaceholderText(/90000-0000/), { target: { value: '1'.repeat(24) } });
    const callsBefore = apiRequestMock.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: /^Salvar contato$/ }));
    expect((await screen.findAllByText(/Telefone muito longo/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Too big/)).toBeNull();
    const createCalls = apiRequestMock.mock.calls.slice(callsBefore).filter((c) => String(c[0]).includes('/api/contacts'));
    expect(createCalls).toHaveLength(0);
  });

  it('views do protótipo com contagens reais (Todos/Meus/Quentes/Sem retorno há 7d)', async () => {
    const stale = contact({ id: 'contact-2', name: 'Bruno Prado', type: 'Lead', origin: 'Indicação', lastTouch: { at: new Date(Date.now() - 9 * 86_400_000).toISOString(), channel: 'Ligação', summary: 'Ligou' } });
    mockData([contact({}), stale]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    expect(await screen.findByRole('tab', { name: /Todos/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Meus contatos/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Quentes/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Sem retorno há 7d/ })).toBeTruthy();
    // Rodada 15: '+ view' fake removido de vez (rodada 2) — views nascem dos filtros.
    expect(screen.queryByText('+ view')).toBeNull();
  });
});
