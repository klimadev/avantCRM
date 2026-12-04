import { expect, test, type Page, type Route } from '@playwright/test';
import type { InvitePreviewDto, InviteValidationDto, UserDto } from '../packages/contracts/src';
import { dismissReleaseAnnouncement } from './helpers';
const validation: InviteValidationDto = {
  email: 'n***@empresa.com.br',
  organizationName: 'Empresa Convite',
  roleName: 'Vendedor/SDR',
};

const acceptedUser: UserDto = {
  id: 'user-invited',
  tenantId: 'tenant-invite',
  homeTenantId: 'tenant-invite',
  impersonatedTenantId: null,
  teamId: 'team-sales',
  email: 'novo@empresa.com.br',
  name: 'Novo Usuário',
  initials: 'NU',
  color: '#2563eb',
  isSuperAdmin: false,
  role: { id: 'role-sales', name: 'Vendedor/SDR', level: 1, dataScope: 'OWN', permissions: [] },
};

async function fulfillJson(route: Route, body: unknown, status = 200, headers?: Record<string, string>) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body), headers });
}

async function mockValidation(page: Page, body: unknown = validation, status = 200) {
  await page.route('**/api/invites/validate?*', (route) => fulfillJson(route, body, status));
}

async function openValidInvite(page: Page) {
  await mockValidation(page);
  await page.goto('/entrar/token-valido');
  await expect(page.getByRole('heading', { name: 'Você foi convidado para integrar a equipe Empresa Convite como Vendedor/SDR. Defina sua senha de acesso para começar.' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) => fulfillJson(route, { statusCode: 503, message: 'Serviço indisponível' }, 503));
  await page.route('**/api/auth/setup', (route) => fulfillJson(route, { needsSetup: false }));
  await page.route('**/api/auth/me', (route) => fulfillJson(route, { statusCode: 401, message: 'Não autenticado' }, 401));
});

test('exibe skeleton e, após validar, apresenta organização, cargo e e-mail somente informativo', async ({ page }) => {
  const { promise: validationGate, resolve: releaseValidation } = Promise.withResolvers<void>();
  await page.route('**/api/invites/validate?*', async (route) => {
    await validationGate;
    await fulfillJson(route, validation);
  });
  await page.goto('/entrar/token-valido');
  await expect(page.locator('.skeleton-layout')).toBeVisible();
  releaseValidation();
  await expect(page.getByRole('heading', { name: 'Você foi convidado para integrar a equipe Empresa Convite como Vendedor/SDR. Defina sua senha de acesso para começar.' })).toBeVisible();
  await expect(page.getByLabel('E-mail de acesso')).toHaveValue(validation.email);
  await expect(page.getByLabel('E-mail de acesso')).toHaveAttribute('readonly', '');
  const summary = page.getByRole('region', { name: 'Dados liberados no convite' });
  await expect(summary.getByText('Empresa Convite', { exact: true })).toBeVisible();
  await expect(summary.getByText('Vendedor/SDR', { exact: true })).toBeVisible();
});

