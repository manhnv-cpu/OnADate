import { defineConfig } from '@playwright/test';

// Real Electron via _electron.launch (see tests/e2e/support/launch-app.ts); the build with BETO_TEST_HOOKS=1 happens in the npm script.
export default defineConfig({
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  projects: [
    { name: 'e2e', testDir: 'tests/e2e', testMatch: '**/*.spec.ts', timeout: 60_000 },
    { name: 'golden', testDir: 'tests/golden', testMatch: '**/*.spec.ts', timeout: 180_000 },
    { name: 'perf', testDir: 'tests/perf', testMatch: '**/*.spec.ts', timeout: 600_000 },
  ],
});
