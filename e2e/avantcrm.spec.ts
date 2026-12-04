import { expect, test, type Page } from '@playwright/test';
import type {
  ApiErrorDto,
  ContactDto,
  DealDto,
  FunnelDto,
  UserDto,
} from '../packages/contracts/src';
import { dismissReleaseAnnouncement } from './helpers';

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
  await dismissReleaseAnnouncement(page);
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
  await dismissReleaseAnnouncement(page);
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

async function loginWithPendingCompany(page: Page) {
  await page.route('**/api/companies', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.continue();
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });
  await login(page, 'carla@avant.com.br');
  await expect(page.getByTestId('onboarding-checklist')).toBeVisible();
}

test('dashboard termina após o conteúdo e mantém os KPIs na primeira dobra desktop', async ({ page }) => {
  await login(page, 'carla@avant.com.br');

  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1920, height: 1080 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.reload();
    await expect(page.getByTestId('analytics-chart')).toBeVisible();
    const mobile = viewport.width === 390;
    const layout = await page.evaluate(() => {
      const root = document.documentElement;
      const body = document.body;
      const main = document.querySelector<HTMLElement>('.page-content')!;
      const dashboard = document.querySelector<HTMLElement>('.dashboard-page')!;
      const mainStyle = getComputedStyle(main);
      const dashboardRect = dashboard.getBoundingClientRect();
      return {
        rootWidth: root.scrollWidth,
        rootHeight: root.scrollHeight,
        bodyHeight: body.scrollHeight,
        mainHeight: main.scrollHeight,
        mainClientHeight: main.clientHeight,
        maxScroll: main.scrollHeight - main.clientHeight,
        mainOverflowY: mainStyle.overflowY,
        contentHeight: dashboardRect.height + parseFloat(mainStyle.paddingTop) + parseFloat(mainStyle.paddingBottom),
        documentContentEnd: dashboardRect.bottom + parseFloat(mainStyle.paddingBottom),
      };
    });
    expect(layout.rootWidth).toBeLessThanOrEqual(viewport.width + 1);
    expect(layout.mainOverflowY).toBe(mobile ? 'visible' : 'auto');
    if (mobile) {
      expect(Math.abs(layout.rootHeight - layout.documentContentEnd)).toBeLessThanOrEqual(1);
      expect(Math.abs(layout.bodyHeight - layout.documentContentEnd)).toBeLessThanOrEqual(1);
    } else {
      expect(layout.rootHeight).toBeLessThanOrEqual(viewport.height + 1);
      expect(layout.bodyHeight).toBeLessThanOrEqual(viewport.height + 1);
      expect(Math.abs(layout.mainHeight - Math.max(layout.mainClientHeight, layout.contentHeight))).toBeLessThanOrEqual(1);
    }

    const metrics = page.locator('.metric-card');
    await expect(metrics).toHaveCount(4);
    if (!mobile) {
      for (let index = 0; index < 4; index++) {
        const box = await metrics.nth(index).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.y).toBeGreaterThanOrEqual(0);
        expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
      }
    }

    await page.screenshot({
      path: `.artifacts/dashboard-qa/dashboard-${viewport.width}x${viewport.height}.png`,
      fullPage: mobile,
      animations: 'disabled',
    });
    if (mobile) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    } else {
      await page.locator('.page-content').evaluate((main) => { main.scrollTop = main.scrollHeight; });
    }
    if (mobile || layout.maxScroll > 1) {
      const endGap = await page.locator('.analytics-secondary').evaluate((last) => {
        const main = document.querySelector<HTMLElement>('.page-content')!;
        const paddingBottom = parseFloat(getComputedStyle(main).paddingBottom);
        return Math.abs(last.getBoundingClientRect().bottom + paddingBottom - (window.innerWidth <= 760
          ? window.innerHeight
          : main.getBoundingClientRect().bottom));
      });
      expect(endGap, 'A última linha deve terminar somente com o padding previsto').toBeLessThanOrEqual(1);
    } else {
      expect(layout.maxScroll, 'Dashboard sem overflow não pode ganhar uma faixa rolável vazia').toBe(0);
    }
    await page.screenshot({
      path: `.artifacts/dashboard-qa/dashboard-${viewport.width}x${viewport.height}-fim.png`,
      animations: 'disabled',
    });
  }
});

