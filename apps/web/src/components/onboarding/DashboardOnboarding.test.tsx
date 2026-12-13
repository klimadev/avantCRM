// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { OnboardingProgressDto, UserDto } from '@avantcrm/contracts';
import { DashboardOnboarding } from './DashboardOnboarding';

const progress = (overrides: Partial<OnboardingProgressDto> = {}): OnboardingProgressDto => ({
  hasFunnel: false,
  hasContact: false,
  hasDeal: false,
  hasDealMoved: false,
  teamInvited: false,
  whatsappConnected: false,
  hasCampaign: false,
  hasInboxReply: false,
  ...overrides,
});

const ownerUser: UserDto = {
  id: 'user-owner',
  tenantId: 'tenant-1',
  homeTenantId: 'tenant-1',
  impersonatedTenantId: null,
  teamId: 'team-1',
  email: 'limawebvision@gmail.com',
  name: 'Dona da conta',
  initials: 'DC',
  color: '#16181B',
  isSuperAdmin: false,
  role: {
    id: 'role-owner',
    name: 'Dono',
    level: 4,
    dataScope: 'ALL',
    permissions: [
      'vendas.create',
      'vendas.funnels',
      'campaigns.view',
      'campaigns.manage',
      'equipe.view',
      'equipe.manage',
    ],
  },
};

const memberUser: UserDto = {
  ...ownerUser,
  id: 'user-member',
  email: 'vendedor@tenant.com.br',
  role: {
    id: 'role-seller',
    name: 'Vendedor / SDR',
    level: 1,
    dataScope: 'OWN',
    permissions: ['vendas.create', 'tarefas.self', 'campaigns.view'],
  },
};

function renderOnboarding(progressDto: OnboardingProgressDto, user: UserDto = ownerUser) {
  return render(
    <MemoryRouter>
      <DashboardOnboarding progress={progressDto} user={user} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => cleanup());

describe('DashboardOnboarding', () => {
  it('(a) conta zerada: passo 1 em destaque, CTA único, 0 de 5 do núcleo', () => {
    renderOnboarding(progress());

    expect(screen.getByText('Comece por aqui')).toBeTruthy();
    expect(screen.getByText('0 de 5 do caminho principal')).toBeTruthy();
    expect(screen.getByTestId('onboarding-next:funnel')).toBeTruthy();
    expect(screen.getByTestId('onboarding-cta:funnel').getAttribute('href')).toBe('/funnel?configure=true');
    expect(screen.queryAllByTestId(/onboarding-cta:/)).toHaveLength(1);
  });

  it('(b) conta parcial (funil e contato feitos): próximo passo é o negócio, completos com check', () => {
    renderOnboarding(progress({ hasFunnel: true, hasContact: true }), ownerUser);

    expect(screen.getByText('Continue configurando')).toBeTruthy();
    expect(screen.getByText('2 de 5 do caminho principal')).toBeTruthy();
    expect(screen.getByTestId('onboarding-next:deal')).toBeTruthy();
    expect(screen.getByTestId('onboarding-cta:deal').getAttribute('href')).toBe('/funnel?create=true');

    fireEvent.click(screen.getByTestId('onboarding-toggle'));
    expect(screen.getByTestId('onboarding-item:funnel').className).toContain('is-done');
    expect(screen.getByTestId('onboarding-item:contact').className).toContain('is-done');
    expect(screen.getByTestId('onboarding-checkbox:funnel').innerHTML).toContain('svg');
  });

  it('(c) conta veterana completa: card ausente (sem troféu decorativo)', () => {
    const { container } = renderOnboarding(progress({
      hasFunnel: true,
      hasContact: true,
      hasDeal: true,
      hasDealMoved: true,
      teamInvited: true,
      whatsappConnected: true,
      hasCampaign: true,
      hasInboxReply: true,
    }));

    expect(container.querySelector('[data-testid="dashboard-onboarding"]')).toBeNull();
  });

  it('(d) MEMBER sem permissão de convite/funil: passos proibidos omitidos e nenhum CTA morto', () => {
    renderOnboarding(progress({ hasContact: true, hasFunnel: true }), memberUser);

    expect(screen.getByText('1 de 3 do caminho principal')).toBeTruthy();
    expect(screen.getByTestId('onboarding-next:deal')).toBeTruthy();
    expect(screen.queryByText('Convide a equipe')).toBeNull();
    expect(screen.queryByText('Crie o primeiro funil')).toBeNull();
    expect(screen.queryByText('Conecte um WhatsApp')).toBeNull();

    const cta = screen.getByTestId('onboarding-cta:deal');
    expect(cta.getAttribute('href')).toBe('/funnel?create=true');
  });

  it('(e) WhatsApp sem conexão: dependentes visíveis com motivo, sem CTA; núcleo completo expõe expansão', () => {
    renderOnboarding(progress({
      hasFunnel: true,
      hasContact: true,
      hasDeal: true,
      hasDealMoved: true,
      teamInvited: true,
      whatsappConnected: false,
      hasCampaign: false,
      hasInboxReply: false,
    }));

    // Núcleo completo → próximo passo é a expansão; título segue "Continue"
    // (não volta a "Comece" nem some: ainda há o que expandir).
    expect(screen.getByTestId('onboarding-next:whatsapp')).toBeTruthy();
    expect(screen.getByText('5 de 5 do caminho principal')).toBeTruthy();
    expect(screen.getByText(/quando quiser expandir/)).toBeTruthy();

    fireEvent.click(screen.getByTestId('onboarding-toggle'));
    const campaignItem = screen.getByTestId('onboarding-item:campaign');
    expect(campaignItem.textContent).toContain('conecte um WhatsApp primeiro');
    expect(screen.queryByTestId('onboarding-action:campaign')).toBeNull();
    expect(screen.queryByTestId('onboarding-action:inbox')).toBeNull();
  });

  it('(f) dispensar oculta e persiste por usuário (chave com userId)', () => {
    const first = renderOnboarding(progress(), ownerUser);
    fireEvent.click(screen.getByTestId('onboarding-dismiss'));
    expect(first.container.querySelector('[data-testid="dashboard-onboarding"]')).toBeNull();
    expect(localStorage.getItem('avantcrm:onboarding:user-owner')).toContain('dismissed');

    cleanup();
    const second = renderOnboarding(progress(), ownerUser);
    expect(second.container.querySelector('[data-testid="dashboard-onboarding"]')).toBeNull();

    cleanup();
    renderOnboarding(progress(), memberUser);
    expect(screen.getByTestId('dashboard-onboarding')).toBeTruthy();
  });

  it('loading: skeleton do tamanho do card, sem título nem CTA', () => {
    render(
      <MemoryRouter>
        <DashboardOnboarding progress={null} user={ownerUser} loading />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('dashboard-onboarding-skeleton')).toBeTruthy();
    expect(screen.queryByText('Comece por aqui')).toBeNull();
  });

  it('erro da fonte de progresso (progress null): card some em silêncio', () => {
    const { container } = render(
      <MemoryRouter>
        <DashboardOnboarding progress={null} user={ownerUser} />
      </MemoryRouter>,
    );

    expect(container.querySelector('[data-testid="dashboard-onboarding"]')).toBeNull();
  });
});
