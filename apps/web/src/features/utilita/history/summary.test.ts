import { describe, expect, it } from 'vitest';

import { genericSummary } from './summary.ts';

describe('la voce di un’utilità qualsiasi', () => {
  it('risultati in grassetto, numeri scritti sotto senza «(€)»', () => {
    expect(
      genericSummary([
        { kind: 'input', label: 'Prezzo prima (€)', text: '2,49' },
        { kind: 'input', label: 'Prezzo ora (€)', text: '1,79' },
        { kind: 'result', label: 'Sconto', text: '28,1%' },
        { kind: 'result', label: 'Risparmi', text: '0,70 €' },
      ]),
    ).toEqual({
      result: 'Sconto: 28,1% · Risparmi: 0,70 €',
      detail: 'Prezzo prima 2,49 · Prezzo ora 1,79',
    });
  });
  it('i campi vuoti non ci sono, un risultato senza etichetta è solo il testo', () => {
    expect(
      genericSummary([
        { kind: 'input', label: 'Calcolo', text: 'Aggiungi IVA' },
        { kind: 'input', label: 'La tua spesa (€)', text: null },
        { kind: 'result', label: '', text: '122,00 €' },
      ]),
    ).toEqual({ result: '122,00 €', detail: 'Calcolo Aggiungi IVA' });
  });
  it('senza un risultato mostrato non c’è voce', () => {
    expect(
      genericSummary([
        { kind: 'input', label: 'Prezzo (€)', text: '10' },
        { kind: 'result', label: 'Prezzo finale', text: '—', muted: true },
        { kind: 'result', label: 'Risparmi', text: null },
      ]),
    ).toBeNull();
  });
});
