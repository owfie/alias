import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './examples',
  webServer: [
    { command: 'pnpm dev:site', cwd: '..', url: 'http://127.0.0.1:3240' },
    { command: 'pnpm --filter vanilla dev', cwd: '..', url: 'http://127.0.0.1:3230' },
  ],
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
})
