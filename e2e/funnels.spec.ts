import { expect, test, type Locator, type Page } from '@playwright/test';
import { createStageSchema } from '../packages/contracts/src';
import type {
  ChecklistCatalogDto,
  CompanyDto,
  ContactDto,
  CreateDealInput,
  DealDto,
  FunnelConfigDto,
  FunnelDto,
  InviteDto,
  StageDto,
} from '../packages/contracts/src';
import { dismissReleaseAnnouncement } from './helpers';

const password = 'avant2026';

async function login(page: Page, email: string, secret = password) {
  await page.goto('/login');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await dismissReleaseAnnouncement(page);
}

async function getJson<T>(page: Page, path: string): Promise<T> {
  const response = await page.request.get(path);
  expect(response.ok(), `GET ${path} respondeu ${response.status()}`).toBeTruthy();
  return (await response.json()) as T;
}

async function openFunnel(page: Page, email = 'carla@avant.com.br') {
  await login(page, email);
  const funnelsResponse = page.waitForResponse(
    (response) => response.url().endsWith('/api/funnels') && response.request().method() === 'GET',
  );
  await page.goto('/funnel');
  expect((await funnelsResponse).ok()).toBeTruthy();
  await expect(page.getByTestId('funnel-select')).toBeVisible();
}

async function openCreateDrawer(page: Page) {
  await page.getByRole('button', { name: 'Novo negócio', exact: true }).click();
  const drawer = page.getByTestId('create-deal-drawer');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText('Passo 1 de 3 · Quem é a empresa contratante?', { exact: true })).toBeVisible();
  await expect(drawer.getByRole('button', { name: '← Voltar', exact: true })).toHaveCount(0);
  await expectCurrentStep(drawer, 'Empresa');
  return drawer;
}

async function expectCurrentStep(drawer: Locator, step: 'Empresa' | 'Contato' | 'Negócio') {
  const stepper = drawer.getByRole('list', { name: 'Etapas do novo negócio', exact: true });
  await expect(stepper.getByRole('listitem')).toHaveCount(3);
  await expect(stepper.getByRole('listitem').filter({ hasText: step })).toHaveAttribute('aria-current', 'step');
}

async function chooseExistingCompany(drawer: Locator, companyName: string) {
  await drawer.getByLabel('Buscar empresa', { exact: true }).fill(companyName);
  const companies = drawer.getByRole('list', { name: 'Empresas encontradas', exact: true });
  await expect(companies.getByRole('button')).toHaveCount(1);
  await companies.getByRole('button').filter({ hasText: companyName }).click();
}

async function chooseExistingContact(drawer: Locator, contactName: string) {
  const contacts = drawer.getByRole('list', { name: 'Contatos da empresa', exact: true });
  await drawer.getByLabel('Buscar contato', { exact: true }).fill(contactName);
  await expect(contacts.getByRole('button')).toHaveCount(1);
  await contacts.getByRole('button').filter({ hasText: contactName }).click();
}

async function advanceExistingToDeal(drawer: Locator) {
  await chooseExistingCompany(drawer, 'Alpha Logística Ltda');
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  await expectCurrentStep(drawer, 'Contato');
  await chooseExistingContact(drawer, 'Roberto Prado');
  await drawer.getByRole('button', { name: 'Avançar para Negócio →', exact: true }).click();
  await expectCurrentStep(drawer, 'Negócio');
}

async function expectAllWithoutHorizontalOverflow(locator: Locator) {
  const dimensions = await locator.evaluateAll((elements) => elements
    .filter((element) => getComputedStyle(element).visibility !== 'hidden' && element.getClientRects().length > 0)
    .map((element) => ({
      label: element.tagName,
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    })));
  for (const item of dimensions) {
    expect(item.scrollWidth, `${item.label} não deve ter overflow horizontal`).toBeLessThanOrEqual(item.clientWidth);
  }
}

async function expectDrawerInsideViewport(drawer: Locator, viewport: { width: number; height: number }) {
  const box = await drawer.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height + 1);
}

