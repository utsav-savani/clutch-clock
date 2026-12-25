import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

// CI uses Playwright's own Chromium. This cloud workspace can't download it, so it
// falls back to a locally provided Chromium when CHROMIUM_PATH (or /tmp/chromium) exists.
const local = process.env.CHROMIUM_PATH ?? (existsSync('/tmp/chromium') ? '/tmp/chromium' : undefined);
const launchOptions = local
  ? {
      executablePath: local,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
    }
  : { args: ['--autoplay-policy=no-user-gesture-required'] };

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173/',
    trace: 'retain-on-failure',
    launchOptions,
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    { name: 'booth-1080p', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
    { name: 'ultrawide', use: { ...devices['Desktop Chrome'], viewport: { width: 2560, height: 1080 } }, grep: /@layout/ },
  ],
});