test('onboarding tem indicador único, estado real, controles acessíveis e dismiss persistente', async ({ page }) => {
  await loginWithPendingCompany(page);
  const checklist = page.getByTestId('onboarding-checklist');
  const keys = ['dashboard', 'funil', 'empresa', 'contato', 'negocio'];
  for (const key of keys) {
    const item = page.getByTestId(`onboarding-item:${key}`);
    const action = page.getByTestId(`onboarding-action:${key}`);
    const indicator = page.getByTestId(`onboarding-checkbox:${key}`);
    await expect(item).toBeVisible();
    await expect(action).toHaveCount(1);
    await expect(action).toHaveRole('button');
    await expect(indicator).toHaveCount(1);
    await expect(indicator).toHaveAttribute('aria-hidden', 'true');
    await expect(item.locator('input')).toHaveCount(0);
    await expect(item.getByRole('checkbox')).toHaveCount(0);
    const expectedState = key === 'empresa' ? 'Pendente' : 'Concluído';
    await expect(action).toHaveAccessibleName(new RegExp(`\\. ${expectedState}\\.`));
    if (key === 'empresa') await expect(item).not.toHaveClass(/is-done/);
    else await expect(item).toHaveClass(/is-done/);
    const [itemBox, actionBox] = await Promise.all([item.boundingBox(), action.boundingBox()]);
    expect(itemBox).not.toBeNull();
    expect(actionBox).not.toBeNull();
    expect(Math.abs(itemBox!.width - actionBox!.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(itemBox!.height - actionBox!.height)).toBeLessThanOrEqual(1);
  }

  const toggle = page.getByTestId('onboarding-toggle');
  const list = checklist.locator('.onboarding-checklist-list');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(list).toHaveAttribute('id', (await toggle.getAttribute('aria-controls'))!);
  await expect(list).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(list).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(list).toBeVisible();

  await page.getByTestId('onboarding-item:empresa').getByText('Cadastre a primeira empresa (PJ)', { exact: true }).click();
  await expect(page).toHaveURL(/\/base\?create=company$/);
  await expect(page.getByRole('dialog', { name: 'Nova empresa PJ', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fechar janela', exact: true }).click();
  await page.goto('/dashboard');
  await expect(page.getByTestId('onboarding-checklist')).toBeVisible();
  await expect(page.getByTestId('onboarding-action:empresa')).toHaveAccessibleName(/\. Pendente\./);
  await expect(page.getByTestId('onboarding-item:empresa')).not.toHaveClass(/is-done/);

  await page.getByTestId('onboarding-dismiss').click();
  await expect(checklist).toHaveCount(0);
  const dismissed = await page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.startsWith('avantcrm:onboarding:'))
    .map((key) => localStorage.getItem(key)));
  expect(dismissed).toEqual(['{"dismissed":true}']);
  await page.reload();
  await expect(page.getByTestId('analytics-chart')).toBeVisible();
  await expect(page.getByTestId('onboarding-checklist')).toHaveCount(0);
});

test('spotlight do score abre por clique e teclado, fecha e respeita reduced motion sem storage', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await loginWithPendingCompany(page);
  const storageBefore = await page.evaluate(() => Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)]));
  const score = page.getByTestId('score-gauge');
  await expect(score).toHaveAttribute('data-spotlight-id', 'score');
  await score.evaluate((target) => {
    const scrollIntoView = target.scrollIntoView.bind(target);
    target.scrollIntoView = (options) => {
      target.setAttribute('data-test-scroll-behavior', typeof options === 'object' ? options?.behavior ?? 'auto' : 'auto');
      scrollIntoView(options);
    };
  });
  const action = page.getByTestId('onboarding-action:dashboard');
  const assertOpen = async () => {
    await expect(page.getByTestId('spotlight-dim')).toBeVisible();
    await expect(page.getByTestId('spotlight-ring')).toBeVisible();
    await expect(page.getByTestId('spotlight-tooltip')).toBeVisible();
    await expect(page.getByTestId('spotlight-dismiss')).toBeVisible();
    const [scoreBox, ringBox] = await Promise.all([score.boundingBox(), page.getByTestId('spotlight-ring').boundingBox()]);
    expect(scoreBox).not.toBeNull();
    expect(ringBox).not.toBeNull();
    expect(scoreBox!.y).toBeGreaterThanOrEqual(0);
    expect(scoreBox!.y + scoreBox!.height).toBeLessThanOrEqual(768);
    expect(ringBox!.x).toBeLessThanOrEqual(scoreBox!.x);
    expect(ringBox!.y).toBeLessThanOrEqual(scoreBox!.y);
    expect(ringBox!.x + ringBox!.width).toBeGreaterThanOrEqual(scoreBox!.x + scoreBox!.width);
    expect(ringBox!.y + ringBox!.height).toBeGreaterThanOrEqual(scoreBox!.y + scoreBox!.height);
  };

  await action.click();
  await assertOpen();
  await expect(score).toHaveAttribute('data-test-scroll-behavior', 'instant');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('spotlight-tooltip')).toHaveCount(0);

  await action.focus();
  await action.press('Enter');
  await assertOpen();
  await page.locator('.topbar-title').click();
  await expect(page.getByTestId('spotlight-tooltip')).toHaveCount(0);

  await action.click();
  await assertOpen();
  await page.getByTestId('spotlight-dismiss').click();
  await expect(page.getByTestId('spotlight-tooltip')).toHaveCount(0);

  await action.click();
  await assertOpen();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('spotlight-tooltip')).toHaveCount(0);
  const storageAfter = await page.evaluate(() => Object.keys(localStorage).sort().map((key) => [key, localStorage.getItem(key)]));
  expect(storageAfter).toEqual(storageBefore);
});

