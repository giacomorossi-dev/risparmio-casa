import { describe, expect, it } from 'vitest';

import { appBySlug, themeForPath } from './apps.ts';

describe('apps', () => {
  it('le pagine di Volantini hanno il tema volantini', () => {
    expect(themeForPath('/volantini')).toBe('volantini');
    expect(themeForPath('/volantini/lista')).toBe('volantini');
  });

  it('Volantini è tra le app', () => {
    expect(appBySlug('volantini').path).toBe('/volantini');
  });

  it('Depuratore è tra le app, col suo tema', () => {
    expect(appBySlug('depuratore').path).toBe('/depuratore');
    expect(themeForPath('/depuratore')).toBe('depuratore');
  });
});
