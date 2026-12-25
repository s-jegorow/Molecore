import { defineConfig } from '@playwright/test'

const URL = 'http://127.0.0.1:47317'

export default defineConfig({
  testDir: 'tests',
  expect: { timeout: 15000 },
  use: {
    baseURL: URL,
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 47317 --strictPort',
    url: URL,
    env: {
      VITE_KEYCLOAK_URL: `${URL}/keycloak`,
      VITE_KEYCLOAK_REALM: 'test',
      VITE_KEYCLOAK_CLIENT_ID: 'molecore',
    },
  },
})
