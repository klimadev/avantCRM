import { expect, test, type Page } from '@playwright/test';
import type {
  ApiErrorDto,
  ContactDto,
  DealDto,
  FunnelDto,
  UserDto,
} from '../packages/contracts/src';

const password = 'avant2026';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  const responsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  expect((await responsePromise).ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('analytics-chart')).toBeVisible();
}

async function logout(page: Page) {
  const responsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/logout') && response.request().method() === 'POST',
  );
  await page.getByTestId('logout-button').click();
  expect((await responsePromise).ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/login$/);
}

async function getDeals(page: Page) {
  const response = await page.request.get('/api/deals');
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as DealDto[];
}

async function getDeal(page: Page, id: string) {
  const deal = (await getDeals(page)).find((candidate) => candidate.id === id);
  expect(deal, `Negócio ${id} deve estar disponível`).toBeDefined();
  return deal!;
}

async function getContacts(page: Page) {
  const response = await page.request.get('/api/contacts');
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as ContactDto[];
}

async function expectContactVisible(page: Page, name: string) {
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
}

async function openDrawerSection(page: Page, name: RegExp) {
  const tab = page.getByRole('button', { name });
  if (await tab.isVisible()) await tab.click();
}

test('autenticação, escopos, isolamento e funil operam de ponta a ponta', async ({ page }) => {
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('E-mail', { exact: true }).fill('carla@avant.com.br');
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada');
  const invalidResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  const invalidResponse = await invalidResponsePromise;
  expect(invalidResponse.status()).toBe(401);
  expect(((await invalidResponse.json()) as ApiErrorDto).code).toBe('INVALID_CREDENTIALS');
  await expect(page.getByText(/incorret|inválid/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'avant_session')).toBeFalsy();
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);

  await page.getByLabel('Senha', { exact: true }).fill(password);
  const loginResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/auth/login') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  expect((await loginResponsePromise).ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId('analytics-chart')).toBeVisible();
  await expect(page.getByTestId('score-gauge')).toBeVisible();

  const session = (await page.context().cookies()).find((cookie) => cookie.name === 'avant_session');
  expect(session).toBeDefined();
  expect(session!.value).not.toBe('');
  expect(session!.httpOnly).toBeTruthy();
  expect(session!.path).toBe('/');
  expect(['Lax', 'Strict']).toContain(session!.sameSite);

  const meResponse = await page.request.get('/api/auth/me');
  expect(meResponse.ok()).toBeTruthy();
  const me = (await meResponse.json()) as UserDto;
  expect(me.email).toBe('carla@avant.com.br');
  expect(me.role.dataScope).toBe('ALL');

  // O login é limitado a cinco tentativas por minuto; preserve a sessão ALL para o funil.
  const carlaCookies = await page.context().cookies();
  const allIds = (await getDeals(page)).map((deal) => deal.id);
  expect(allIds).toEqual(expect.arrayContaining(['d-101', 'd-102', 'd-103', 'd-105']));
  expect(allIds).not.toContain('d-beta-1');
  await page.goto('/funnel');
  await expect(page.getByTestId('deal-card-d-101')).toBeVisible();
  await expect(page.getByTestId('deal-card-d-102')).toBeVisible();
  await page.goto('/contacts');
  await expectContactVisible(page, 'Roberto Prado');
  await expectContactVisible(page, 'Fernanda Dias');
  await expectContactVisible(page, 'Patrícia Gomes');
  await page.context().clearCookies();

  await login(page, 'rafael@avant.com.br');
  const teamIds = (await getDeals(page)).map((deal) => deal.id);
  expect(teamIds).toEqual(expect.arrayContaining(['d-101', 'd-102', 'd-103', 'd-104', 'd-201']));
  expect(teamIds).not.toContain('d-105');
  expect(teamIds).not.toContain('d-beta-1');
  await page.goto('/funnel');
  await expect(page.getByTestId('deal-card-d-101')).toBeVisible();
  await expect(page.getByTestId('deal-card-d-102')).toBeVisible();
  await page.goto('/contacts');
  await expectContactVisible(page, 'Roberto Prado');
  await expectContactVisible(page, 'Fernanda Dias');
  await expect(page.getByText('Patrícia Gomes', { exact: true })).toHaveCount(0);
  const outsideTeamMutation = await page.request.patch('/api/deals/d-105/checklist/analise_credito', {
    data: { done: false },
  });
  expect([403, 404]).toContain(outsideTeamMutation.status());
  await page.context().clearCookies();

  await login(page, 'lucas@avant.com.br');
  const ownIds = (await getDeals(page)).map((deal) => deal.id);
  expect(ownIds).toEqual(expect.arrayContaining(['d-101', 'd-104']));
  expect(ownIds).not.toContain('d-102');
  expect(ownIds).not.toContain('d-103');
  expect(ownIds).not.toContain('d-105');
  expect(ownIds).not.toContain('d-beta-1');
  await page.goto('/funnel');
  await expect(page.getByTestId('deal-card-d-101')).toBeVisible();
  await expect(page.getByTestId('deal-card-d-104')).toBeVisible();
  await expect(page.getByTestId('deal-card-d-102')).toHaveCount(0);
  await page.goto('/contacts');
  await expectContactVisible(page, 'Roberto Prado');
  await expectContactVisible(page, 'Sérgio Teixeira');
  await expect(page.getByText('Fernanda Dias', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Eduardo Lima', { exact: true })).toHaveCount(0);
  const outsideOwnMutation = await page.request.patch('/api/deals/d-102/checklist/contato_validado', {
    data: { done: false },
  });
  expect([403, 404]).toContain(outsideOwnMutation.status());
  await page.context().clearCookies();

  await login(page, 'beatriz@beta.com.br');
  const betaDeals = await getDeals(page);
  expect(betaDeals.map((deal) => deal.id)).toEqual(['d-beta-1']);
  const betaContacts = await getContacts(page);
  expect(betaContacts.length).toBeGreaterThan(0);
  expect(betaContacts.some((contact) => ['c-1', 'c-2', 'c-3', 'c-4', 'c-5', 'c-6'].includes(contact.id))).toBeFalsy();
  const funnelsResponse = await page.request.get('/api/funnels');
  expect(funnelsResponse.ok()).toBeTruthy();
  const betaFunnels = (await funnelsResponse.json()) as FunnelDto[];
  expect(betaFunnels.length).toBeGreaterThan(0);
  expect(betaFunnels.some((funnel) => ['f-regiao', 'f-expansao'].includes(funnel.id))).toBeFalsy();
  await page.goto('/funnel');
  await expect(page.getByTestId('deal-card-d-beta-1')).toBeVisible();
  await expect(page.getByTestId('deal-card-d-101')).toHaveCount(0);
  const crossTenantMutation = await page.request.patch('/api/deals/d-101/checklist/proposta_enviada', {
    data: { done: true },
  });
  expect([403, 404]).toContain(crossTenantMutation.status());

  await page.context().clearCookies();
  await page.context().addCookies(carlaCookies);
  const initial = await getDeal(page, 'd-101');
  expect(initial.stageId).toBe('st-1');
  const lastActivityAt = initial.history[0]?.at ?? (initial as DealDto & { createdAt: string }).createdAt;
  expect(initial.stalledDays).toBe(
    Math.max(0, Math.floor((Date.now() - Date.parse(lastActivityAt)) / 86_400_000)),
  );
  expect(initial.checklist.find((item) => item.key === 'contato_validado')?.done).toBeTruthy();
  expect(initial.checklist.find((item) => item.key === 'proposta_enviada')?.done).toBeFalsy();

  await page.goto('/funnel');
  await expect(page.getByTestId('stage-st-1').getByTestId('deal-card-d-101')).toBeVisible();
  await page.getByTestId('deal-card-d-101').click();
  await expect(page.getByTestId('deal-drawer')).toBeVisible();

  const guardResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/deals/d-101/stage') && response.request().method() === 'PATCH',
  );
  await page.getByTestId('move-to-st-3').click();
  const guardResponse = await guardResponsePromise;
  expect(guardResponse.status()).toBe(422);
  const guard = (await guardResponse.json()) as ApiErrorDto;
  expect(guard.code).toBe('STAGE_GUARD');
  expect(guard.targetStageId).toBe('st-3');
  expect(guard.missing?.map((item) => item.key)).toEqual(['proposta_enviada']);
  const guardError = page.getByTestId('guard-error');
  await expect(guardError).toBeVisible();
  await expect(guardError).toContainText('Proposta comercial enviada');
  await expect(guardError).not.toContainText('Contato decisor validado');
  await expect(page.getByTestId('stage-st-1').getByTestId('deal-card-d-101')).toBeVisible();
  await expect(page.getByTestId('stage-st-3').getByTestId('deal-card-d-101')).toHaveCount(0);
  expect((await getDeal(page, 'd-101')).stageId).toBe('st-1');

  await openDrawerSection(page, /Checklist/i);
  const proposal = page.getByTestId('checklist-proposta_enviada');
  await expect(proposal).toBeVisible();
  const checklistResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/deals/d-101/checklist/proposta_enviada') &&
      response.request().method() === 'PATCH',
  );
  await proposal.click();
  expect((await checklistResponsePromise).ok()).toBeTruthy();
  expect(
    (await getDeal(page, 'd-101')).checklist.find((item) => item.key === 'proposta_enviada')?.done,
  ).toBeTruthy();
  await expect(guardError).toHaveCount(0);

  const moveResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/deals/d-101/stage') && response.request().method() === 'PATCH',
  );
  await page.getByTestId('move-to-st-3').click();
  expect((await moveResponsePromise).ok()).toBeTruthy();
  await expect(page.getByTestId('stage-st-3').getByTestId('deal-card-d-101')).toBeVisible();
  await expect(page.getByTestId('stage-st-1').getByTestId('deal-card-d-101')).toHaveCount(0);

  const moved = await getDeal(page, 'd-101');
  expect(moved.stageId).toBe('st-3');
  expect(moved.stalledDays).toBe(0);
  const initialHistoryIds = initial.history.map((event) => event.id);
  expect(moved.history.filter((event) => initialHistoryIds.includes(event.id)).map((event) => event.id)).toEqual(
    initialHistoryIds,
  );
  const newEvents = moved.history.filter((event) => !initialHistoryIds.includes(event.id));
  expect(newEvents.map((event) => event.type)).toEqual(
    expect.arrayContaining(['GUARD_BLOCK', 'CHECKLIST', 'STAGE']),
  );
  for (const event of moved.history) {
    expect(event.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/);
    expect(Number.isNaN(Date.parse(event.at))).toBeFalsy();
  }

  const invalidStageResponse = await page.request.patch('/api/deals/d-101/stage', {
    data: { targetStageId: 'ex-2' },
  });
  expect([400, 422]).toContain(invalidStageResponse.status());
  expect(((await invalidStageResponse.json()) as ApiErrorDto).code).toBe('INVALID_STAGE');
  expect((await getDeal(page, 'd-101')).stageId).toBe('st-3');
  await expect(page.getByTestId('stage-st-3').getByTestId('deal-card-d-101')).toBeVisible();

  await openDrawerSection(page, /Histórico/i);
  const history = page.getByTestId('deal-history');
  await expect(history).toBeVisible();
  await expect(history).toContainText(/bloque/i);
  await expect(history).toContainText('Prospecção');
  await expect(history).toContainText('Proposta Enviada');

  const outcomeResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/deals/d-101/outcome') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: /Marcar (?:como )?ganho/i }).click();
  expect((await outcomeResponsePromise).ok()).toBeTruthy();

  const won = await getDeal(page, 'd-101');
  expect(won.status).toBe('WON');
  expect(won.finStatus).toBe('FATURADO');
  expect(won.history.some((event) => event.type === 'OUTCOME')).toBeTruthy();
  expect(won.history.filter((event) => moved.history.some((prior) => prior.id === event.id))).toHaveLength(
    moved.history.length,
  );
  const promotedContact = (await getContacts(page)).find((contact) => contact.id === 'c-1');
  expect(promotedContact?.name).toBe('Roberto Prado');
  expect(promotedContact?.type).toBe('Cliente');

  await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();
  await logout(page);
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'avant_session')).toBeFalsy();
  expect((await page.request.get('/api/auth/me')).status()).toBe(401);
  expect((await page.request.get('/api/dashboard')).status()).toBe(401);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
});

