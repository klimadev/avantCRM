// Screenshots do onboarding em produção (somente leitura) + estado parcial
// via override de rede local (sem criar dados reais).
import { chromium } from '/var/www/avantCRM/node_modules/.pnpm/playwright@1.65.1/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';

const dir = '/var/www/avantCRM/onboarding-2026-12-12';
mkdirSync(dir, { recursive: true });
const base = 'https://assessoriavant.com.br';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

async function shot(name) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${dir}/${name}.png` });
  console.log('shot', name, page.url());
}

await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
await page.fill('input[type="email"]', 'limawebvision@gmail.com');
await page.fill('input[type="password"]', '12345678');
await Promise.all([
  page.waitForURL(/dashboard/, { timeout: 30000 }).catch(() => {}),
  page.click('button[type="submit"]'),
]);
await page.waitForTimeout(1800);

// Estado dos dados reais da conta (predicados no servidor via /api/onboarding/progress).
const progressResponse = await page.evaluate(async () => {
  const response = await fetch('/api/onboarding/progress');
  return { status: response.status, body: await response.text() };
});
console.log('progress', progressResponse.status, progressResponse.body);

await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
await shot('01-dashboard-real');

// Estado parcial via override de rede (só nesta sessão de teste, nada criado na conta).
await page.route('**/api/onboarding/progress', (route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      hasFunnel: true,
      hasContact: true,
      hasDeal: false,
      hasDealMoved: false,
      teamInvited: false,
      whatsappConnected: false,
      hasCampaign: false,
      hasInboxReply: false,
    }),
  }),
);
await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
await shot('02-dashboard-parcial-override');
const toggle = page.getByTestId('onboarding-toggle');
if (await toggle.count()) {
  await toggle.click().catch(() => {});
  await shot('03-dashboard-parcial-lista');
}

await browser.close();
console.log('done');
