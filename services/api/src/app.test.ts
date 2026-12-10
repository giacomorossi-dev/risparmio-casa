// L'API locale ha un solo utente: niente login, niente token.
// Richiede Postgres con migrazioni; senza DATABASE_URL i test sono saltati.
//   DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa bunx vitest run
import { describe, expect, it, vi } from 'vitest';

import { createApp } from './app.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe.skipIf(!process.env.DATABASE_URL)('utente locale unico', () => {
  const app = createApp();

  it('risponde senza token, sempre con lo stesso utente', async () => {
    const first = await app.request('/api/me');
    expect(first.status).toBe(200);
    const me = (await first.json()) as { id: string };
    expect(me.id).toMatch(UUID);

    const again = (await (await app.request('/api/me')).json()) as { id: string };
    expect(again.id).toBe(me.id);
  });

  it('dà i dati della Dispensa senza token', async () => {
    const res = await app.request('/api/dispensa/tags');
    expect(res.status).toBe(200);
  });
});

describe('createApp', () => {
  it('non avvia lavori né richieste a dc', async () => {
    const realFetch = globalThis.fetch;
    const fake = vi.fn(() => {
      throw new Error('fetch globale chiamato');
    });
    globalThis.fetch = fake as unknown as typeof fetch;
    try {
      const res = await createApp().request('/api/health');
      expect(res.status).toBe(200);
      expect(fake).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
