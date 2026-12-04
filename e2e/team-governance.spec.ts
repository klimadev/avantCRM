import { expect, test, type Page } from '@playwright/test';
import type { UserDto } from '../packages/contracts/src';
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

test('LIVE Dono gerencia o rascunho de cargo sem persistir o cancelamento', async ({ page }) => {
  const rolePosts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/equipe/roles') {
      rolePosts.push(request.url());
    }
  });

  await login(page, 'carla@avant.com.br');
  await page.goto('/team');
  await page.locator('#team-tab-roles').click();
  await expect(page.locator('#team-tab-roles')).toHaveAttribute('aria-selected', 'true');

  const rolesPanel = page.locator('#team-panel-roles');
  const roleList = rolesPanel.locator('.team-role-list');
  const roleCards = roleList.locator('button.team-role-option');
  await expect(rolesPanel).toBeVisible();
  await expect(roleList.getByText('Sistema', { exact: true })).toHaveCount(3);
  for (const name of ['Dono', 'Gerente Comercial', 'Vendedor / SDR']) {
    const preset = roleList.getByRole('button', { name: new RegExp(`^${name} .*Sistema`) });
    await expect(preset).toHaveCount(1);
    await expect(preset.getByText('Sistema', { exact: true })).toBeVisible();
  }

  const initialRoleCount = await roleCards.count();
  const draftName = `Cargo E2E cancelado ${Date.now()}`;
  await rolesPanel.getByRole('button', { name: 'Novo cargo', exact: true }).click();
  const draft = roleList.locator('.team-role-option[aria-current="true"]');
  await expect(draft).toBeVisible();
  await expect(draft).toHaveCSS('border-top-style', 'dashed');
  await expect(draft.locator('strong')).toHaveText('Novo cargo sem nome');
  await expect(draft.getByText('Rascunho', { exact: true })).toBeVisible();
  await expect(rolesPanel.locator('input[name="dataScope"][value="OWN"]')).toBeChecked();

  await rolesPanel.getByLabel('Nome do cargo', { exact: true }).fill(draftName);
  await expect(draft.locator('strong')).toHaveText(draftName);
  await rolesPanel.locator('input[name="dataScope"][value="ALL"]').check();
  await expect(draft.locator('small')).toHaveText('Acesso Global · Nível 3');
  await rolesPanel.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(draft).toHaveCount(0);
  await expect(roleCards).toHaveCount(initialRoleCount);
  await expect(roleList.getByText(draftName, { exact: true })).toHaveCount(0);

  await rolesPanel.getByRole('button', { name: 'Novo cargo', exact: true }).click();
  const createRole = rolesPanel.getByRole('button', { name: 'Criar cargo', exact: true });
  const roleName = rolesPanel.getByLabel('Nome do cargo', { exact: true });
  await expect(createRole).toBeDisabled();
  await roleName.fill(draftName);
  await expect(createRole).toBeDisabled();
  await rolesPanel.getByRole('checkbox', { name: /Criar negócios/ }).check();
  await expect(createRole).toBeEnabled();
  await roleName.fill('');
  await expect(createRole).toBeDisabled();
  await rolesPanel.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(draft).toHaveCount(0);
  await expect(roleCards).toHaveCount(initialRoleCount);
  expect(rolePosts).toEqual([]);
});

