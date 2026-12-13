import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = 'https://assessoriavant.com.br';
const OUT = 'sheets2-2026-12-13';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();

async function login(page) {
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[name="email"]', 'limawebvision@gmail.com');
  await page.fill('input[name="password"]', '12345678');
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
}

async function shootDesktop() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(page);
  await page.goto(`${BASE}/conexoes`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="nova-conexao-button"]', { timeout: 20000 });
  await page.waitForTimeout(800);

  // 1) Nova conexão (sheet md flutuante)
  await page.click('[data-testid="nova-conexao-button"]');
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/desktop-nova-conexao.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(700);

  // 2) Parear (QR real do gate p/ teste-inspecao-20261213)
  const parear = page.getByRole('button', { name: /Parear WhatsApp de Teste QR/ }).first();
  await parear.click();
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 });
  // espera o QR SVG renderizar (endpoint interno -> gate local)
  await page.waitForSelector('[data-testid="parear-qr-svg"], .parear-qr svg, dialog svg', { timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/desktop-parear-qr.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);

  // 3) Wizard Campanhas (sheet lg)
  await page.goto(`${BASE}/campanhas`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Criar campanha|Nova campanha/ }).first().click();
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/desktop-wizard-campanhas.png` });
  await page.close();
}

async function shootMobile() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await login(page);
  await page.goto(`${BASE}/conexoes`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-testid="nova-conexao-button"]', { timeout: 20000 });
  await page.waitForTimeout(800);

  await page.click('[data-testid="nova-conexao-button"]');
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/mobile-nova-conexao.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);

  const parear = page.getByRole('button', { name: /Parear WhatsApp de Teste QR/ }).first();
  await parear.click();
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${OUT}/mobile-parear-qr.png` });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);

  await page.goto(`${BASE}/campanhas`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Criar campanha|Nova campanha/ }).first().click();
  await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/mobile-wizard-campanhas.png` });
  await ctx.close();
}

await shootDesktop();
await shootMobile();
await browser.close();
console.log('done');