test('token ausente informa convite inválido sem chamar a validação', async ({ page }) => {
  let validationCalls = 0;
  await page.route('**/api/invites/validate?*', async (route) => {
    validationCalls += 1;
    await fulfillJson(route, validation);
  });
  await page.goto('/entrar');
  await expect(page.getByRole('heading', { name: 'Este convite não é válido' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/login');
  expect(validationCalls).toBe(0);
});

test('404 diferencia convite inválido e oferece CTA para login', async ({ page }) => {
  await mockValidation(page, { statusCode: 404, message: 'Convite inválido', code: 'TOKEN_INVALID' }, 404);
  await page.goto('/entrar/token-invalido');
  await expect(page.getByRole('heading', { name: 'Este convite não é válido' })).toBeVisible();
  await expect(page.getByText('Confira se o link foi copiado por completo ou solicite um novo convite ao responsável.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/login');
});

test('410 informa expiração ou uso anterior e oferece CTA para login', async ({ page }) => {
  await mockValidation(page, { statusCode: 410, message: 'Convite expirado', code: 'TOKEN_EXPIRED' }, 410);
  await page.goto('/entrar/token-expirado');
  await expect(page.getByRole('heading', { name: 'Este convite expirou ou já foi usado' })).toBeVisible();
  await expect(page.getByText('Por segurança, cada link tem validade e uso único. Solicite um novo convite ao responsável.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/login');
});

test('valida senha curta e confirmação divergente inline sem submeter', async ({ page }) => {
  let acceptCalls = 0;
  await page.route('**/api/invites/accept', async (route) => {
    acceptCalls += 1;
    await fulfillJson(route, {}, 201);
  });
  await openValidInvite(page);
  await page.getByLabel('Crie uma senha').fill('curta');
  await page.getByLabel('Confirme a senha').fill('curta');
  await page.getByRole('button', { name: 'Aceitar convite e criar acesso' }).click();
  await expect(page.getByText('A senha deve ter entre 8 e 128 caracteres.')).toBeVisible();
  await page.getByLabel('Crie uma senha').fill('SenhaForte1!');
  await page.getByLabel('Confirme a senha').fill('SenhaDiferente1!');
  await page.getByRole('button', { name: 'Aceitar convite e criar acesso' }).click();
  await expect(page.getByText('A confirmação deve ter entre 8 e 128 caracteres e coincidir com a senha.')).toBeVisible();
  expect(acceptCalls).toBe(0);
});

test('mostra força compreensível e controla a visibilidade das duas senhas', async ({ page }) => {
  await openValidInvite(page);
  const password = page.getByLabel('Crie uma senha');
  const confirmation = page.getByLabel('Confirme a senha');
  const passwordToggle = page.getByRole('button', { name: /^(Mostrar|Ocultar) senha$/ });
  const confirmationToggle = page.getByRole('button', { name: /^(Mostrar|Ocultar) confirmação da senha$/ });
  await expect(passwordToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(confirmationToggle).toHaveAttribute('aria-pressed', 'false');
  await password.fill('SenhaForte1!');
  await expect(page.getByRole('progressbar', { name: 'Força da senha' })).toHaveAttribute('aria-valuetext', 'Forte');
  await passwordToggle.click();
  await expect(passwordToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(password).toHaveAttribute('type', 'text');
  await expect(confirmation).toHaveAttribute('type', 'password');
  await confirmation.fill('SenhaForte1!');
  await confirmationToggle.click();
  await expect(confirmationToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(confirmation).toHaveAttribute('type', 'text');
  await passwordToggle.click();
  await expect(passwordToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(password).toHaveAttribute('type', 'password');
  await expect(confirmation).toHaveAttribute('type', 'text');
});

test('aceita uma única vez, desabilita controles e entra autenticado sem enviar e-mail', async ({ page }) => {
  let authenticated = false;
  let acceptCalls = 0;
  let acceptBody: unknown;
  const { promise: acceptGate, resolve: releaseAccept } = Promise.withResolvers<void>();
  await page.route('**/api/auth/me', (route) => authenticated
    ? fulfillJson(route, acceptedUser)
    : fulfillJson(route, { statusCode: 401, message: 'Não autenticado' }, 401));
  await page.route('**/api/invites/accept', async (route) => {
    acceptCalls += 1;
    acceptBody = route.request().postDataJSON();
    await acceptGate;
    authenticated = true;
    await fulfillJson(
      route,
      { token: 'session-token', user: acceptedUser, maxAge: 3_600_000 },
      201,
      { 'set-cookie': 'avant_session=session-token; HttpOnly; SameSite=Strict; Path=/; Max-Age=3600' },
    );
  });
  await openValidInvite(page);
  await page.getByLabel('Seu nome completo (opcional)').fill('Novo Usuário');
  await page.getByLabel('Crie uma senha').fill('SenhaForte1!');
  await page.getByLabel('Confirme a senha').fill('SenhaForte1!');
  await page.getByRole('button', { name: 'Aceitar convite e criar acesso' }).click();
  const controls = page.locator('.onboarding-form input, .onboarding-form button');
  for (let index = 0; index < await controls.count(); index += 1) {
    await expect(controls.nth(index)).toBeDisabled();
  }
  await page.locator('.onboarding-form').evaluate((form) => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
  releaseAccept();
  await expect(page).toHaveURL(/\/dashboard$/);
  await dismissReleaseAnnouncement(page);
  await expect(page.getByRole('status').filter({ hasText: 'Bem-vindo à equipe Empresa Convite. Seu acesso foi criado com sucesso.' })).toBeVisible();
  expect(acceptBody).toEqual({
    token: 'token-valido',
    password: 'SenhaForte1!',
    confirmPassword: 'SenhaForte1!',
    name: 'Novo Usuário',
  });
  expect(acceptBody).not.toHaveProperty('email');
  expect(acceptBody).not.toHaveProperty('organization');
  expect(acceptBody).not.toHaveProperty('role');
  expect(acceptCalls).toBe(1);
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'avant_session' && cookie.httpOnly)).toBeTruthy();
});

test('não simula autenticação quando a sincronização da sessão falha', async ({ page }) => {
  let accepted = false;
  await page.route('**/api/auth/me', (route) => accepted
    ? fulfillJson(route, { statusCode: 503, message: 'Sessão indisponível' }, 503)
    : fulfillJson(route, { statusCode: 401, message: 'Não autenticado' }, 401));
  await page.route('**/api/invites/accept', async (route) => {
    accepted = true;
    await fulfillJson(route, { token: 'session-token', user: acceptedUser, maxAge: 3_600_000 }, 201);
  });
  await openValidInvite(page);
  await page.getByLabel('Crie uma senha').fill('SenhaForte1!');
  await page.getByLabel('Confirme a senha').fill('SenhaForte1!');
  await page.getByRole('button', { name: 'Aceitar convite e criar acesso' }).click();
  await expect(page.getByRole('heading', { name: 'Não foi possível carregar estes dados' })).toBeVisible();
  await expect(page.getByText('Sessão indisponível')).toBeVisible();
  await expect(page.getByText('Bem-vindo à equipe Empresa Convite. Seu acesso foi criado com sucesso.')).toHaveCount(0);
});

test('mantém o registro de empresa no endpoint legado', async ({ page }) => {
  let legacyCalls = 0;
  let validationCalls = 0;
  const preview: InvitePreviewDto = {
    kind: 'COMPANY',
    email: 'dono@empresa.com.br',
    companyName: 'Empresa Própria',
    tenantName: null,
    roleName: 'Dono',
    teamName: null,
    plan: 'Profissional',
    maxUsers: 10,
    maxDeals: 1000,
    maxFunnels: 3,
    trialDays: 14,
    expiresAt: '2026-12-10T00:00:00.000Z',
  };
  await page.route('**/api/invites/validate?*', async (route) => {
    validationCalls += 1;
    await fulfillJson(route, validation);
  });
  await page.route('**/api/registration/token-empresa', async (route) => {
    legacyCalls += 1;
    await fulfillJson(route, preview);
  });
  await page.goto('/registro/token-empresa');
  await expect(page.getByRole('heading', { name: 'Crie seu acesso ao avantCRM' })).toBeVisible();
  await expect(page.getByText('Empresa Própria', { exact: true })).toBeVisible();
  expect(legacyCalls).toBeGreaterThan(0);
  expect(validationCalls).toBe(0);
});
