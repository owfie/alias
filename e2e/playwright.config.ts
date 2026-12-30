import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.ts',
  timeout: 60_000,
  expect: { timeout: process.env.CI ? 20_000 : 10_000 },
  // The journey is stateful by design (switch → verify → exit); keep it serial.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never' }]]
    : [['list']],
  use: {
    baseURL: 'http://localhost:3210',
    trace: 'retain-on-failure',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'pnpm --filter playground dev',
    url: 'http://localhost:3210/login',
    reuseExistingServer: true,
    timeout: 120_000,
    cwd: '..',
    // Surface server-side errors (RSC exceptions, seed failures) in CI logs.
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
