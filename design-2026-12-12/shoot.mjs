// Screenshots against production (read-only): login -> pages -> sheets/wizard.
import { chromium } from '/var/www/avantCRM/node_modules/.pnpm/playwright@1.65.1/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs';

const dir = process.argv[2];
if (!dir) throw new Error('usage: shoot.mjs <outdir>');
mkdirSync(dir, { recursive: true });

const base = 'https://assessoriavant.com.br';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

async function shot(name) {
  await page.waitForTimeout(700);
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
await page.waitForTimeout(1500);

await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
await shot('01-dashboard');

await page.goto(`${base}/conexoes`, { waitUntil: 'networkidle' });
await shot('02-conexoes');
const nova = page.locator('[data-testid="nova-conexao-button"]').first();
if (await nova.count()) { await nova.click().catch(() => {}); await shot('03-conexoes-sheet'); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(500); }

await page.goto(`${base}/campanhas`, { waitUntil: 'networkidle' });
await shot('04-campanhas');
const create = page.getByRole('button', { name: /Nova campanha/i }).first();
if (await create.count()) { await create.click().catch(() => {}); await shot('05-campanhas-wizard'); await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(500); }

await page.goto(`${base}/inbox`, { waitUntil: 'networkidle' });
await shot('06-inbox');

await page.goto(`${base}/dashboard`, { waitUntil: 'networkidle' });
await shot('07-shell-sidebar-topbar');

await browser.close();
console.log('done');
