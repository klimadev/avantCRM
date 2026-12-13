import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InviteDto, PlatformTenantDto } from '@avantcrm/contracts';
import { InvitesTab } from './InvitesTab';
import { TenantsTab } from './TenantsTab';

const { requests } = vi.hoisted(() => ({ requests: vi.fn(async (): Promise<unknown> => []) }));
vi.mock('../../lib/api', () => ({
  apiRequest: requests,
  errorMessage: (error: unknown) => error instanceof Error ? error.message : 'Erro',
}));

const invite: InviteDto = {
  id: 'inv-1', kind: 'COMPANY', token: 'tok-1', email: 'empresa@example.com',
  roleName: null, teamName: null, plan: 'Starter', maxUsers: 5, maxDeals: 50,
  maxFunnels: 2, trialDays: 14, expiresAt: '2099-01-01T00:00:00.000Z', acceptedAt: null,
  createdAt: '2026-12-01T00:00:00.000Z', status: 'ATIVO',
};

const tenant: PlatformTenantDto = {
  id: 'tenant-90', name: 'OLJ CESTAS', documentType: 'CNPJ', cnpj: '00.000.000/0001-00', cpf: null,
  ownerName: 'Responsável', plan: '90', mrrCents: 0, status: 'TRIAL', trialDays: 30,
  usersUsed: 1, maxUsers: 5, dealsUsed: 0, maxDeals: 1, funnelsUsed: 1, maxFunnels: 5,
  apiCallsToday: 0, maxApiCalls: 50000, modules: { financeiro: true, equipe: true, exportCsv: true },
  createdAt: '2026-12-08T14:14:40.751Z',
};

afterEach(() => { cleanup(); requests.mockClear(); });

describe('select de plano no Console SaaS', () => {
  it('convite: plano é select do enum, sem texto livre', async () => {
    requests.mockResolvedValueOnce([invite]);
    render(<InvitesTab />);
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar convite' }));

    const planSelect = screen.getByDisplayValue<HTMLSelectElement>('Selecione um plano');
    expect(planSelect.tagName).toBe('SELECT');
    expect([...planSelect.options].map((option) => option.value)).toEqual(['', 'Starter', 'Enterprise']);
    expect(screen.queryByDisplayValue('90')).toBeNull();
  });

  it('tenant com plano legado mostra o valor atual e as opções do enum, sem aceitar salvar inválido', async () => {
    requests.mockResolvedValueOnce([tenant]);
    render(<TenantsTab onImpersonate={async () => undefined} impersonationTarget={null} activeTenantId={null} onOpenInvites={() => undefined} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const planSelect = screen.getByDisplayValue<HTMLSelectElement>('90');
    expect(planSelect.tagName).toBe('SELECT');
    expect([...planSelect.options].map((option) => option.value)).toEqual(['90', 'Starter', 'Enterprise']);
    expect(screen.getByText(/Plano atual fora dos planos válidos/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByText('Selecione um plano válido para salvar.')).toBeTruthy();
    expect(requests).toHaveBeenCalledTimes(1);
  });
});
