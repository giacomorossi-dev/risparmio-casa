import tailwindcss from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // Porta da WEB_PORT (.env). strictPort: se è occupata fallisce invece di
  // scivolare sulla successiva, che di solito è quella dell'API.
  server: { port: Number(process.env.WEB_PORT ?? 3000), strictPort: true },
  resolve: { tsconfigPaths: true },
  // Gli spec e2e Playwright (e2e/**) usano la propria runtime: vanno esclusi da
  // vitest, altrimenti il suo glob `*.spec.ts` li raccoglie e `test.describe`
  // di Playwright esplode.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
  // use-sync-external-store/shim è CJS (lo usano Base UI, TanStack Store,
  // react-i18next): il pre-bundling lo inlina con l'interop corretto; servito
  // raw, il client si rompe con "does not provide an export named
  // useSyncExternalStore".
  optimizeDeps: {
    include: ['use-sync-external-store/shim', 'use-sync-external-store/shim/with-selector'],
  },
  plugins: [tailwindcss(), tanstackStart(), viteReact(), nitro()],
});