test('seletor mantém trigger coeso e contagens da API, inclusive sem permissão de configuração', async ({ page }) => {
  await openFunnel(page);
  const funnels = await getJson<FunnelDto[]>(page, '/api/funnels');
  expect(funnels.length).toBeGreaterThan(1);
  const select = page.getByTestId('funnel-select');
  const trigger = select.locator('..');
  const dot = trigger.locator('.funnel-select__dot');
  const chevron = trigger.locator('.funnel-select__chevron');
  await expect(dot).toHaveCount(1);
  await expect(chevron).toHaveCount(1);
  await expect(dot).toHaveCSS('pointer-events', 'none');
  await expect(chevron).toHaveCSS('pointer-events', 'none');

  const selectBox = await select.boundingBox();
  const dotBox = await dot.boundingBox();
  const chevronBox = await chevron.boundingBox();
  expect(selectBox).not.toBeNull();
  expect(dotBox).not.toBeNull();
  expect(chevronBox).not.toBeNull();
  for (const ornament of [dotBox!, chevronBox!]) {
    expect(ornament.x).toBeGreaterThanOrEqual(selectBox!.x);
    expect(ornament.y).toBeGreaterThanOrEqual(selectBox!.y);
    expect(ornament.x + ornament.width).toBeLessThanOrEqual(selectBox!.x + selectBox!.width);
    expect(ornament.y + ornament.height).toBeLessThanOrEqual(selectBox!.y + selectBox!.height);
  }

  const expectedOptions = funnels.map((funnel) => ({
    value: funnel.id,
    label: `${funnel.name} · ${funnel.openDeals} ${funnel.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}`,
  }));
  expect(await select.locator('option').evaluateAll((options) => options.map((option) => ({
    value: (option as HTMLOptionElement).value,
    label: option.textContent,
  })))).toEqual(expectedOptions);
  const initial = funnels.find((funnel) => funnel.id === 'f-regiao') ?? funnels[0]!;
  const next = funnels.find((funnel) => funnel.id !== initial.id)!;
  await expect(select).toHaveValue(initial.id);
  await expect(select).toHaveAttribute('title', expectedOptions.find((option) => option.value === initial.id)!.label);
  await select.selectOption(next.id);
  await expect(select).toHaveValue(next.id);
  await expect(page.getByRole('region', { name: `Funil ${next.name}`, exact: true })).toBeVisible();

  await page.context().clearCookies();
  await openFunnel(page, 'lucas@avant.com.br');
  const scopedFunnels = await getJson<FunnelDto[]>(page, '/api/funnels');
  await expect(page.getByRole('button', { name: 'Configurar funis', exact: true })).toHaveCount(0);
  await expect(page.getByTestId('funnel-config-drawer')).toHaveCount(0);
  await expect(select).toBeVisible();
  expect(await select.locator('option').evaluateAll((options) => options.map((option) => ({
    value: (option as HTMLOptionElement).value,
    label: option.textContent,
  })))).toEqual(scopedFunnels.map((funnel) => ({
    value: funnel.id,
    label: `${funnel.name} · ${funnel.openDeals} ${funnel.openDeals === 1 ? 'negócio aberto' : 'negócios abertos'}`,
  })));
});

