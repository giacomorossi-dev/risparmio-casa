// Le route degli acquisti: cosa si rifiuta prima di arrivare al DB.
import { describe, expect, it } from 'vitest';

import { fakeDeps, testApp } from './test-app.ts';

const send = (method: string, path: string, body: unknown, headers = {}) =>
  testApp(fakeDeps()).request(path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

describe('volantini: route degli acquisti', () => {
  it('una quantità zero o negativa non vale', async () => {
    expect((await send('PATCH', '/purchases/a', { quantity: 0 })).status).toBe(400);
    expect((await send('PATCH', '/purchases/a', { quantity: -1 })).status).toBe(400);
  });

  it('una correzione senza campi o con una data impossibile non vale', async () => {
    expect((await send('PATCH', '/purchases/a', {})).status).toBe(400);
    expect((await send('PATCH', '/purchases/a', { day: '2026-02-30' })).status).toBe(400);
    expect((await send('PATCH', '/purchases/a', { day: '20/12/2026' })).status).toBe(400);
  });

  it('chiudere una spesa da un altro sito è vietato', async () => {
    const res = await send(
      'POST',
      '/purchases/close',
      { purchases: [], shoppingList: [] },
      { 'sec-fetch-site': 'cross-site' },
    );
    expect(res.status).toBe(403);
  });
});
