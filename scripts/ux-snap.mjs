// Throwaway visual verification: login, visit every authed route, screenshot, capture console errors.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = process.argv[2] || '/var/www/avantCRM/.artifacts/shots';
const BASE = process.env.BASE || 'http://127.0.0.1:5173';
mkdirSync(OUT, { recursive: true });

const ROUTES = ['/dashboard', '/inbox', '/contacts', '/campaigns', '/funnels', '/agenda', '/finance', '/tasks', '/team', '/conexoes', '/releases', '/composer-sandbox', '/platform'];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));

await page.goto(BASE + '/login');
await page.getByLabel('E-mail', { exact: true }).fill('rafael@avant.com.br');
await page.getByLabel('Senha', { exact: true }).fill('avant2026');
await page.getByRole('button', { name: 'Entrar', exact: true }).click();
await page.waitForURL(/\/dashboard$/, { timeout: 30000 });
await page.waitForTimeout(1200);

for (const r of ROUTES) {
  await page.goto(BASE + r, { waitUntil: 'networkidle' }).catch(() => {});
  await page.waitForTimeout(900);
  const name = r.replace(/\//g, '_').replace(/^_/, '') || 'root';
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
  console.log('shot', r);
}
// inbox conversation pane with a chat selected
await page.goto(BASE + '/inbox', { waitUntil: 'networkidle' });
const chat = page.locator('[data-chat-id], button:has-text("@")').first();
if (await chat.count()) { await chat.click().catch(() => {}); await page.waitForTimeout(1200); await page.screenshot({ path: `${OUT}/inbox_selected.png` }); }

console.log('\nERRORS:', errors.length);
for (const e of [...new Set(errors)].slice(0, 40)) console.log(' -', e);
await browser.close();
