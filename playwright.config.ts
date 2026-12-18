import { defineConfig, devices } from '@playwright/test';

const gpu = { args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  reporter: 'list',
  use: { screenshot: 'only-on-failure', actionTimeout: 8_000 },
  webServer: [
    { command: 'node scripts/serve.mjs dist-e2e 4174', url: 'http://127.0.0.1:4174', reuseExistingServer: false },
    { command: 'node scripts/serve.mjs dist 4173', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
  ],
  projects: [
    { name: 'pc', testIgnore: /production/, use: { viewport: { width: 1280, height: 760 }, baseURL: 'http://127.0.0.1:4174', launchOptions: gpu } },
    { name: 'tablet', testMatch: /layout/, use: { ...devices['iPad (gen 7) landscape'], baseURL: 'http://127.0.0.1:4174' } },
    { name: 'phone', testMatch: /layout/, use: { ...devices['iPhone 13'], baseURL: 'http://127.0.0.1:4174' } },
    { name: 'production', testMatch: /production/, use: { viewport: { width: 1280, height: 760 }, baseURL: 'http://127.0.0.1:4173', launchOptions: gpu } },
  ],
});