test('wizard com empresa e contato existentes envia BRL e etapa inicial corretos', async ({ page }) => {
  await openFunnel(page);
  const funnels = await getJson<FunnelDto[]>(page, '/api/funnels');
  const funnel = funnels.find((item) => item.id === 'f-regiao')!;
  const stages = [...funnel.stages].sort((a, b) => a.position - b.position);
  const targetStage = stages[1]!;
  expect(targetStage.id).not.toBe(stages[0]!.id);
  const initialDeals = await getJson<DealDto[]>(page, '/api/deals');

  let drawer = await openCreateDrawer(page);
  await chooseExistingCompany(drawer, 'Alpha Logística Ltda');
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  await expectCurrentStep(drawer, 'Contato');
  await drawer.getByRole('button', { name: 'Fechar painel', exact: true }).click();
  drawer = await openCreateDrawer(page);
  await expect(drawer.getByRole('button', { name: 'Cancelar', exact: true })).toBeVisible();

  await chooseExistingCompany(drawer, 'Alpha Logística Ltda');
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  await expectCurrentStep(drawer, 'Contato');
  const contacts = drawer.getByRole('list', { name: 'Contatos da empresa', exact: true });
  await expect(contacts.getByRole('button')).toHaveCount(1);
  await expect(contacts).toContainText('Roberto Prado');
  await expect(contacts).not.toContainText('Fernanda Dias');
  await drawer.getByLabel('Buscar contato', { exact: true }).fill('Fernanda Dias');
  await expect(contacts.getByText('Nenhum contato encontrado para esta empresa.', { exact: true })).toBeVisible();
  await chooseExistingContact(drawer, 'Roberto Prado');
  await drawer.getByRole('button', { name: 'Avançar para Negócio →', exact: true }).click();
  await expectCurrentStep(drawer, 'Negócio');

  await drawer.getByRole('combobox', { name: 'Funil', exact: true }).selectOption(funnel.id);
  await drawer.getByRole('combobox', { name: 'Etapa inicial', exact: true }).selectOption(targetStage.id);
  await drawer.getByLabel('Nome do negócio', { exact: true }).fill('Negócio E2E existente');
  await drawer.getByLabel('Valor', { exact: true }).fill('123456');
  await expect(drawer.getByLabel('Valor', { exact: true })).toHaveValue('R$\u00a01.234,56');
  await drawer.getByRole('combobox', { name: 'Canal', exact: true }).selectOption('Indicação');
  const dealResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/deals') && response.request().method() === 'POST',
  );
  await drawer.getByRole('button', { name: 'Criar negócio', exact: true }).click();
  const dealResponse = await dealResponsePromise;
  expect(dealResponse.ok()).toBeTruthy();
  const input = dealResponse.request().postDataJSON() as CreateDealInput;
  expect(input).toEqual({
    title: 'Negócio E2E existente',
    valueCents: 123456,
    contactId: 'c-1',
    funnelId: funnel.id,
    stageId: targetStage.id,
    channel: 'Indicação',
  });
  expect(Number.isInteger(input.valueCents)).toBeTruthy();
  const created = (await dealResponse.json()) as DealDto;
  await expect(drawer).toHaveCount(0);
  const select = page.getByTestId('funnel-select');
  await select.selectOption(created.funnelId);
  const updatedLabel = `${funnel.name} · ${funnel.openDeals + 1} ${funnel.openDeals + 1 === 1 ? 'negócio aberto' : 'negócios abertos'}`;
  await expect(select.locator(`option[value="${created.funnelId}"]`)).toHaveText(updatedLabel);
  await expect(select).toHaveAttribute('title', updatedLabel);
  const card = page.getByTestId(`stage-${targetStage.id}`).getByTestId(`deal-card-${created.id}`);
  await expect(card).toBeVisible();
  await expect(card).toContainText('Negócio E2E existente');
  expect((await getJson<DealDto[]>(page, '/api/deals')).length).toBe(initialDeals.length + 1);
});

