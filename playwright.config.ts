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
  CAMPAIGN_WORKER_ENABLED: 'false',
  CAMPAIGN_ENCRYPTION_SECRET: 'playwright-only-campaign-encryption-secret',
  PORT: '3101',
  VITE_API_PROXY_TARGET: 'http://127.0.0.1:3101',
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
        'pnpm --filter @avantcrm/api db:migrate && pnpm --filter @avantcrm/api db:seed && pnpm --filter @avantcrm/api start',
      url: 'http://127.0.0.1:3101/api/auth/setup',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 300_000,
    },
    {
      command: 'pnpm --filter @avantcrm/web preview',
      url: 'http://127.0.0.1:5173/login',
      env: serverEnv,
      reuseExistingServer: false,
      timeout: 300_000,
    },
  ],
});
