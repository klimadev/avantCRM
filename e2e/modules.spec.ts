import { expect, test, type Page } from '@playwright/test';
import type {
  DealDto,
  EquipeOverviewDto,
  FinanceSummaryDto,
  FunnelConfigDto,
  InviteDto,
  PlatformFinanceDto,
  PlatformTenantDto,
  ProductDto,
  TaskDto,
  TeamDto,
  UserDto,
} from '../packages/contracts/src';
import { dismissReleaseAnnouncement } from './helpers';

const password = 'avant2026';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await dismissReleaseAnnouncement(page);
}

test('módulos completos operam com dados reais, onboarding e console SaaS', async ({ page }) => {
  await login(page, 'carla@avant.com.br');
  const carlaCookies = await page.context().cookies();
  const today = await page.evaluate(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  });

  const initialTasksResponse = await page.request.get(`/api/tasks?date=${today}`);
  expect(initialTasksResponse.ok()).toBeTruthy();
  const initialTasks = (await initialTasksResponse.json()) as TaskDto[];
  expect(initialTasks.length).toBeGreaterThan(5);
  const seededTask = initialTasks.find((task) => task.id === 'task-01');
  expect(seededTask?.startHour).toBe(8);
  expect(seededTask?.durationHours).toBe(1);
  expect(seededTask?.subtasks.length).toBe(2);

  const createdTaskResponse = await page.request.post('/api/tasks', {
    data: {
      title: 'Tarefa E2E persistida',
      notes: 'Validar cronômetro e subtarefas.',
      priority: 'Alta',
      assigneeId: 'm-carla',
      dealId: 'd-103',
      group: 'Em Execução Hoje',
      scheduledDate: today,
      startHour: 12.5,
      durationHours: 1,
      subtasks: [{ text: 'Primeira subtarefa E2E' }],
    },
  });
  expect(createdTaskResponse.ok()).toBeTruthy();
  const createdTask = (await createdTaskResponse.json()) as TaskDto;
  expect(createdTask.startHour).toBe(12.5);
  expect(createdTask.durationHours).toBe(1);
  expect(createdTask.subtasks[0]?.text).toBe('Primeira subtarefa E2E');

  const startTimer = await page.request.patch(`/api/tasks/${createdTask.id}/timer`, { data: { running: true } });
  expect(startTimer.ok()).toBeTruthy();
  expect(((await startTimer.json()) as TaskDto).runningSince).not.toBeNull();
  const stopTimer = await page.request.patch(`/api/tasks/${createdTask.id}/timer`, { data: { running: false } });
  expect(stopTimer.ok()).toBeTruthy();
  const stoppedTask = (await stopTimer.json()) as TaskDto;
  expect(stoppedTask.runningSince).toBeNull();
  expect(stoppedTask.elapsedSeconds).toBeGreaterThanOrEqual(0);
  const toggleSubtask = await page.request.patch(`/api/tasks/${createdTask.id}/subtasks/${createdTask.subtasks[0]!.id}`, { data: { done: true } });
  expect(toggleSubtask.ok()).toBeTruthy();
  expect(((await toggleSubtask.json()) as TaskDto).subtasks[0]?.done).toBeTruthy();

  await page.goto('/tasks');
  await expect(page.getByRole('heading', { name: 'Minhas Tarefas', exact: true }).first()).toBeVisible();
  await expect(page.locator('#main-content').getByText('Tarefa E2E persistida', { exact: true }).first()).toBeVisible();
  await page.locator('#main-content').getByText('Tarefa E2E persistida', { exact: true }).first().click();
  await expect(page.getByRole('dialog').getByText('Tarefa E2E persistida', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();

  const equipeResponse = await page.request.get('/api/equipe');
  expect(equipeResponse.ok()).toBeTruthy();
  const equipe = (await equipeResponse.json()) as EquipeOverviewDto;
  expect(equipe.members.some((member) => member.id === 'm-carla' && member.status === 'Online')).toBeTruthy();
  expect(equipe.load.values.flat().some((value) => value > 0)).toBeTruthy();
  const newTeamResponse = await page.request.post('/api/equipe/teams', {
    data: { name: 'Equipe E2E', desc: 'Equipe criada no teste', color: '#2563EB', managerId: 'm-carla' },
  });
  expect(newTeamResponse.ok()).toBeTruthy();
  const newTeam = (await newTeamResponse.json()) as TeamDto;
  expect(newTeam.managerName).toBe('Carla Mendes');
  const newRoleResponse = await page.request.post('/api/equipe/roles', {
    data: { name: 'Papel E2E', dataScope: 'OWN', permissions: ['tarefas.self'] },
  });
  expect(newRoleResponse.ok()).toBeTruthy();
  const newRole = (await newRoleResponse.json()) as EquipeOverviewDto['roles'][number];
  expect(newRole.level).toBe(1);
  const updatedRoleResponse = await page.request.patch(`/api/equipe/roles/${newRole.id}`, { data: { dataScope: 'TEAM' } });
  expect(updatedRoleResponse.ok()).toBeTruthy();
  expect(((await updatedRoleResponse.json()) as EquipeOverviewDto['roles'][number]).level).toBe(2);

  await page.goto('/team');
  await expect(page.getByRole('heading', { name: 'Minha Equipe & Governança', exact: true }).first()).toBeVisible();
  await page.getByRole('tab', { name: 'Equipes', exact: true }).click();
  await expect(page.getByText('Equipe E2E', { exact: true }).first()).toBeVisible();

  const companyResponse = await page.request.post('/api/companies', {
    data: { razao: 'Empresa Base E2E Ltda', cnpj: '11.222.333/0001-44', segment: 'Tecnologia' },
  });
  expect(companyResponse.ok()).toBeTruthy();
  const productResponse = await page.request.post('/api/products', {
    data: { name: 'Produto E2E', priceCents: 123_450, active: true },
  });
  expect(productResponse.ok()).toBeTruthy();
  const product = (await productResponse.json()) as ProductDto;
  expect(product.priceCents).toBe(123_450);
  const profileResponse = await page.request.get('/api/contacts/c-1');
  expect(profileResponse.ok()).toBeTruthy();
  const profile = (await profileResponse.json()) as { totalCents: number; deals: DealDto[] };
  expect(profile.deals.some((deal) => deal.id === 'd-101')).toBeTruthy();
  expect(profile.totalCents).toBeGreaterThan(0);
  const csvResponse = await page.request.get('/api/export/csv?entity=contacts');
  expect(csvResponse.ok()).toBeTruthy();
  expect(csvResponse.headers()['content-type']).toContain('text/csv');
  expect(await csvResponse.text()).toContain('Roberto Prado');

  await page.goto('/base');
  await page.getByRole('tab', { name: 'Produtos', exact: true }).click();
  await expect(page.getByText('Produto E2E', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Empresas (PJ)', exact: true }).click();
  await expect(page.getByText('Empresa Base E2E Ltda', { exact: true })).toBeVisible();

  const dealsResponse = await page.request.get('/api/deals');
  const deals = (await dealsResponse.json()) as DealDto[];
  const financeResponse = await page.request.get('/api/finance/summary');
  expect(financeResponse.ok()).toBeTruthy();
  const finance = (await financeResponse.json()) as FinanceSummaryDto;
  const open = deals.filter((deal) => deal.status === 'OPEN');
  const won = deals.filter((deal) => deal.status === 'WON');
  expect(finance.pipelineCents).toBe(open.reduce((sum, deal) => sum + deal.valueCents, 0));
  expect(finance.billedCents).toBe(won.reduce((sum, deal) => sum + deal.valueCents, 0));
  expect(finance.openDeals).toBe(open.length);
  expect(finance.wonDeals).toBe(won.length);
  await page.goto('/finance');
  await expect(page.getByRole('heading', { name: 'Saúde do pipeline', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Distribuição financeira por etapa', exact: true })).toBeVisible();

  const funnelResponse = await page.request.post('/api/funnels', {
    data: { name: 'Funil E2E', dot: '#2563EB' },
  });
  expect(funnelResponse.ok()).toBeTruthy();
  const funnel = (await funnelResponse.json()) as FunnelConfigDto;
  const stageResponse = await page.request.post(`/api/funnels/${funnel.id}/stages`, {
    data: { name: 'Etapa E2E', position: 0, reqs: ['contato_validado'] },
  });
  expect(stageResponse.ok()).toBeTruthy();
  const configResponse = await page.request.get('/api/funnels/config');
  const config = (await configResponse.json()) as FunnelConfigDto[];
  expect(config.find((item) => item.id === funnel.id)?.stages[0]?.reqs[0]?.key).toBe('contato_validado');

  const noteResponse = await page.request.post('/api/deals/d-102/notes', { data: { text: 'Nota E2E no negócio.' } });
  expect(noteResponse.ok()).toBeTruthy();
  const dealProductResponse = await page.request.post('/api/deals/d-102/products', {
    data: { productId: product.id, quantity: 3 },
  });
  expect(dealProductResponse.ok()).toBeTruthy();
  const detailedDeal = (await dealProductResponse.json()) as DealDto;
  expect(detailedDeal.notes.some((note) => note.text === 'Nota E2E no negócio.')).toBeTruthy();
  expect(detailedDeal.products.find((item) => item.productId === product.id)?.quantity).toBe(3);

  await page.goto('/funnel');
  await page.getByRole('button', { name: 'Configurar funis', exact: true }).click();
  await expect(page.getByTestId('funnel-config-drawer').getByText('Funil E2E', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();
  await page.getByTestId('deal-card-d-102').click();
  await expect(page.getByTestId('deal-drawer').getByText('Nota E2E no negócio.', { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId('deal-drawer').getByText('Produto E2E', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();

  const tenantsResponse = await page.request.get('/api/platform/tenants');
  expect(tenantsResponse.ok()).toBeTruthy();
  const tenants = (await tenantsResponse.json()) as PlatformTenantDto[];
  expect(tenants.some((tenant) => tenant.id === 'tenant-avant')).toBeTruthy();
  const platformFinanceResponse = await page.request.get('/api/platform/finance');
  expect(platformFinanceResponse.ok()).toBeTruthy();
  const platformFinance = (await platformFinanceResponse.json()) as PlatformFinanceDto;
  expect(platformFinance.mrrCents).toBeGreaterThan(0);
  expect(platformFinance.mrrHistory.length).toBe(6);
  await page.goto('/platform');
  await expect(page.getByRole('heading', { name: 'Console SaaS', exact: true }).first()).toBeVisible();

  const companyInviteResponse = await page.request.post('/api/platform/invites', {
    data: {
      kind: 'COMPANY',
      email: 'empresa.e2e@example.com',
      companyName: 'Empresa Onboarding E2E',
      cnpj: '55.666.777/0001-88',
      plan: 'Starter',
      maxUsers: 5,
      maxDeals: 50,
      maxFunnels: 2,
      trialDays: 14,
    },
  });
  expect(companyInviteResponse.ok()).toBeTruthy();
  const companyInvite = (await companyInviteResponse.json()) as InviteDto;
  await page.context().clearCookies();
  await page.goto(`/registro/${companyInvite.token}`);
  await expect(page.getByRole('heading', { name: 'Crie seu acesso ao avantCRM', exact: true })).toBeVisible();
  await page.getByLabel('Seu nome completo', { exact: true }).fill('Responsável E2E');
  await page.getByLabel('Crie uma senha', { exact: true }).fill('SenhaE2E2026!');
  await page.getByLabel('Confirme a senha', { exact: true }).fill('SenhaE2E2026!');
  await page.getByRole('button', { name: 'Ativar empresa e criar acesso', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Empresa ativada com sucesso. Entre com seu e-mail e a senha criada.', { exact: true })).toBeVisible();
  const companyLogin = await page.request.post('/api/auth/login', {
    data: { email: companyInvite.email, password: 'SenhaE2E2026!' },
  });
  expect(companyLogin.ok()).toBeTruthy();
  const companyUser = (await companyLogin.json()) as UserDto;
  const registrationResult = await page.request.get('/api/auth/me');
  expect(((await registrationResult.json()) as UserDto).tenantId).toBe(companyUser.tenantId);
  expect(companyUser.tenantId).not.toBe('tenant-avant');

  await page.context().clearCookies();
  await page.context().addCookies(carlaCookies);
  const internalInviteResponse = await page.request.post('/api/equipe/invites', {
    data: { kind: 'INTERNAL', email: 'membro.e2e@avant.com.br', roleId: 'r-collab', teamId: 'team-sul' },
  });
  expect(internalInviteResponse.ok()).toBeTruthy();
  const internalInvite = (await internalInviteResponse.json()) as InviteDto;
  await page.context().clearCookies();
  await page.goto(`/entrar/${internalInvite.token}`);
  await expect(page.getByRole('heading', { name: /Você foi convidado para integrar a equipe Avant Operação/ })).toBeVisible();
  await page.getByLabel('Seu nome completo (opcional)', { exact: true }).fill('Membro E2E');
  await page.getByLabel('Crie uma senha', { exact: true }).fill('SenhaE2E2026!');
  await page.getByLabel('Confirme a senha', { exact: true }).fill('SenhaE2E2026!');
  await page.getByRole('button', { name: 'Aceitar convite e criar acesso', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const internalLogin = await page.request.post('/api/auth/login', {
    data: { email: internalInvite.email, password: 'SenhaE2E2026!' },
  });
  expect(internalLogin.ok()).toBeTruthy();
  expect(((await internalLogin.json()) as UserDto).tenantId).toBe('tenant-avant');
  const acceptedPreview = await page.request.get(`/api/registration/${internalInvite.token}`);
  expect(acceptedPreview.status()).toBe(410);

  await page.context().clearCookies();
  await page.context().addCookies(carlaCookies);
  const impersonateResponse = await page.request.post('/api/platform/impersonate', {
    data: { tenantId: 'tenant-beta' },
  });
  expect(impersonateResponse.ok()).toBeTruthy();
  const impersonatedMe = await page.request.get('/api/auth/me');
  expect(((await impersonatedMe.json()) as UserDto).impersonatedTenantId).toBe('tenant-beta');
  const impersonatedDeals = (await (await page.request.get('/api/deals')).json()) as DealDto[];
  expect(impersonatedDeals.map((deal) => deal.id)).toEqual(['d-beta-1']);
  const stopImpersonation = await page.request.delete('/api/platform/impersonate');
  expect(stopImpersonation.ok()).toBeTruthy();
  expect(((await (await page.request.get('/api/auth/me')).json()) as UserDto).tenantId).toBe('tenant-avant');

  await page.goto('/dashboard');
  await dismissReleaseAnnouncement(page);
  await expect(page.getByTestId('design-system-link')).toHaveCount(0);
  await page.getByTestId('command-button').click();
  await page.getByLabel('Buscar no workspace', { exact: true }).fill('Multi-Unidades');
  const result = page.getByRole('option', { name: /Contrato Multi-Unidades Horizonte/ });
  await expect(result).toBeVisible();
  await result.click();
  await expect(page).toHaveURL(/\/funnel\?deal=d-103$/);
  await expect(page.getByTestId('deal-drawer')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();
  await page.getByRole('button', { name: /Notificações/ }).click();
  await expect(page.getByRole('region', { name: 'Notificações' })).toBeVisible();
});