test('wizard cria empresa e contato uma vez, preserva estado e impede negócio duplicado', async ({ page }) => {
  await openFunnel(page);
  const initialDeals = await getJson<DealDto[]>(page, '/api/deals');
  const requests = { companies: 0, contacts: 0, deals: 0 };
  page.on('request', (request) => {
    if (request.method() !== 'POST') return;
    if (request.url().endsWith('/api/companies')) requests.companies++;
    if (request.url().endsWith('/api/contacts')) requests.contacts++;
    if (request.url().endsWith('/api/deals')) requests.deals++;
  });

  const drawer = await openCreateDrawer(page);
  await drawer.getByRole('button', { name: 'Cadastrar nova empresa', exact: true }).click();
  await drawer.getByLabel('Razão social', { exact: true }).fill('Empresa Wizard QA Ltda');
  await drawer.getByLabel('CNPJ', { exact: true }).fill('123');
  await drawer.getByLabel('Segmento', { exact: true }).fill('Serviços QA');
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  expect(await drawer.getByLabel('CNPJ', { exact: true }).evaluate((input) => (input as HTMLInputElement).validity.tooShort)).toBeTruthy();
  await expect(drawer.getByLabel('Razão social', { exact: true })).toHaveValue('Empresa Wizard QA Ltda');
  await expect(drawer.getByLabel('Segmento', { exact: true })).toHaveValue('Serviços QA');
  expect(requests.companies).toBe(0);

  await drawer.getByLabel('CNPJ', { exact: true }).fill('98.765.432/0001-10');
  const companyResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/companies') && response.request().method() === 'POST',
  );
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  const companyResponse = await companyResponsePromise;
  expect(companyResponse.ok()).toBeTruthy();
  const company = (await companyResponse.json()) as CompanyDto;
  await expectCurrentStep(drawer, 'Contato');
  expect(requests.companies).toBe(1);

  await drawer.getByLabel('Nome', { exact: true }).fill('Contato Wizard QA');
  await drawer.getByLabel('Cargo', { exact: true }).fill('Diretor de QA');
  await drawer.getByLabel('E-mail (opcional)', { exact: true }).fill('contato.wizard.qa@example.com');
  await drawer.getByLabel('Telefone', { exact: true }).fill('(11) 90000-2026');
  await drawer.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('Lead');
  await drawer.getByRole('button', { name: '← Voltar', exact: true }).click();
  await expectCurrentStep(drawer, 'Empresa');
  const selectedCompany = drawer.getByRole('list', { name: 'Empresas encontradas', exact: true })
    .getByRole('button').filter({ hasText: company.razao });
  await expect(selectedCompany).toHaveAttribute('aria-pressed', 'true');
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  await expectCurrentStep(drawer, 'Contato');
  await expect(drawer.getByLabel('Nome', { exact: true })).toHaveValue('Contato Wizard QA');
  await expect(drawer.getByLabel('E-mail (opcional)', { exact: true })).toHaveValue('contato.wizard.qa@example.com');
  expect(requests.companies).toBe(1);
  expect(requests.contacts).toBe(0);

  const contactResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/contacts') && response.request().method() === 'POST',
  );
  await drawer.getByRole('button', { name: 'Avançar para Negócio →', exact: true }).click();
  const contactResponse = await contactResponsePromise;
  expect(contactResponse.ok()).toBeTruthy();
  const contact = (await contactResponse.json()) as ContactDto;
  expect(contact.companyPjId).toBe(company.id);
  await expectCurrentStep(drawer, 'Negócio');
  expect(requests.contacts).toBe(1);

  await drawer.getByRole('button', { name: '← Voltar', exact: true }).click();
  const selectedContact = drawer.getByRole('list', { name: 'Contatos da empresa', exact: true })
    .getByRole('button').filter({ hasText: contact.name });
  await expect(selectedContact).toHaveAttribute('aria-pressed', 'true');
  await drawer.getByRole('button', { name: '← Voltar', exact: true }).click();
  await expect(selectedCompany).toHaveAttribute('aria-pressed', 'true');
  await drawer.getByRole('button', { name: 'Avançar para Contato →', exact: true }).click();
  await expect(selectedContact).toHaveAttribute('aria-pressed', 'true');
  await drawer.getByRole('button', { name: 'Avançar para Negócio →', exact: true }).click();
  await expectCurrentStep(drawer, 'Negócio');
  expect(requests.companies).toBe(1);
  expect(requests.contacts).toBe(1);

  await drawer.getByLabel('Nome do negócio', { exact: true }).fill('Negócio Wizard QA único');
  await drawer.getByLabel('Valor', { exact: true }).fill('50000');
  const dealResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/deals') && response.request().method() === 'POST',
  );
  await drawer.getByRole('button', { name: 'Criar negócio', exact: true }).dblclick();
  const dealResponse = await dealResponsePromise;
  expect(dealResponse.ok()).toBeTruthy();
  const input = dealResponse.request().postDataJSON() as CreateDealInput;
  expect(input.contactId).toBe(contact.id);
  expect(input.valueCents).toBe(50000);
  const created = (await dealResponse.json()) as DealDto;
  expect(created.contact.companyPjId).toBe(company.id);
  await expect(drawer).toHaveCount(0);
  expect(requests.deals).toBe(1);
  expect((await getJson<DealDto[]>(page, '/api/deals')).filter((deal) => deal.title === 'Negócio Wizard QA único')).toHaveLength(1);
  expect((await getJson<DealDto[]>(page, '/api/deals')).length).toBe(initialDeals.length + 1);
  expect((await getJson<CompanyDto[]>(page, '/api/companies')).filter((item) => item.cnpj === company.cnpj)).toHaveLength(1);
  expect((await getJson<ContactDto[]>(page, '/api/contacts')).filter((item) => item.email === contact.email)).toHaveLength(1);
});

