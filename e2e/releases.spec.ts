import { expect, test, type Page } from '@playwright/test';
import type { ReleaseFeedDto, UserDto } from '../packages/contracts/src';

const password = 'avant2026';

async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test('lê a baseline pela jornada de Novidades sem compartilhar leitura entre usuários', async ({ page }) => {
  await login(page, 'mariana@avant.com.br');

  const drawer = page.getByRole('dialog', { name: 'Versão 0.1.0', exact: true });
  await expect(drawer).toBeVisible();
  await drawer.getByRole('link', { name: 'Ver todas as novidades', exact: true }).click();

  await expect(page).toHaveURL(/\/novidades\?release=0\.1\.0$/);
  await expect(page.getByRole('heading', { name: 'Novidades', exact: true })).toBeVisible();
  const deepLinkedRelease = page.locator('[data-release-version="0.1.0"]');
  await expect(deepLinkedRelease).toHaveClass(/is-highlighted/);
  await expect(deepLinkedRelease).toBeFocused();

  await page.getByRole('button', { name: 'Correções', exact: true }).click();
  await expect(page.locator('.release-category-fix')).toHaveCount(1);
  await expect(page.locator('.release-category-feature')).toHaveCount(0);
  await page.getByRole('button', { name: 'Melhorias', exact: true }).click();
  await expect(page.locator('.release-category-improvement')).toHaveCount(1);
  await page.getByRole('button', { name: 'Novidades', exact: true }).click();
  await expect(page.locator('.release-category-feature')).toHaveCount(1);
  await page.getByRole('button', { name: 'Segurança', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nenhuma versão nesta categoria', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Todas', exact: true }).click();
  await expect(page.locator('.release-category')).toHaveCount(3);

  await expect.poll(async () => {
    const response = await page.request.get('/api/releases');
    expect(response.ok()).toBeTruthy();
    const feed = (await response.json()) as ReleaseFeedDto;
    return feed.unreadCount;
  }).toBe(0);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Novidades', exact: true })).toBeVisible();
  await expect(drawer).toHaveCount(0);
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(drawer).toHaveCount(0);

  const otherLogin = await page.request.post('/api/auth/login', {
    data: { email: 'bruno@avant.com.br', password },
  });
  expect(otherLogin.ok()).toBeTruthy();
  const otherUser = (await otherLogin.json()) as UserDto;
  expect(otherUser.email).toBe('bruno@avant.com.br');

  const otherResponse = await page.request.get('/api/releases');
  expect(otherResponse.ok()).toBeTruthy();
  const otherFeed = (await otherResponse.json()) as ReleaseFeedDto;
  expect(otherFeed.releases.find((release) => release.version === '0.1.0')?.readAt).toBeNull();
  expect(otherFeed.unreadCount).toBeGreaterThan(0);
});
