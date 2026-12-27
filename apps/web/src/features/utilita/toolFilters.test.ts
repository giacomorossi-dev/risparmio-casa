import { describe, expect, it } from 'vitest';
import { TOOLS } from './catalog.tsx';
import { DEFAULT_FILTERS, filterTools, parseToolFilters } from './toolFilters.ts';

const none = () => false;

describe('filtri della pagina Utilità', () => {
  it('di partenza mostrano tutte le utilità, nell’ordine del catalogo', () => {
    expect(DEFAULT_FILTERS).toEqual({ section: 'tutte', show: 'tutte' });
    expect(filterTools(TOOLS, DEFAULT_FILTERS, none)).toEqual(TOOLS);
  });

  it('il gruppo tiene solo le sue utilità', () => {
    const cucina = filterTools(TOOLS, { section: 'cucina', show: 'tutte' }, none);
    expect(cucina.length).toBeGreaterThan(0);
    expect(cucina.every((t) => t.section === 'cucina')).toBe(true);
    expect(cucina.map((t) => t.slug)).toContain('forno');
  });

  it('«Preferite» tiene solo quelle fissate, senza cambiarne l’ordine', () => {
    const pinned = new Set(['sconto', 'calcolatrice']);
    const shown = filterTools(TOOLS, { section: 'tutte', show: 'preferite' }, (s) => pinned.has(s));
    expect(shown.map((t) => t.slug)).toEqual(['calcolatrice', 'sconto']);
  });

  it('gruppo e preferite valgono insieme', () => {
    const pinned = new Set(['sconto', 'forno']);
    const shown = filterTools(TOOLS, { section: 'cucina', show: 'preferite' }, (s) =>
      pinned.has(s),
    );
    expect(shown.map((t) => t.slug)).toEqual(['forno']);
  });

  it('si rileggono dal browser; un valore rovinato o sconosciuto vale quello di partenza', () => {
    expect(parseToolFilters('{"section":"casa","show":"preferite"}')).toEqual({
      section: 'casa',
      show: 'preferite',
    });
    expect(parseToolFilters(null)).toEqual(DEFAULT_FILTERS);
    expect(parseToolFilters('non json')).toEqual(DEFAULT_FILTERS);
    expect(parseToolFilters('[]')).toEqual(DEFAULT_FILTERS);
    expect(parseToolFilters('{"section":"giardino","show":"tutte"}')).toEqual(DEFAULT_FILTERS);
    expect(parseToolFilters('{"section":"cucina","show":"poche"}')).toEqual({
      section: 'cucina',
      show: 'tutte',
    });
  });
});
