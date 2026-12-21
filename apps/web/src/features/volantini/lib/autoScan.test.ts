import { describe, expect, test } from 'vitest';

import { autoScanText } from './autoScan.ts';

const now = new Date('2026-12-20T10:00:00Z');
const text = (ranAt: string | null, queued = 0, enabled = true) =>
  autoScanText({ enabled, ranAt, queued }, now);

describe('autoScanText', () => {
  test('spenta', () => {
    expect(text(null, 0, false)).toBe('Ricerca automatica spenta (VOLANTINI_JOBS=off).');
  });
  test('mai girata', () => {
    expect(text(null)).toBe('Ogni notte a mezzanotte cerco da solo i volantini nuovi.');
  });
  test('oggi, ora di Roma', () => {
    expect(text('2026-12-19T23:03:00Z', 2)).toBe(
      'Ultima ricerca automatica: oggi alle 00:03, 2 volantini messi in coda.',
    );
  });
  test('ieri', () => {
    expect(text('2026-12-18T23:03:00Z', 1)).toBe(
      'Ultima ricerca automatica: ieri alle 00:03, 1 volantino messo in coda.',
    );
  });
  test('dopo la ricerca dei negozi appena aggiunti, dice anche quella', () => {
    const added = { ranAt: '2026-12-20T09:32:00Z', queued: 6 };
    expect(
      autoScanText({ enabled: true, ranAt: '2026-12-19T23:03:00Z', queued: 2, added }, now),
    ).toBe(
      'Ultima ricerca automatica: oggi alle 00:03, 2 volantini messi in coda. Negozi appena aggiunti cercati oggi alle 10:32, 6 volantini messi in coda.',
    );
    expect(autoScanText({ enabled: true, ranAt: null, queued: 0, added }, now)).toBe(
      'Ogni notte a mezzanotte cerco da solo i volantini nuovi. Negozi appena aggiunti cercati oggi alle 10:32, 6 volantini messi in coda.',
    );
  });

  test('una ricerca dei negozi nuovi più vecchia di quella della notte non si dice', () => {
    const added = { ranAt: '2026-12-19T20:00:00Z', queued: 6 };
    expect(
      autoScanText({ enabled: true, ranAt: '2026-12-19T23:03:00Z', queued: 2, added }, now),
    ).toBe('Ultima ricerca automatica: oggi alle 00:03, 2 volantini messi in coda.');
  });

  test('un altro giorno', () => {
    expect(text('2026-12-10T23:03:00Z', 0)).toBe(
      'Ultima ricerca automatica: il 11/12 alle 00:03, nessun volantino messo in coda.',
    );
  });
});
