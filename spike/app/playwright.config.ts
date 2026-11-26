import { defineConfig } from '@playwright/test';

// Specs live in ../measure (spike/measure); run from spike/app: npx playwright test measure/<name>.spec.ts
export default defineConfig({
  testDir: '../measure',
  testMatch: '*.spec.ts',
  workers: 1,
  fullyParallel: false,
  timeout: 240_000,
  reporter: [['list']],
  outputDir: './test-results',
});
