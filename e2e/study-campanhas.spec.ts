import { expect, test } from '@playwright/test';
import { dismissReleaseAnnouncement } from './helpers';

test('capture campaign UI study screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill('limawebvision@gmail.com');
  await page.getByLabel('Senha', { exact: true }).fill('12345678');
  const loginResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/api/auth/login') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  expect((await loginResponsePromise).ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/dashboard$/);
  
  // 1. Main campaigns view
  await page.getByTestId('campaigns-link').click();
  await expect(page).toHaveURL(/\/campanhas$/);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'ui-study-campanhas/01-campaigns-main.png', fullPage: true });

  // 2. KPI strip & filters
  await page.screenshot({ path: 'ui-study-campanhas/02-kpi-filters.png', clip: { x: 250, y: 60, width: 1150, height: 260 } });

  // 3. Campaign creation wizard sheet
  await page.getByRole('button', { name: 'Nova campanha', exact: true }).click();
  // Check if we need connection creation first
  const createConnBtn = page.getByRole('button', { name: 'Criar primeira conexão', exact: true });
  if (await createConnBtn.isVisible()) {
    await createConnBtn.click();
    const connectionDialog = page.getByRole('dialog', { name: 'Nova conexão Baileygate' });
    await connectionDialog.getByLabel('Nome', { exact: true }).fill('Baileygate teste');
    await connectionDialog.getByLabel('Instância', { exact: true }).fill('test');
    await connectionDialog.getByLabel('URL base', { exact: true }).fill('http://127.0.0.1:3999');
    await connectionDialog.getByLabel('API Key', { exact: true }).fill('playwright-fake-key');
    await connectionDialog.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(connectionDialog).toBeHidden();
  }

  // Wizard step 1: Details
  await page.locator('#campaign-name').fill('Prospecção UI Study');
  await page.screenshot({ path: 'ui-study-campanhas/03-campaign-wizard.png', fullPage: true });

  // Go to step 2: CSV & recipients
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await page.locator('#csv-file').setInputFiles({
    name: 'leads.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('nome,telefone,cidade\n"Ana Silva",11999999999,Porto Alegre\nBruno,11888888888,Curitiba'),
  });
  await page.getByRole('button', { name: 'Visualizar amostra', exact: true }).click();
  await page.locator('#phone-column').selectOption('telefone');
  await expect(page.getByText('Ana Silva', { exact: true })).toBeVisible();
  
  // 5. Recipient review / message preview
  await page.screenshot({ path: 'ui-study-campanhas/05-recipient-review.png', fullPage: true });

  // Complete wizard to get a campaign in list
  await page.locator('#daily-limit').fill('5');
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await page.getByPlaceholder('Ex: Olá {{nome}}, tudo bem?').fill('Olá {{nome}} de {{cidade}}');
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await page.getByRole('button', { name: 'Criar e iniciar', exact: true }).click();

  // 4. Campaign detail sheet / drawer
  const detail = page.getByTestId('campaign-detail-drawer');
  await expect(detail).toBeVisible();
  await page.screenshot({ path: 'ui-study-campanhas/04-campaign-sheet.png', fullPage: true });
});
