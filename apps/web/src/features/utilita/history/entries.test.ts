import { describe, expect, it } from 'vitest';

import {
  type HistoryEntry,
  MAX_ENTRIES,
  newEntryId,
  parseHistory,
  removeEntry,
  upsertEntry,
} from './entries.ts';

const entry = (id: string, at = 1): HistoryEntry => ({
  id,
  at,
  values: { price: '10' },
  result: 'Prezzo finale: 8,00 €',
  detail: 'Prezzo 10 · Sconto 20',
});

describe('lettura dello storico', () => {
  it.each(['{', 'null', '[]', '"x"', '{"sconto":"x"}', '{"sconto":[{"id":1}]}'])(
    'rovinato: %s',
    (raw) => {
      expect(Object.values(parseHistory(raw)).flat()).toEqual([]);
    },
  );
  it('niente salvato', () => {
    expect(parseHistory(null)).toEqual({});
  });
  it('tiene le voci buone e scarta le altre', () => {
    const { values: _values, ...noValues } = entry('b');
    const raw = JSON.stringify({ sconto: [entry('a'), noValues, { ...entry('c'), values: [1] }] });
    expect(parseHistory(raw)).toEqual({ sconto: [entry('a')] });
  });
});

describe('scrittura dello storico', () => {
  it('la stessa voce si sostituisce e va in cima', () => {
    const updated = { ...entry('b', 5), result: 'nuovo' };
    expect(upsertEntry([entry('a'), entry('b')], updated)).toEqual([updated, entry('a')]);
  });
  it('una voce nuova va in cima', () => {
    expect(upsertEntry([entry('a')], entry('b')).map((e) => e.id)).toEqual(['b', 'a']);
  });
  it(`al più ${MAX_ENTRIES}, escono le più vecchie`, () => {
    const full = Array.from({ length: MAX_ENTRIES }, (_, i) => entry(`e${i}`));
    const next = upsertEntry(full, entry('new'));
    expect(next).toHaveLength(MAX_ENTRIES);
    expect(next[0]?.id).toBe('new');
    expect(next.at(-1)?.id).toBe(`e${MAX_ENTRIES - 2}`);
  });
  it('togliere una voce', () => {
    expect(removeEntry([entry('a'), entry('b')], 'a')).toEqual([entry('b')]);
  });
  it('id diverse', () => {
    const ids = new Set(Array.from({ length: 100 }, newEntryId));
    expect(ids.size).toBe(100);
  });
});
