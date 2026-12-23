import { defineConfig, devices } from '@playwright/test';

const PORT = 5183;

export default defineConfig({
  testDir: 'tests/e2e',
  // A run lasts about 20 seconds, so tests of one file are spread over the workers too.
  fullyParallel: true,
  // Firefox and WebKit draw in software here. A fourth worker overloads six cores, and then clocks go wrong.
  workers: 3,
  // Some tests play two whole runs at normal speed.
  timeout: 90_000,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
  },
  projects: [
    {
      name: 'chromium',
      // Draw on the graphics card. Drawing in software makes every run take much longer.
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] } },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
