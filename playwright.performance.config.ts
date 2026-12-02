import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/performance', testMatch: '**/*.e2e.ts', timeout: 60000,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4173', ...devices['Pixel 7'], browserName: 'chromium', launchOptions: { executablePath: process.env.LEGACY_CHROMIUM_PATH } },
  webServer: { command: 'python3 -m http.server 4173 --bind 127.0.0.1 --directory out', url: 'http://127.0.0.1:4173' },
});
