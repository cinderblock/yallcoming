import { defineConfig, devices } from '@playwright/test';

// Playwright empties this folder before each run, so every run starts with a new database.
process.env.LOCAL_STATE = 'test-results/state';

export default defineConfig({
  testDir: 'e2e',
  // One local database, one demo party at a time.
  workers: 1,
  use: { ...devices['iPhone 15'], defaultBrowserType: 'chromium', baseURL: 'http://localhost:5281' },
  webServer: {
    command: 'bun run db:migrate --local && bunx react-router build --mode test && bun run preview',
    url: 'http://localhost:5281/health',
    // Never test against somebody else's server.
    reuseExistingServer: false,
  },
});
