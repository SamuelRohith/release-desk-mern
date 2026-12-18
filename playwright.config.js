import { defineConfig } from '@playwright/test'
import { createServer } from 'node:net'

async function reservePort() {
  const listener = createServer()
  await new Promise((resolve, reject) => {
    listener.once('error', reject)
    listener.listen(0, '127.0.0.1', resolve)
  })
  const { port } = listener.address()
  await new Promise(resolve => listener.close(resolve))
  return String(port)
}

const port = process.env.RELEASE_DESK_TEST_PORT || await reservePort()
process.env.RELEASE_DESK_TEST_PORT = port
const baseURL = `http://127.0.0.1:${port}`

export default defineConfig({
  testDir: './tests/e2e',
  retries: 0,
  workers: 1,
  use: { baseURL },
  globalSetup: './server/test/browser-server.mjs'
})