test('LIVE Dono convida outro Dono e o convidado entra no workspace com sessão real', async ({ page, browser }) => {
  const unique = Date.now();
  const invitedEmail = `governanca-${unique}@avant.com.br`;
  const invitedName = `Governança E2E ${unique}`;
  const invitedPassword = 'Governance!2026';

  await login(page, 'carla@avant.com.br');
  await page.goto('/team');
  await page.getByRole('button', { name: 'Novo convite', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('option', { name: 'Dono · ALL', exact: true })).toHaveCount(1);
  await expect(dialog.getByRole('option', { name: 'Gerente Comercial · TEAM', exact: true })).toHaveCount(1);
  await expect(dialog.getByRole('option', { name: 'Vendedor / SDR · OWN', exact: true })).toHaveCount(1);

  await dialog.getByLabel('E-mail do colaborador', { exact: true }).fill(invitedEmail);
  const roleSelect = dialog.getByRole('combobox', { name: 'Cargo', exact: true });
  const teamSelect = dialog.getByRole('combobox', { name: 'Equipe', exact: true });
  await roleSelect.selectOption({ label: 'Dono · ALL' });
  await expect(roleSelect.locator('option:checked')).toHaveText('Dono · ALL');
  await teamSelect.selectOption({ label: 'Comercial Sul' });
  const createInviteResponse = page.waitForResponse((response) =>
    response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/equipe/invites');
  await dialog.getByRole('button', { name: 'Gerar convite', exact: true }).click();
  expect((await createInviteResponse).status()).toBe(201);
  await expect(dialog.getByText(`Convite criado para ${invitedEmail}`, { exact: true })).toBeVisible();

  const inviteLinkInput = dialog.getByLabel('Link de acesso', { exact: true });
  await expect(inviteLinkInput).toHaveAttribute('readonly', '');
  const inviteLink = await inviteLinkInput.inputValue();
  const inviteUrl = new URL(inviteLink);
  expect(inviteUrl.origin).toBe(new URL(page.url()).origin);
  expect(inviteUrl.pathname).toMatch(/\/entrar\/[^/]+$/);

  const anonymousContext = await browser.newContext({ baseURL: inviteUrl.origin });
  try {
    expect(await anonymousContext.cookies()).toEqual([]);
    const invitedPage = await anonymousContext.newPage();
    const validationResponsePromise = invitedPage.waitForResponse((response) =>
      response.request().method() === 'GET' && new URL(response.url()).pathname === '/api/invites/validate');
    await invitedPage.goto(inviteLink);
    const validationResponse = await validationResponsePromise;
    expect(validationResponse.ok()).toBe(true);
    const maskedEmail = `${invitedEmail[0]}***@avant.com.br`;
    expect(await validationResponse.json()).toMatchObject({
      email: maskedEmail,
      organizationName: 'Avant Operação',
      roleName: 'Dono',
    });

    const summary = invitedPage.getByLabel('Dados liberados no convite', { exact: true });
    await expect(summary.getByText('Avant Operação', { exact: true })).toBeVisible();
    await expect(summary.getByText('Dono', { exact: true })).toBeVisible();
    const emailInput = invitedPage.getByRole('textbox', { name: /^E-mail de acesso/ });
    await expect(emailInput).toHaveAttribute('readonly', '');
    await expect(emailInput).toHaveValue(maskedEmail);
    await invitedPage.getByLabel(/^Seu nome completo/).fill(invitedName);
    await invitedPage.getByLabel(/^Crie uma senha/).fill(invitedPassword);
    await invitedPage.getByLabel(/^Confirme a senha/).fill(invitedPassword);

    const acceptResponsePromise = invitedPage.waitForResponse((response) =>
      response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/invites/accept');
    await invitedPage.getByRole('button', { name: 'Aceitar convite e criar acesso', exact: true }).click();
    expect((await acceptResponsePromise).status()).toBe(201);
    await expect(invitedPage).toHaveURL(/\/dashboard$/);
    await dismissReleaseAnnouncement(invitedPage);
    await expect(invitedPage.locator('.dashboard-page')).toBeVisible();
    await expect(invitedPage.getByRole('status').filter({
      hasText: 'Bem-vindo à equipe Avant Operação. Seu acesso foi criado com sucesso.',
    })).toBeVisible();

    const meResponse = await invitedPage.request.get('/api/auth/me');
    expect(meResponse.ok()).toBe(true);
    const currentUser = await meResponse.json() as UserDto;
    expect(currentUser.email).toBe(invitedEmail);
    expect(currentUser.name).toBe(invitedName);
    expect(currentUser.role.name).toBe('Dono');
    const sessionCookie = (await anonymousContext.cookies()).find((cookie) => cookie.name === 'avant_session');
    expect(sessionCookie?.value).toBeTruthy();
    expect(sessionCookie?.httpOnly).toBe(true);
  } finally {
    await anonymousContext.close();
  }
});

test('LIVE não-Dono não delega Dono nem acessa Cargos e Permissões', async ({ page }) => {
  await login(page, 'rafael@avant.com.br');
  await page.goto('/team');
  const rolesTab = page.locator('#team-tab-roles');
  await expect(rolesTab).toHaveAttribute('aria-disabled', 'true');
  await expect(rolesTab).toHaveAttribute('aria-selected', 'false');
  await rolesTab.click({ force: true });
  await expect(rolesTab).toHaveAttribute('aria-selected', 'false');
  await expect(page.locator('#team-panel-roles')).toBeHidden();

  await page.getByRole('button', { name: 'Novo convite', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('option', { name: /^Dono/ })).toHaveCount(0);
  await expect(dialog.getByRole('option', { name: 'Gerente Comercial · TEAM', exact: true })).toHaveCount(1);
  await expect(dialog.getByRole('option', { name: 'Vendedor / SDR · OWN', exact: true })).toHaveCount(1);
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
