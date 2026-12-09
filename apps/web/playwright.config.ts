import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;
// Allineata a .env: il build e2e incorpora VITE_API_URL, che punta ad API_PORT.
const API_PORT = Number(process.env.API_PORT ?? 3001);

// La suite Dispensa richiede l'API + un Postgres (con migrazioni) e gira in
// modalità offline (OFFLINE_AUTH=1). È opt-in via DISPENSA_E2E=1 così la CI
// pubblica (senza DB) resta verde; in locale, con il DB attivo:
//   DISPENSA_E2E=1 VITE_CLERK_PUBLISHABLE_KEY= bun run test:e2e
const dispensaE2e = process.env.DISPENSA_E2E === '1';

const apiServer = {
  command: 'bun run --cwd ../../services/api src/dev.ts',
  url: `http://localhost:${API_PORT}/api/health`,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
  env: {
    API_PORT: String(API_PORT),
    NODE_ENV: 'production',
    OFFLINE_AUTH: '1',
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://rc:rc@localhost:5433/risparmiocasa',
    // CORS: il build SSR e2e è servito su :4173.
    WEB_ORIGIN: `${BASE_URL},http://localhost:${PORT}`,
  },
};

// Le route /quale-conviene sono pubbliche e l'app rende anche senza Clerk
// (clerkEnabled=false quando manca la publishable key — vedi src/lib/clerk.ts),
// quindi l'e2e gira contro un build key-less: nessun secret necessario.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Serve il build SSR di produzione (più rappresentativo di `vite dev`: copre
  // SSR + code-splitting). `turbo run test:e2e` fa girare prima `build`.
  webServer: [
    {
      command: 'node .output/server/index.mjs',
      url: `${BASE_URL}/quale-conviene`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { PORT: String(PORT) },
    },
    ...(dispensaE2e ? [apiServer] : []),
  ],
});