test('configurador persiste etapa, condição manual e requisito após recarregar', async ({ page }) => {
  await openFunnel(page);
  await page.getByRole('button', { name: 'Configurar funis', exact: true }).click();
  const drawer = page.getByTestId('funnel-config-drawer');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: /Comercial Região/ }).click();
  const createStageForm = drawer.getByRole('button', { name: 'Adicionar etapa', exact: true }).locator('..');
  await createStageForm.getByLabel('Nome da etapa', { exact: true }).fill('Etapa QA Config');
  const stageResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/funnels/f-regiao/stages') && response.request().method() === 'POST',
  );
  await drawer.getByRole('button', { name: 'Adicionar etapa', exact: true }).click();
  const stageResponse = await stageResponsePromise;
  expect(stageResponse.ok()).toBeTruthy();
  const stage = (await stageResponse.json()) as StageDto;

  const description = drawer.getByLabel('Descrição', { exact: true });
  const key = drawer.getByRole('textbox', { name: /^Chave\s/ });
  await description.fill('NDA assinado');
  await expect(key).toHaveValue('nda_assinado');
  await expect(drawer.locator('.funnel-key-preview')).toContainText('nda_assinado');
  await key.fill('nda_qa_manual');
  await description.fill('NDA assinado QA');
  await expect(key).toHaveValue('nda_qa_manual');
  await expect(drawer.locator('.funnel-key-preview')).toContainText('nda_qa_manual');
  const catalogResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith('/api/checklist-catalog') && response.request().method() === 'POST',
  );
  await drawer.getByRole('button', { name: 'Criar condição', exact: true }).click();
  const catalogResponse = await catalogResponsePromise;
  expect(catalogResponse.ok()).toBeTruthy();
  const condition = (await catalogResponse.json()) as ChecklistCatalogDto;
  expect(condition.key).toBe('nda_qa_manual');
  expect(condition.label).toBe('NDA assinado QA');

  const requirement = drawer.getByRole('checkbox', { name: /NDA assinado QA/ });
  const requirementResponsePromise = page.waitForResponse(
    (response) => response.url().endsWith(`/api/stages/${stage.id}`) && response.request().method() === 'PATCH',
  );
  await requirement.click();
  const requirementResponse = await requirementResponsePromise;
  expect(requirementResponse.ok()).toBeTruthy();
  expect(requirementResponse.request().postDataJSON()).toEqual({ reqs: ['nda_qa_manual'] });
  await expect(requirement).toBeChecked();

  await page.reload();
  await expect(page.getByTestId('funnel-select')).toBeVisible();
  const config = await getJson<FunnelConfigDto[]>(page, '/api/funnels/config');
  const persistedStage = config.find((funnel) => funnel.id === 'f-regiao')?.stages.find((item) => item.id === stage.id);
  expect(persistedStage?.name).toBe('Etapa QA Config');
  expect(persistedStage?.reqs).toEqual([{ key: 'nda_qa_manual', label: 'NDA assinado QA' }]);
  const catalog = await getJson<ChecklistCatalogDto[]>(page, '/api/checklist-catalog');
  expect(catalog.filter((item) => item.key === 'nda_qa_manual')).toHaveLength(1);

  await page.getByRole('button', { name: 'Configurar funis', exact: true }).click();
  await drawer.getByRole('button', { name: /Comercial Região/ }).click();
  await drawer.locator('.funnel-stage-select').filter({ hasText: 'Etapa QA Config' }).click();
  await expect(drawer.getByRole('checkbox', { name: /NDA assinado QA/ })).toBeChecked();
});

