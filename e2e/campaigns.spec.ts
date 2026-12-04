import { expect, test } from '@playwright/test';
import type { CampaignDto, ContactDto } from '../packages/contracts/src';
import { dismissReleaseAnnouncement } from './helpers';

test('cria campanha Baileygate por CSV sem criar contatos e permite pausar e editar', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill('carla@avant.com.br');
  await page.getByLabel('Senha', { exact: true }).fill('avant2026');
  const loginResponsePromise = page.waitForResponse((response) =>
    response.url().endsWith('/api/auth/login') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  expect((await loginResponsePromise).ok()).toBeTruthy();
  await expect(page).toHaveURL(/\/dashboard$/);
  await dismissReleaseAnnouncement(page);

  const contactsBefore = await page.request.get('/api/contacts');
  expect(contactsBefore.ok()).toBeTruthy();
  const contactCount = (await contactsBefore.json() as ContactDto[]).length;

  await page.getByTestId('campaigns-link').click();
  await expect(page).toHaveURL(/\/campanhas$/);
  await page.getByRole('button', { name: 'Nova campanha', exact: true }).click();
  await page.getByRole('button', { name: 'Criar primeira conexão', exact: true }).click();

  const connectionDialog = page.getByRole('dialog', { name: 'Nova conexão Baileygate' });
  await connectionDialog.getByLabel('Nome', { exact: true }).fill('Baileygate teste');
  await connectionDialog.getByLabel('Instância', { exact: true }).fill('test');
  await connectionDialog.getByLabel('URL base', { exact: true }).fill('http://127.0.0.1:3999');
  await connectionDialog.getByLabel('API Key', { exact: true }).fill('playwright-fake-key');
  const connectionResponse = page.waitForResponse((response) =>
    response.url().endsWith('/api/channel-connections') && response.request().method() === 'POST');
  await connectionDialog.getByRole('button', { name: 'Salvar', exact: true }).click();
  expect((await connectionResponse).status()).toBe(201);
  await expect(connectionDialog).toBeHidden();
  expect(await page.locator('#campaign-connection').inputValue()).not.toBe('');

  await page.locator('#campaign-name').fill('Prospecção CSV E2E');
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await page.locator('#csv-file').setInputFiles({
    name: 'leads.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('nome,telefone,cidade\n"Ana, Silva",11999999999,Porto Alegre\nBruno,11888888888,Curitiba'),
  });
  const previewResponse = page.waitForResponse((response) =>
    response.url().endsWith('/api/campaigns/csv-preview') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Visualizar amostra', exact: true }).click();
  expect((await previewResponse).ok()).toBeTruthy();
  await page.locator('#phone-column').selectOption('telefone');
  await expect(page.getByText('Ana, Silva', { exact: true })).toBeVisible();
  await page.locator('#daily-limit').fill('2');
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();

  await page.getByPlaceholder('Ex: Olá {{nome}}, tudo bem?').fill('Olá {{nome}} de {{cidade}}');
  await page.getByRole('button', { name: 'Adicionar variante', exact: true }).click();
  await page.locator('textarea').nth(1).fill('Oi {{nome}}, tudo bem?');
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();

  const createResponse = page.waitForResponse((response) =>
    response.url().endsWith('/api/campaigns') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Criar e iniciar', exact: true }).click();
  expect((await createResponse).status()).toBe(201);

  const detail = page.getByTestId('campaign-detail-drawer');
  await expect(detail).toBeVisible();
  await expect(detail).toContainText('Prospecção CSV E2E');
  await expect(detail).toContainText('5511999999999@s.whatsapp.net');
  await expect(detail).toContainText('5511888888888@s.whatsapp.net');
  await expect(detail).toContainText('Pendente');

  const pauseResponse = page.waitForResponse((response) =>
    response.url().includes('/api/campaigns/') && response.url().endsWith('/pause'));
  await detail.getByRole('button', { name: 'Pausar', exact: true }).click();
  expect((await pauseResponse).ok()).toBeTruthy();
  await expect(detail.getByRole('button', { name: 'Retomar', exact: true })).toBeVisible();

  await detail.getByRole('button', { name: 'Editar', exact: true }).click();
  await detail.locator('#edit-limit').fill('3');
  const updateResponse = page.waitForResponse((response) =>
    response.url().includes('/api/campaigns/') && response.request().method() === 'PATCH');
  await detail.getByRole('button', { name: 'Salvar', exact: true }).click();
  expect((await updateResponse).ok()).toBeTruthy();

  const campaignId = new URL(page.url()).searchParams.get('detail');
  expect(campaignId).not.toBeNull();
  const campaignResponse = await page.request.get(`/api/campaigns/${campaignId}`);
  const campaign = await campaignResponse.json() as CampaignDto;
  expect(campaign.dailyLimit).toBe(3);
  expect(campaign.status).toBe('paused');
  expect(campaign.stats.total).toBe(2);
  expect(campaign.stats.pending).toBe(2);
  expect(campaign.stats.sent).toBe(0);

  const contactsAfter = await page.request.get('/api/contacts');
  expect((await contactsAfter.json() as ContactDto[]).length).toBe(contactCount);
  await page.screenshot({ path: '.artifacts/campaigns-detail.png', fullPage: true });
});
