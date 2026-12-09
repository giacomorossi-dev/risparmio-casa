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
  // I pacchetti Clerk importano il modulo CJS use-sync-external-store/shim
  // (tramite @clerk/shared). Forzando il pre-bundling di @clerk/tanstack-react-start,
  // esbuild inlina il CJS con l'interop corretto; senza, Vite serve lo shim raw
  // e il client si rompe con "does not provide an export named useSyncExternalStore".
  optimizeDeps: {
    include: [
      '@clerk/tanstack-react-start',
      'use-sync-external-store/shim',
      'use-sync-external-store/shim/with-selector',
    ],
  },
  plugins: [tailwindcss(), tanstackStart(), viteReact(), nitro()],
});
