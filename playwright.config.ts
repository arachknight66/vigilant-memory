import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.ts',
  use: { baseURL: 'http://127.0.0.1:4173' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'mobile-chromium', use: devices['Pixel 7'] },
    // Playwright's WebKit cannot route requests from service-worker-controlled pages; offline-resources covers the worker.
    { name: 'webkit', use: { ...devices['iPhone 13'], serviceWorkers: 'block' } },
    { name: 'offline-resources', use: { ...devices['Desktop Chrome'], serviceWorkers: 'block' } },
  ],
  webServer: {
    command: 'python3 -m http.server 4173 --bind 127.0.0.1 --directory out',
    url: 'http://127.0.0.1:4173',
  },
});
