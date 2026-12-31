import { chromium } from 'playwright';

const PAGES: Array<{ id: string; label: string; to: string }> = [
  { id: 'dashboard', label: 'Dashboard', to: '/dashboard' },
  { id: 'funnel', label: 'Negócios', to: '/funnel' },
  { id: 'contacts', label: 'Contatos', to: '/contacts' },
  { id: 'campanhas', label: 'Campanhas', to: '/campanhas' },
  { id: 'agenda', label: 'Agenda', to: '/agenda' },
  { id: 'tasks', label: 'Atividades', to: '/tasks' },
  { id: 'finance', label: 'Meu Financeiro', to: '/finance' },
  { id: 'team', label: 'Equipe & IA', to: '/team' },
  { id: 'conexoes', label: 'Conexões', to: '/conexoes' },
  { id: 'inbox', label: 'Caixa de entrada', to: '/inbox' },
  { id: 'novidades', label: 'Novidades', to: '/novidades' },
  { id: 'platform', label: 'Console SaaS', to: '/platform' },
];

const EMAIL = 'carla@avant.com.br';
const PASSWORD = 'avant2026';

interface PageResult {
  page: string;
  route: string;
  errors: {
    console: string[];
    dom: string[];
    network: string[];
  };
}

const results: PageResult[] = [];

const browser = await chromium.connectOverCDP('http://localhost:9222');
const context = await browser.newContext();

for (const pageItem of PAGES) {
  const page = await context.newPage();
  const errors = { console: [] as string[], dom: [] as string[], network: [] as string[] };

  page.on('console', (msg: { type: () => string; text: () => string }) => {
    const t = msg.type();
    if (t === 'error' || t === 'exception') {
      errors.console.push(msg.text());
    }
  });
  page.on('pageerror', (err: unknown) => errors.dom.push(String(err)));
  page.on('requestfailed', (req: { method: () => string; url: () => string; failure: () => { errorText?: string | null } | null }) => {
    const f = req.failure();
    errors.network.push(`${req.method()} ${req.url()} ${f?.errorText ?? 'failed'}`);
  });
  page.on('response', (resp: { status: () => number; request: () => { method: () => string; url: () => string } }) => {
    if (resp.status() >= 400 && resp.status() < 600) {
      errors.network.push(`${resp.request().method()} ${resp.request().url()} HTTP ${resp.status()}`);
    }
  });

  try {
    // Login
    await page.goto('http://localhost:5173/login', { waitUntil: 'networkidle' });
    await page.fill('input[name="email"]', EMAIL);
    await page.fill('input[name="password"]', PASSWORD);
    await page.press('input[name="password"]', 'Enter');
    await page.waitForURL((url: URL) => !url.pathname.includes('/login'), { timeout: 15000 });

    // Navigate to page
    await page.goto(`http://localhost:5173${pageItem.to}`, { waitUntil: 'networkidle' });

    // Check for visible error banners in DOM
    const errorSelectors = ['[role="alert"]', '.form-error', '.shell-error-banner', '[data-testid*="error"]'];
    for (const sel of errorSelectors) {
      const count = await page.locator(sel).count();
      for (let i = 0; i < count; i++) {
        const text = await page.locator(sel).nth(i).textContent();
        if (text && text.trim()) errors.dom.push(`visible error text (${sel}): ${text.trim().slice(0, 200)}`);
      }
    }

    // Verify page rendered (has main content)
    const mainCount = await page.locator('#main-content, main').count();
    if (mainCount === 0) errors.dom.push('no main content found');

  } catch (e: unknown) {
    errors.dom.push(`navigation/exception: ${String(e)}`);
  } finally {
    results.push({ page: pageItem.label, route: pageItem.to, errors });
    await page.close();
  }
}

await browser.close().catch(() => {});

let allClean = true;
for (const r of results) {
  const { console: c, dom: d, network: n } = r.errors;
  const clean = c.length === 0 && d.length === 0 && n.length === 0;
  if (!clean) allClean = false;
  console.log(`\n=== ${r.page} (${r.route}) ${clean ? 'LIMPA' : 'ERROS'} ===`);
  if (c.length) console.log('  CONSOLE:', JSON.stringify(c));
  if (d.length) console.log('  DOM:', JSON.stringify(d));
  if (n.length) console.log('  NETWORK:', JSON.stringify(n));
  if (clean) console.log('  sem erros de console, DOM ou rede');
}
console.log(`\n=== RESULTADO GERAL: ${allClean ? 'TODAS LIMPAS' : 'HÁ ERROS'} ===`);
process.exit(allClean ? 0 : 1);
