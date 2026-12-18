import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  retries: 0,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4179' },
  webServer: {
    command: 'node server/test/browser-server.mjs',
    url: 'http://127.0.0.1:4179/api/issues',
    timeout: 180000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 }
  }
})
