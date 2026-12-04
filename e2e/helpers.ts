import { expect, type Page } from '@playwright/test';

async function waitForReleasesReady(page: Page): Promise<void> {
  await page.locator('.app-canvas[data-releases-ready="true"]').waitFor({ state: 'visible', timeout: 30_000 });
}

/**
 * Dispensa o drawer de anúncio de release (data-testid="release-announcement")
 * clicando no botão "Fechar painel" e esperando desaparecer.
 * Deve ser chamado após navegações autenticadas que podem apresentar o drawer.
 */
export async function dismissReleaseAnnouncement(page: Page): Promise<void> {
  await waitForReleasesReady(page);

  const drawer = page.getByTestId('release-announcement');

  if (await drawer.isVisible()) {
    const closeButton = drawer.getByRole('button', { name: 'Fechar painel', exact: true });
    await expect(closeButton).toBeVisible();
    await closeButton.click();
    await expect(drawer).toBeHidden();
  }
}
