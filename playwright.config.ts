import { defineConfig } from '@playwright/test';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';

process.env.TZ = 'UTC';

const artifactsDir = join(process.cwd(), '.artifacts');
mkdirSync(artifactsDir, { recursive: true });
const databasePath = join(mkdtempSync(join(artifactsDir, 'e2e-')), 'avantcrm.db');
const serverEnv = {
  DATABASE_PATH: databasePath,
  NODE_ENV: 'test',
  SEED_DEMO_PASSWORD: 'avant2026',
  AUTH_LOGIN_RATE_LIMIT: '50',
  PORT: '3000',
  TZ: 'UTC',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 180_000,
  reporter: 'list',
  expect: { timeout: 30_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    launchOptions: { env: { TZ: 'UTC' } },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command:
        'pnpm --filter @avantcrm/contracts build && pnpm --filter @avantcrm/api db:migrate && pnpm --filter @avantcrm/api db:seed && pnpm --filter @avantcrm/api dev',
      url: 'http://127.0.0.1:3000/api/auth/me',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 300_000,
    },
    {
      command: 'pnpm --filter @avantcrm/web build && pnpm --filter @avantcrm/web preview',
      url: 'http://127.0.0.1:5173/login',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
