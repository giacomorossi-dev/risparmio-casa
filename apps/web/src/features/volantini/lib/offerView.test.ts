import { describe, expect, test } from 'vitest';
import { DEFAULT_VIEW, parseOfferView } from './offerView.ts';

describe('parseOfferView', () => {
  test('senza niente di salvato: per prodotto, per prezzo', () => {
    expect(parseOfferView(null)).toEqual({ grouping: 'ricerca', sort: 'prezzo' });
    expect(DEFAULT_VIEW).toEqual({ grouping: 'ricerca', sort: 'prezzo' });
  });

  test('rilegge quello che si è scelto', () => {
    expect(parseOfferView('{"grouping":"negozio","sort":"unitario"}')).toEqual({
      grouping: 'negozio',
      sort: 'unitario',
    });
  });

  test('rilegge anche il raggruppamento per categoria', () => {
    expect(parseOfferView('{"grouping":"categoria","sort":"prezzo"}')).toEqual({
      grouping: 'categoria',
      sort: 'prezzo',
    });
  });

  test('un valore rovinato o di una versione vecchia vale quello di partenza, campo per campo', () => {
    expect(parseOfferView('non json')).toEqual(DEFAULT_VIEW);
    expect(parseOfferView('[1,2]')).toEqual(DEFAULT_VIEW);
    expect(parseOfferView('{"grouping":"volantino","sort":"nome"}')).toEqual({
      grouping: 'ricerca',
      sort: 'nome',
    });
  });
});