test('retry de funil padrão reutiliza o funil e cria apenas etapas ausentes', async ({ page }) => {
  await login(page, 'carla@avant.com.br');
  const inviteResponse = await page.request.post('/api/platform/invites', {
    data: {
      kind: 'COMPANY',
      email: 'retry.funnel.qa@example.com',
      companyName: 'Tenant Retry Funil QA',
      cnpj: '77.888.999/0001-66',
      plan: 'Starter',
      maxUsers: 5,
      maxDeals: 50,
      maxFunnels: 2,
      trialDays: 14,
    },
  });
  expect(inviteResponse.ok()).toBeTruthy();
  const invite = (await inviteResponse.json()) as InviteDto;
  await page.context().clearCookies();
  await page.goto(`/registro/${invite.token}`);
  await page.getByLabel('Seu nome completo', { exact: true }).fill('Responsável Retry QA');
  await page.getByLabel('Crie uma senha', { exact: true }).fill('SenhaE2E2026!');
  await page.getByLabel('Confirme a senha', { exact: true }).fill('SenhaE2E2026!');
  await page.getByRole('button', { name: 'Ativar empresa e criar acesso', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(page, invite.email, 'SenhaE2E2026!');
  await page.goto('/funnel');
  await expect(page.getByText('Nenhum funil disponível', { exact: true })).toBeVisible();
  expect(await getJson<FunnelDto[]>(page, '/api/funnels')).toEqual([]);

  let funnelPosts = 0;
  let stageAttempts = 0;
  const attemptedStageNames: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/api/funnels')) funnelPosts++;
  });
  await page.route('**/api/funnels/*/stages', async (route) => {
    stageAttempts++;
    const stageInput = createStageSchema.parse(route.request().postDataJSON());
    attemptedStageNames.push(stageInput.name);
    if (stageAttempts === 3) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ statusCode: 500, message: 'Falha injetada E2E na etapa' }),
      });
      return;
    }
    await route.continue();
  });

  await page.getByRole('heading', { name: 'Nenhum funil disponível', exact: true }).locator('..')
    .getByRole('button', { name: 'Configurar funis', exact: true }).click();
  const drawer = page.getByTestId('funnel-config-drawer');
  const funnelResponsePromise = page.waitForResponse(
    (response) => new URL(response.url()).pathname.endsWith('/api/funnels') && response.request().method() === 'POST',
  );
  const failureResponsePromise = page.waitForResponse(
    (response) => response.url().includes('/stages') && response.status() === 500,
  );
  await drawer.getByRole('button', { name: 'Criar funil padrão', exact: true }).click();
  const funnelResponse = await funnelResponsePromise;
  expect(funnelResponse.ok()).toBeTruthy();
  const funnel = (await funnelResponse.json()) as FunnelDto;
  expect((await failureResponsePromise).status()).toBe(500);
  await expect(drawer.getByRole('alert')).toContainText('Falha injetada E2E na etapa');
  const partialConfig = await getJson<FunnelConfigDto[]>(page, '/api/funnels/config');
  expect(partialConfig).toHaveLength(1);
  expect(partialConfig[0]!.id).toBe(funnel.id);
  expect(partialConfig[0]!.stages.map((stage) => stage.name)).toEqual(['Prospecção', 'Diagnóstico']);

  await drawer.getByRole('button', { name: 'Continuar criando funil padrão', exact: true }).click();
  await expect(drawer.locator('.funnel-stage-select')).toHaveCount(4);
  const completedConfig = await getJson<FunnelConfigDto[]>(page, '/api/funnels/config');
  expect(completedConfig).toHaveLength(1);
  expect(completedConfig[0]!.id).toBe(funnel.id);
  expect(completedConfig[0]!.stages.map((stage) => stage.name)).toEqual([
    'Prospecção',
    'Diagnóstico',
    'Proposta Enviada',
    'Fechamento',
  ]);
  expect(funnelPosts).toBe(1);
  expect(stageAttempts).toBe(5);
  expect(attemptedStageNames).toEqual([
    'Prospecção',
    'Diagnóstico',
    'Proposta Enviada',
    'Proposta Enviada',
    'Fechamento',
  ]);
});

