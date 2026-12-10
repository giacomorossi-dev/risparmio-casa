import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiBaseUrl } from '../../../lib/api.ts';
import { cancelSearch, searchUrl } from './api.ts';

const cancelUrl = `${apiBaseUrl}/api/volantini/search/cancel`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('searchUrl', () => {
  it("è la ricerca dell'API locale", () => {
    expect(searchUrl()).toBe(`${apiBaseUrl}/api/volantini/search`);
  });
});

describe('cancelSearch', () => {
  it('annulla con un beacon text/plain, che non chiede il preflight CORS', async () => {
    const sendBeacon = vi.fn((_url: string, _data: Blob) => true);
    const fetch = vi.fn();
    vi.stubGlobal('navigator', { sendBeacon });
    vi.stubGlobal('fetch', fetch);

    cancelSearch('s1');

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeacon.mock.calls[0] ?? [];
    expect(url).toBe(cancelUrl);
    expect(blob?.type).toBe('text/plain');
    expect(await blob?.text()).toBe('{"searchId":"s1"}');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('se il beacon non parte, manda un fetch keepalive text/plain', () => {
    const fetch = vi.fn(() => Promise.resolve(new Response(null, { status: 204 })));
    vi.stubGlobal('navigator', { sendBeacon: () => false });
    vi.stubGlobal('fetch', fetch);

    cancelSearch('s1');

    expect(fetch).toHaveBeenCalledWith(cancelUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"searchId":"s1"}',
      keepalive: true,
    });
  });
});
