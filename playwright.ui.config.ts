import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const port = process.env.UI_PORT ?? '5175';
const channel =
  process.env.PLAYWRIGHT_CHANNEL ??
  (existsSync('/Applications/Google Chrome.app') ? 'chrome' : undefined);

export default defineConfig({
  testDir: './tests/ui',
  outputDir: './test-results/ui',
  // Each case owns its API fixtures and browser context; only Vite is shared.
  fullyParallel: true,
  workers: 2,
  retries: 0,
  timeout: 30000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    locale: 'en-US',
    timezoneId: 'America/Los_Angeles',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    channel,
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 },
      },
    },
    { name: 'mobile', use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: `pnpm --filter @promebel/frontend dev --port ${port}`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    env: {
      NODE_ENV: 'development',
      // Any request missed by the fixture cannot reach the application's backend.
      API_PROXY_TARGET: 'http://127.0.0.1:1',
    },
  },
});