test.describe('deep links de configuração', () => {
  test('abre o configurador com permissão e consome o parâmetro', async ({ page }) => {
    test.setTimeout(300_000);
    await login(page, 'carla@avant.com.br');

    await page.goto('/funnel?configure=true');
    await expect(page.getByTestId('funnel-config-drawer')).toBeVisible();
    await expect(page.getByTestId('create-deal-drawer')).toHaveCount(0);
    await expect(page).toHaveURL(/\/funnel$/);
    await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();
    await page.goBack();
    await dismissReleaseAnnouncement(page);
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('abre a criação com permissão e consome o parâmetro', async ({ page }) => {
    test.setTimeout(300_000);
    await login(page, 'carla@avant.com.br');

    await page.goto('/funnel?create=true');
    await expect(page.getByTestId('create-deal-drawer')).toBeVisible();
    await expect(page.getByTestId('funnel-config-drawer')).toHaveCount(0);
    await expect(page).toHaveURL(/\/funnel$/);
    await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();
    await page.goBack();
    await dismissReleaseAnnouncement(page);
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('deal tem precedência sobre criação, configuração e funil', async ({ page }) => {
    test.setTimeout(300_000);
    await login(page, 'carla@avant.com.br');

    await page.goto('/funnel?deal=d-101&create=true&configure=true&funnel=f-expansao');
    await expect(page.getByTestId('deal-drawer')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('create-deal-drawer')).toHaveCount(0);
    await expect(page.getByTestId('funnel-config-drawer')).toHaveCount(0);
    await expect(page).toHaveURL(/\/funnel\?deal=d-101$/);
    await expect(page.getByTestId('funnel-select')).toHaveValue('f-regiao');
    await page.getByRole('button', { name: 'Fechar painel', exact: true }).click();
  });

  test('preserva funil e deal existentes no contexto', async ({ page }) => {
    test.setTimeout(300_000);
    await login(page, 'carla@avant.com.br');

    await page.goto('/funnel?funnel=f-expansao');
    await expect(page.getByTestId('funnel-select')).toHaveValue('f-expansao');
    await expect(page).toHaveURL(/\/funnel\?funnel=f-expansao$/);
    await page.goto('/funnel?deal=d-101');
    await expect(page.getByTestId('deal-drawer')).toBeVisible({ timeout: 60_000 });
    await expect(page).toHaveURL(/\/funnel\?deal=d-101$/);
  });

  test('não abre o configurador sem permissão e consome o parâmetro', async ({ page }) => {
    test.setTimeout(300_000);
    await page.context().clearCookies();
    await login(page, 'lucas@avant.com.br');

    await page.goto('/funnel?configure=true');
    await expect(page.getByTestId('funnel-select')).toBeVisible();
    await expect(page.getByTestId('funnel-config-drawer')).toHaveCount(0);
    await expect(page).toHaveURL(/\/funnel$/);
  });

  test('abre a criação para colaborador com vendas.create', async ({ page }) => {
    test.setTimeout(300_000);
    await page.context().clearCookies();
    await login(page, 'lucas@avant.com.br');

    await page.goto('/funnel?create=true');
    await expect(page.getByTestId('create-deal-drawer')).toBeVisible();
    await expect(page).toHaveURL(/\/funnel$/);
  });
});

test('deep links da base abrem o diálogo e a tab corretos sem apagar contato existente', async ({ page }) => {
  await login(page, 'carla@avant.com.br');

  await page.goto('/base?create=company');
  await expect(page.getByRole('dialog', { name: 'Nova empresa', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Empresas (PJ)', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/base$/);
  await page.getByRole('button', { name: 'Fechar janela', exact: true }).click();
  await page.goBack();
  await dismissReleaseAnnouncement(page);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/base?create=contact');
  await expect(page.getByRole('dialog', { name: 'Novo contato', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Contatos', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/base$/);
  await page.getByRole('button', { name: 'Fechar janela', exact: true }).click();

  await page.goto('/base?contato=c-1');
  await expect(page.getByTestId('contact-profile-drawer')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Contatos', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/base\?contato=c-1$/);
});

test('deep link de novo negócio exige vendas.create com permissão real da API', async ({ page }) => {
  await login(page, 'carla@avant.com.br');
  const carlaCookies = await page.context().cookies();
  const roleResponse = await page.request.post('/api/equipe/roles', {
    data: { name: 'Somente leitura Deep Link QA', dataScope: 'OWN', permissions: ['tarefas.self'] },
  });
  expect(roleResponse.ok()).toBeTruthy();
  const role = (await roleResponse.json()) as { id: string };

  try {
    const updateResponse = await page.request.patch('/api/equipe/members/m-lucas', { data: { roleId: role.id } });
    expect(updateResponse.ok()).toBeTruthy();
    await page.context().clearCookies();
    await login(page, 'lucas@avant.com.br');
    const meResponse = await page.request.get('/api/auth/me');
    expect(meResponse.ok()).toBeTruthy();
    expect((await meResponse.json()).role.permissions).not.toContain('vendas.create');

    await page.goto('/funnel?create=true');
    await expect(page.getByTestId('funnel-select')).toBeVisible();
    await expect(page.getByTestId('create-deal-drawer')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Novo negócio', exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/\/funnel$/);
  } finally {
    await page.context().clearCookies();
    await page.context().addCookies(carlaCookies);
    const restoreResponse = await page.request.patch('/api/equipe/members/m-lucas', { data: { roleId: 'r-collab' } });
    expect(restoreResponse.ok()).toBeTruthy();
  }
});

test('configurador e wizard respeitam desktop e mobile sem overflow horizontal', async ({ page }) => {
  test.setTimeout(300_000);
  await login(page, 'carla@avant.com.br');
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 1440, height: 900 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/funnel');
    await expect(page.getByTestId('funnel-select')).toBeVisible({ timeout: 60_000 });

    await page.getByRole('button', { name: 'Configurar funis', exact: true }).click();
    const configDrawer = page.getByTestId('funnel-config-drawer');
    await expect(configDrawer.getByLabel('Descrição', { exact: true })).toBeVisible();
    await expectDrawerInsideViewport(configDrawer, viewport);
    await expectAllWithoutHorizontalOverflow(configDrawer.locator(
      '.funnel-config, .funnel-config-layout, .funnel-config-main, .funnel-stage-panel, .funnel-guard-panel, .field, .text-input, button',
    ));
    const description = configDrawer.getByLabel('Descrição', { exact: true });
    const key = configDrawer.getByRole('textbox', { name: /^Chave\s/ });
    await key.scrollIntoViewIfNeeded();
    const descriptionBox = await description.locator('..').boundingBox();
    const keyBox = await key.locator('..').boundingBox();
    expect(descriptionBox).not.toBeNull();
    expect(keyBox).not.toBeNull();
    if (viewport.width === 375) {
      expect(keyBox!.y).toBeGreaterThanOrEqual(descriptionBox!.y + descriptionBox!.height - 1);
    } else {
      expect(Math.abs(keyBox!.y - descriptionBox!.y)).toBeLessThanOrEqual(1);
      expect(keyBox!.x).toBeGreaterThan(descriptionBox!.x);
    }
    const createCondition = configDrawer.getByRole('button', { name: 'Criar condição', exact: true });
    await expect(createCondition).toBeVisible();
    await expect(createCondition).toBeEnabled();
    await createCondition.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `.artifacts/funnel-qa/configurador-${viewport.width}x${viewport.height}.png`,
      animations: 'disabled',
    });
    await configDrawer.getByRole('button', { name: 'Fechar painel', exact: true }).click();

    const wizard = await openCreateDrawer(page);
    await advanceExistingToDeal(wizard);
    await expectDrawerInsideViewport(wizard, viewport);
    await expectAllWithoutHorizontalOverflow(wizard.locator(
      '.create-deal-wizard, .create-deal-form, .create-deal-step-fields, .create-deal-fields-grid, .create-deal-actions, .field, .text-input, button',
    ));
    const createDeal = wizard.getByRole('button', { name: 'Criar negócio', exact: true });
    await expect(createDeal).toBeVisible();
    await expect(createDeal).toBeEnabled();
    await createDeal.scrollIntoViewIfNeeded();
    await expect(wizard.getByRole('button', { name: '← Voltar', exact: true })).toBeVisible();
    await page.screenshot({
      path: `.artifacts/funnel-qa/wizard-${viewport.width}x${viewport.height}.png`,
      animations: 'disabled',
    });
    await wizard.getByRole('button', { name: 'Fechar painel', exact: true }).click();
  }
});
