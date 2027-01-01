import { defineConfig } from '@playwright/test'

// Set to nothing before anything starts, so no test can reach the team's database.
process.env.DATABASE_URL = ''

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: !!process.env.CI,
  // CI also writes an HTML report, uploaded when the run fails.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'app', testIgnore: 'speed.spec.ts' },
    // On its own once everything else is done, so nothing else is using the computer.
    { name: 'speed', testMatch: 'speed.spec.ts', workers: 1, fullyParallel: false, dependencies: ['app'] },
  ],
})