test('dashboard preserva proporção, eixo e interações do gráfico sem seleção inicial', async ({ page }) => {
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
    await expect(page.locator('.chart-selection')).toHaveCount(0);
    await expect(page.locator('.chart-bar.active')).toHaveCount(0);
    await expect(page.locator('.monthly-chart')).toHaveAttribute('viewBox', '0 0 780 252');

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

    const lastBar = page.locator('.chart-bar').last();
    const lastBarShape = await lastBar.locator('.bar-shape').boundingBox();
    const scrollBox = await page.locator('.monthly-chart-scroll').boundingBox();
    expect(lastBarShape).not.toBeNull();
    expect(scrollBox).not.toBeNull();
    expect(lastBarShape!.x).toBeGreaterThanOrEqual(scrollBox!.x - 1);
    expect(lastBarShape!.x + lastBarShape!.width).toBeLessThanOrEqual(scrollBox!.x + dimensions.clientWidth + 1);

    await lastBar.hover();
    await expect(lastBar).toHaveClass(/active/);
    await expect(page.locator('.chart-selection')).toBeVisible();
    await page.locator('.sales-panel .panel-header').hover();
    await expect(page.locator('.chart-selection')).toHaveCount(0);
    await expect(page.locator('.chart-bar.active')).toHaveCount(0);

    await lastBar.focus();
    await expect(lastBar).toHaveClass(/active/);
    await lastBar.press('Enter');
    await expect(page.locator('.chart-selection')).toBeVisible();
    await page.getByRole('button', { name: 'Atualizar', exact: true }).focus();
    await expect(page.locator('.chart-selection')).toHaveCount(0);
    await expect(page.locator('.chart-bar.active')).toHaveCount(0);

    await lastBar.focus();
    await lastBar.press('Space');
    await expect(lastBar).toHaveClass(/active/);
    await expect(page.locator('.chart-selection')).toBeVisible();
    await page.getByRole('button', { name: 'Atualizar', exact: true }).focus();
    await expect(page.locator('.chart-selection')).toHaveCount(0);
    await expect(page.locator('.chart-bar.active')).toHaveCount(0);

    await page.locator('.monthly-chart-scroll').evaluate((scroll) => { scroll.scrollLeft = 0; });
    const axisBoxes = await page.locator('.axis-value').evaluateAll((labels) => labels.map((label) => {
      const box = label.getBoundingClientRect();
      return { text: label.textContent, left: box.left };
    }));
    for (const axis of axisBoxes) expect(axis.left, `Eixo sem corte: ${axis.text}`).toBeGreaterThanOrEqual(scrollBox!.x - 1);
  }
});
