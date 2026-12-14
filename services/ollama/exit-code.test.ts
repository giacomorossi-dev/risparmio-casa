import { describe, expect, it } from 'vitest';

import { exitCodeOf } from './exit-code.ts';

describe('exitCodeOf', () => {
  it('usa il codice del figlio, se c’è', () => {
    expect(exitCodeOf(0, null, false)).toBe(0);
    expect(exitCodeOf(3, null, false)).toBe(3);
  });
  it('un segnale che non abbiamo inviato noi (OOM killer, SIGSEGV) è un errore', () => {
    expect(exitCodeOf(null, 'SIGKILL', false)).toBe(1);
  });
  it('un segnale inoltrato da noi (Ctrl+C) è un’uscita pulita', () => {
    expect(exitCodeOf(null, 'SIGINT', true)).toBe(0);
  });
});
