import { configDefaults, defineConfig } from 'vitest/config';

// Config dei test separata da vite.config.ts: i test sono di logica pura e non
// servono i plugin di TanStack Start e Nitro, che con Vitest 5 impediscono di
// caricare le dipendenze esterne (react, lucide-react, …).
export default defineConfig({
  // Gli spec e2e Playwright (e2e/**) usano la propria runtime: vanno esclusi da
  // vitest, altrimenti il suo glob `*.spec.ts` li raccoglie e `test.describe`
  // di Playwright esplode.
  test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
});
