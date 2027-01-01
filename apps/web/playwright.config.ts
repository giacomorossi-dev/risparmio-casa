import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;
// Allineata a .env: il build e2e incorpora VITE_API_URL, che punta ad API_PORT.
const API_PORT = Number(process.env.API_PORT ?? 4101);

// La suite Dispensa richiede l'API + un Postgres (con migrazioni). È opt-in via
// DISPENSA_E2E=1; con il DB attivo e `bun dev` fermo (l'API usa la stessa porta):
//   DISPENSA_E2E=1 bun run test:e2e
const dispensaE2e = process.env.DISPENSA_E2E === '1';

const apiServer = {
  command: 'node src/dev.ts',
  cwd: '../../services/api',
  url: `http://localhost:${API_PORT}/api/health`,
  // Mai l'API di `bun dev`, che scrive sul DB di sviluppo: con la porta occupata si ferma.
  reuseExistingServer: false,
  timeout: 120_000,
  env: {
    API_PORT: String(API_PORT),
    NODE_ENV: 'production',
    // Niente lavori in background (costruzione elenco = richieste a dc).
    VOLANTINI_JOBS: 'off',
    // Il DB di test, mai quello di sviluppo: la suite crea prodotti nella Dispensa.
    DATABASE_URL:
      process.env.TEST_DATABASE_URL ?? 'postgres://rc:rc@localhost:5433/risparmiocasa_test',
    // CORS: il build SSR e2e è servito su :4173.
    WEB_ORIGIN: `${BASE_URL},http://localhost:${PORT}`,
  },
};

// L'e2e gira contro il build SSR di produzione: nessun secret necessario.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    // Senza animazioni: un menu che entra si muove ancora, Playwright scorre la pagina per
    // riprovare e il clic può cadere accanto alla voce.
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Serve il build SSR di produzione (più rappresentativo di `vite dev`: copre
  // SSR + code-splitting). `turbo run test:e2e` fa girare prima `build`.
  webServer: [
    {
      command: 'node .output/server/index.mjs',
      url: `${BASE_URL}/`,
      reuseExistingServer: true,
      timeout: 120_000,
      env: { PORT: String(PORT) },
    },
    ...(dispensaE2e ? [apiServer] : []),
  ],
});