test('dashboard preserva proporção, eixo e seleção do gráfico em telas estreitas', async ({ page }) => {
  await login(page, 'carla@avant.com.br');

  for (const viewport of [
    { width: 1117, height: 556 },
    { width: 901, height: 700 },
    { width: 900, height: 700 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.reload();
    await expect(page.getByTestId('analytics-chart')).toBeVisible();

    const dimensions = await page.locator('.monthly-chart-scroll').evaluate((scroll) => {
      const svg = scroll.querySelector('svg')!.getBoundingClientRect();
      return { width: svg.width, height: svg.height, clientWidth: scroll.clientWidth, scrollWidth: scroll.scrollWidth, scrollLeft: scroll.scrollLeft };
    });
    expect(dimensions.width).toBeGreaterThanOrEqual(520);
    expect(dimensions.width / dimensions.height).toBeCloseTo(780 / 252, 1);
    if (viewport.width === 390) {
      expect(dimensions.scrollWidth).toBeGreaterThan(dimensions.clientWidth);
      expect(dimensions.scrollLeft).toBeGreaterThan(0);
    }

    const activeBar = await page.locator('.chart-bar.active .bar-shape').boundingBox();
    const scrollBox = await page.locator('.monthly-chart-scroll').boundingBox();
    expect(activeBar).not.toBeNull();
    expect(scrollBox).not.toBeNull();
    expect(activeBar!.x).toBeGreaterThanOrEqual(scrollBox!.x - 1);
    expect(activeBar!.x + activeBar!.width).toBeLessThanOrEqual(scrollBox!.x + dimensions.clientWidth + 1);

    await page.locator('.monthly-chart-scroll').evaluate((scroll) => { scroll.scrollLeft = 0; });
    const axisBoxes = await page.locator('.axis-value').evaluateAll((labels) => labels.map((label) => {
      const box = label.getBoundingClientRect();
      return { text: label.textContent, left: box.left };
    }));
    for (const axis of axisBoxes) expect(axis.left, `Eixo sem corte: ${axis.text}`).toBeGreaterThanOrEqual(scrollBox!.x - 1);
  }
});
