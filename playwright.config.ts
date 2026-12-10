import { defineConfig, devices } from '@playwright/test';

// Set BASE_PATH (e.g. /kids-app/) to run the smoke test against a build made for a subpath. Build and preview use the same variable.
const base = process.env.BASE_PATH ? `/${process.env.BASE_PATH.replace(/^\/+|\/+$/g, '')}/` : '/';

export default defineConfig({
  testDir: 'e2e',
  projects: [{ name: 'webkit-ipad', use: { ...devices['iPad Pro 11'] } }],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: `http://localhost:4173${base}`,
    reuseExistingServer: false,
  },
  use: { baseURL: `http://localhost:4173${base}` },
});
