import { expect, it } from 'vitest';

import { testDatabaseUrl } from './db.ts';

// getDb() legge DATABASE_URL: nei test è il DB di test (o nessuno), mai quello di
// sviluppo con i dati veri, anche se la shell esporta DATABASE_URL.
it('nei test DATABASE_URL è il DB di test, mai quello di sviluppo', () => {
  expect(process.env.DATABASE_URL ?? '').toBe(testDatabaseUrl ?? '');
});
