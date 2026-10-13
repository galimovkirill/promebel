import { defineConfig, devices } from '@playwright/test';

if (
  !process.argv.includes('--list') &&
  process.env.PROMEBEL_DATABASE_CHANGES_APPROVED !== '1'
) {
  throw new Error(
    'Database approval required: these browser checks create users, orders and sessions. Use pnpm test:e2e --allow-database-changes only after explicit user approval. For checks without a database, use pnpm test:ui.',
  );
}

const port = process.env.E2E_PORT ?? '5174';
const apiPort = process.env.E2E_API_PORT ?? '3101';
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        {
          command: 'pnpm --filter @promebel/backend start',
          url: `http://127.0.0.1:${apiPort}/api/v1/auth/csrf`,
          reuseExistingServer: false,
          env: { PORT: apiPort, APP_ORIGIN: baseURL, NODE_ENV: 'test' },
        },
        {
          command: `pnpm --filter @promebel/frontend dev --port ${port}`,
          url: baseURL,
          reuseExistingServer: false,
          // Ant Design mocks every accessibility ID as "test-id" in NODE_ENV=test.
          // Use real IDs in browser checks, including pages with multiple modals.
          env: {
            API_PROXY_TARGET: `http://127.0.0.1:${apiPort}`,
            NODE_ENV: 'development',
          },
        },
      ],
});
