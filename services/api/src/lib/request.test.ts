import { expect, it, vi } from 'vitest';

import { getDb } from './request.ts';

it('getDb riusa la stessa connessione', () => {
  // Nessuna query: basta un URL, e mai quello del DB di sviluppo.
  vi.stubEnv(
    'DATABASE_URL',
    process.env.DATABASE_URL || 'postgres://rc:rc@localhost:5433/risparmiocasa_test',
  );
  try {
    expect(getDb()).toBe(getDb());
  } finally {
    vi.unstubAllEnvs();
  }
});
