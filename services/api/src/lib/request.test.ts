import { expect, it } from 'vitest';

import { getDb } from './request.ts';

it('getDb riusa la stessa connessione', () => {
  process.env.DATABASE_URL ??= 'postgres://rc:rc@localhost:5433/risparmiocasa';
  expect(getDb()).toBe(getDb());
});
