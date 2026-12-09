import { describe, expect, it } from 'vitest';
import { DOVE_CONVIENE_KEYS, readDoveConvieneExport } from './doveconviene-import.ts';

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

const preset = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  name: 'Spesa',
  retailers: [],
  products: [],
  createdAt: NOW - 2 * DAY,
  updatedAt: NOW - DAY,
  ...over,
});

const item = (over: Record<string, unknown> = {}) => ({
  productName: 'Latte',
  productImage: null,
  price: 1.2,
  flyerName: 'Conad',
  flyerUrl: 'https://www.doveconviene.it/volantino/conad',
  validUntil: null,
  addedAt: NOW,
  purchased: false,
  ...over,
});

const rimini = { name: 'Rimini', zip: null, lat: 44.06, lng: 12.57 };
const catalog = [{ name: 'Conad', slug: 'conad' }];
const json = (v: unknown) => JSON.stringify(v);

describe('readDoveConvieneExport', () => {
  it("legge preset, preset attivo, lista e località come dove-conviene all'avvio", () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([
          preset({ id: 'p1', updatedAt: NOW - DAY }),
          preset({ id: 'p2', name: 'Altro', updatedAt: NOW }),
        ]),
        [DOVE_CONVIENE_KEYS.activePreset]: 'p1',
        [DOVE_CONVIENE_KEYS.shoppingList]: json([item()]),
        [DOVE_CONVIENE_KEYS.place]: json(rimini),
      },
      catalog,
      NOW,
    );
    expect(data.hasData).toBe(true);
    expect(data.presets).toHaveLength(2);
    expect(data.activePresetId).toBe('p1');
    expect(data.shoppingList).toHaveLength(1);
    expect(data.place?.name).toBe('Rimini');
    expect(data.needsCatalog).toBe(false);
  });

  it("risolve per nome le insegne dei preset vecchi con l'elenco", () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([preset({ flyers: [{ name: 'Conad' }] })]),
      },
      catalog,
      NOW,
    );
    expect(data.presets[0]?.retailers).toEqual(['conad']);
    expect(data.unresolved).toEqual([]);
    expect(data.needsCatalog).toBe(false);
  });

  it("segnala le insegne vecchie che l'elenco non conosce", () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([
          preset({ flyers: [{ name: 'Conad' }, { name: 'Sconosciuta' }] }),
        ]),
      },
      catalog,
      NOW,
    );
    expect(data.unresolved).toEqual([{ preset: 'Spesa', names: ['Sconosciuta'] }]);
  });

  it('con elenco vuoto e preset vecchi chiede prima le insegne', () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([preset({ flyers: [{ name: 'Conad' }] })]),
      },
      [],
      NOW,
    );
    expect(data.needsCatalog).toBe(true);
    expect(data.unresolved).toEqual([]);
    expect(data.presets[0]?.legacyRetailerNames).toEqual(['Conad']);
  });

  it('senza lista usa le vecchie liste nominate', () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.lists]: json([
          {
            id: 'l1',
            name: 'Casa',
            items: [item(), item({ productName: 'Pane', purchased: true })],
          },
        ]),
      },
      catalog,
      NOW,
    );
    expect(data.shoppingList).toHaveLength(2);
    expect(data.shoppingList.every((i) => !i.purchased)).toBe(true);
  });

  it('preset attivo sparito: diventa attivo il più recente', () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([
          preset({ id: 'p1', updatedAt: NOW - DAY }),
          preset({ id: 'p2', name: 'Altro', updatedAt: NOW }),
        ]),
        [DOVE_CONVIENE_KEYS.activePreset]: 'sparito',
      },
      catalog,
      NOW,
    );
    expect(data.activePresetId).toBe('p2');
  });

  it('località dei formati vecchi: quella del preset attivo', () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([
          preset({
            place: { name: 'Bologna', zip: null, lat: 44.49, lng: 11.34 },
          }),
        ]),
        [DOVE_CONVIENE_KEYS.activePreset]: 'p1',
      },
      catalog,
      NOW,
    );
    expect(data.place?.name).toBe('Bologna');
  });

  it('località dei formati vecchi: solo dal preset attivo salvato, non dal più recente', () => {
    const data = readDoveConvieneExport(
      {
        [DOVE_CONVIENE_KEYS.presets]: json([
          preset({
            place: { name: 'Bologna', zip: null, lat: 44.49, lng: 11.34 },
          }),
        ]),
      },
      catalog,
      NOW,
    );
    expect(data.activePresetId).toBe('p1');
    expect(data.place).toBeNull();
  });

  it('senza chiavi dove-conviene non c’è niente da importare', () => {
    const data = readDoveConvieneExport({ foo: 'x' }, catalog, NOW);
    expect(data.hasData).toBe(false);
    expect(data.presets).toEqual([]);
    expect(data.activePresetId).toBeNull();
    expect(data.place).toBeNull();
    expect(data.shoppingList).toEqual([]);
  });

  it('ignora i valori che non sono stringhe', () => {
    const data = readDoveConvieneExport({ [DOVE_CONVIENE_KEYS.presets]: [preset()] }, catalog, NOW);
    expect(data.hasData).toBe(false);
    expect(data.presets).toEqual([]);
  });
});
