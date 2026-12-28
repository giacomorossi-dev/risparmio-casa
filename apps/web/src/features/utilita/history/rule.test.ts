import { describe, expect, it } from 'vitest';

import { onChange, onSettle, type SessionState, START } from './rule.ts';

/** Partenza da «a», poi «b» scritto a 100 ms e una voce scritta (id1). */
function written(): SessionState {
  const s = onChange(onChange(START, 'a', 0), 'b', 100);
  return onSettle(s, 'b', true, () => 'id1').state;
}

describe('regola delle voci dello storico', () => {
  it('la prima volta fissa il punto di partenza', () => {
    expect(onChange(START, 'a', 0)).toEqual({
      baseline: 'a',
      empty: 'a',
      entryId: null,
      lastChangeAt: null,
    });
  });
  it('un risultato fermo da un secondo scrive una voce nuova', () => {
    const s = onChange(onChange(START, 'a', 0), 'b', 100);
    expect(onSettle(s, 'b', true, () => 'id1')).toMatchObject({
      write: 'id1',
      state: { entryId: 'id1' },
    });
  });
  it('i numeri di partenza non si scrivono', () => {
    const s = onChange(START, 'a', 0);
    expect(onSettle(s, 'a', true, () => 'x').write).toBeNull();
  });
  it('cambiando entro 10 s si aggiorna la stessa voce', () => {
    const s = onChange(written(), 'c', 9_000);
    expect(onSettle(s, 'c', true, () => 'id2').write).toBe('id1');
  });
  it('dopo 10 s fermi la voce resta e ne parte un’altra', () => {
    const s = onChange(written(), 'c', 10_100);
    expect(onSettle(s, 'c', true, () => 'id2').write).toBe('id2');
  });
  it('tornati come all’inizio, la prossima è una voce nuova', () => {
    let s = onChange(written(), 'a', 500);
    expect(onSettle(s, 'a', true, () => 'x').write).toBeNull();
    s = onChange(s, 'd', 600);
    expect(onSettle(s, 'd', true, () => 'id2').write).toBe('id2');
  });
  it('senza risultato non scrive e non perde la voce', () => {
    const s = onChange(written(), 'b2', 300);
    expect(onSettle(s, 'b2', false, () => 'x')).toMatchObject({
      write: null,
      state: { entryId: 'id1' },
    });
  });
  it('in una voce riaperta, i campi tornati vuoti cominciano una voce nuova', () => {
    // Riaperta «r» (i campi vuoti sono «e»), cambiata in «b» e scritta come id1.
    let s = onChange(START, 'r', 0, 'e');
    s = onChange(s, 'b', 100);
    s = onSettle(s, 'b', true, () => 'id1').state;
    s = onChange(s, 'e', 500);
    expect(onSettle(s, 'e', true, () => 'x').write).toBeNull();
    s = onChange(s, 'f', 600);
    expect(onSettle(s, 'f', true, () => 'id2').write).toBe('id2');
  });
});
