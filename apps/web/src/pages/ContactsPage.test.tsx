// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContactDto } from '@avantcrm/contracts';
import { ContactsPage } from './ContactsPage';

const { apiRequestMock } = vi.hoisted(() => ({ apiRequestMock: vi.fn() }));

vi.mock('../lib/api', () => ({
  apiRequest: apiRequestMock,
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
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

afterEach(() => cleanup());

describe('ContactsPage Responsável', () => {
  it('mostra o nome real do responsável quando ownerName existe', async () => {
    apiRequestMock.mockResolvedValue([contact({ ownerName: 'Beatriz Lima' })]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    expect(await screen.findByText('Beatriz Lima')).toBeTruthy();
  });

  it('cai para o rótulo genérico Responsável quando não há dono', async () => {
    apiRequestMock.mockResolvedValue([contact({ ownerName: null })]);
    render(<MemoryRouter><ContactsPage /></MemoryRouter>);
    expect((await screen.findAllByText('Responsável')).length).toBeGreaterThan(0);
  });
});
