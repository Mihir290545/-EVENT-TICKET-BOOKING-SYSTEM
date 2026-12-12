import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    headless: true,
    video: 'on',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  outputDir: 'docs/test-reports/playwright-artifacts',
  reporter: [
    ['list'],
    ['html', { outputFolder: 'docs/test-reports/playwright-html', open: 'never' }],
  ],
});
