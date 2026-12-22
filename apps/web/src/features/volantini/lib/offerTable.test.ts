import { NO_CATEGORIES, type ProductCategories, type RowData } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { chosenSection, offerCount, offerSections, type Section } from './offerTable.ts';
import type { ProductGroup } from './results.ts';

const row = (productName: string, over: Partial<RowData> = {}): RowData => ({
  productName,
  productImage: null,
  price: 1,
  flyerName: 'Conad',
  flyerUrl: 'u',
  validUntil: '2026-10-20',
  ...over,
});

/** Sezione → [prodotto, [negozio, prezzo, più basso]] per riga. */
const view = (sections: Section[]) =>
  sections.map((s) => ({
    title: s.title,
    products: s.products.map((p) => [
      p.name,
      p.lines.map((l) => [l.row.flyerName, l.row.price, l.lowest]),
    ]),
  }));

describe('offerSections per ricerca', () => {
  test("una sezione per ricerca, nell'ordine del preset, anche senza offerte", () => {
    const groups: ProductGroup[] = [
      { query: 'pane', rows: [row('Pane comune', { query: 'pane' })] },
      { query: 'nutella', rows: [] },
    ];
    expect(view(offerSections(groups, 'ricerca', 'prezzo', NO_CATEGORIES))).toEqual([
      { title: 'pane', products: [['Pane comune', [['Conad', 1, false]]]] },
      { title: 'nutella', products: [] },
    ]);
  });

  test('lo stesso prodotto in più negozi è una voce sola, dal negozio che costa meno', () => {
    const groups: ProductGroup[] = [
      {
        query: 'latte',
        rows: [
          row('LATTE INTERO 1 l', { flyerName: 'Lidl', price: 1.29 }),
          row('Latte intero 1 l', { flyerName: 'Coop', price: 1.19 }),
          row('Latte intero 1 l', { flyerName: 'MD', price: 1.29 }),
        ],
      },
    ];
    expect(view(offerSections(groups, 'ricerca', 'prezzo', NO_CATEGORIES))).toEqual([
      {
        title: 'latte',
        products: [
          [
            'Latte intero 1 l',
            [
              ['Coop', 1.19, true],
              ['Lidl', 1.29, false],
              ['MD', 1.29, false],
            ],
          ],
        ],
      },
    ]);
  });

  test('a prezzo uguale in tutti i negozi nessuno è il più basso', () => {
    const groups: ProductGroup[] = [
      {
        query: 'pril',
        rows: [
          row('Pril 16 capsule', { flyerName: 'Conad', price: 1 }),
          row('Pril 16 capsule', { flyerName: 'Spazio Conad', price: 1 }),
        ],
      },
    ];
    const [section] = offerSections(groups, 'ricerca', 'prezzo', NO_CATEGORIES);
    expect(section?.products[0]?.lines.map((l) => l.lowest)).toEqual([false, false]);
  });

  test('ogni riga ha il prezzo al chilo, dal formato scritto nel nome', () => {
    const groups: ProductGroup[] = [
      { query: 'pasta', rows: [row('Penne rigate 500 g', { price: 0.89 })] },
    ];
    const [section] = offerSections(groups, 'ricerca', 'prezzo', NO_CATEGORIES);
    const unit = section?.products[0]?.lines[0]?.unit;
    expect(unit?.per).toBe('kg');
    expect(unit?.value).toBeCloseTo(1.78);
  });
});

describe('offerSections per negozio', () => {
  const groups: ProductGroup[] = [
    {
      query: 'latte',
      rows: [
        row('Latte intero 1 l', { flyerName: 'Lidl', price: 1.29, retailerSlug: 'lidl' }),
        row('Latte intero 1 l', { flyerName: 'Conad', price: 1.19, retailerSlug: 'conad' }),
      ],
    },
    { query: 'pasta', rows: [row('Penne rigate 500 g', { flyerName: 'Lidl', price: 0.89 })] },
    { query: 'nutella', rows: [] },
  ];

  test('una sezione per insegna in ordine alfabetico, una riga per prodotto', () => {
    expect(view(offerSections(groups, 'negozio', 'prezzo', NO_CATEGORIES))).toEqual([
      { title: 'Conad', products: [['Latte intero 1 l', [['Conad', 1.19, true]]]] },
      {
        title: 'Lidl',
        products: [
          ['Penne rigate 500 g', [['Lidl', 0.89, false]]],
          ['Latte intero 1 l', [['Lidl', 1.29, false]]],
        ],
      },
    ]);
  });

  test("ogni riga sa quale ricerca l'ha trovata e la sezione ha il logo dell'insegna", () => {
    const sections = offerSections(groups, 'negozio', 'prezzo', NO_CATEGORIES);
    expect(sections.map((s) => s.retailerSlug)).toEqual(['conad', 'lidl']);
    expect(sections[1]?.products.map((p) => p.query)).toEqual(['pasta', 'latte']);
  });

  test('lo stesso prodotto trovato da due ricerche compare una volta', () => {
    const twice: ProductGroup[] = [
      { query: 'latte', rows: [row('Latte intero 1 l', { query: 'latte' })] },
      { query: 'latte intero', rows: [row('Latte intero 1 l', { query: 'latte intero' })] },
    ];
    expect(view(offerSections(twice, 'negozio', 'prezzo', NO_CATEGORIES))).toEqual([
      { title: 'Conad', products: [['Latte intero 1 l', [['Conad', 1, false]]]] },
    ]);
  });
});

describe('offerSections ordinate', () => {
  const groups: ProductGroup[] = [
    {
      query: 'pasta',
      rows: [
        row('Fusilli 1 kg', { price: 1.5 }),
        row('Penne 500 g', { price: 0.9 }),
        row('Spaghetti in offerta', { price: 0.5 }),
        row('Bucatini 500 g', { price: null }),
      ],
    },
  ];
  const order = (sort: 'prezzo' | 'unitario' | 'nome') =>
    offerSections(groups, 'ricerca', sort, NO_CATEGORIES)[0]?.products.map((p) => p.name);

  test('per prezzo, senza prezzo in fondo', () => {
    expect(order('prezzo')).toEqual([
      'Spaghetti in offerta',
      'Penne 500 g',
      'Fusilli 1 kg',
      'Bucatini 500 g',
    ]);
  });

  test('per prezzo al chilo, senza formato o prezzo in fondo', () => {
    expect(order('unitario')).toEqual([
      'Fusilli 1 kg',
      'Penne 500 g',
      'Spaghetti in offerta',
      'Bucatini 500 g',
    ]);
  });

  test('per nome', () => {
    expect(order('nome')).toEqual([
      'Bucatini 500 g',
      'Fusilli 1 kg',
      'Penne 500 g',
      'Spaghetti in offerta',
    ]);
  });
});

describe('offerSections per categoria', () => {
  const categories: ProductCategories = {
    list: [
      { id: 'p', name: 'Pulizia casa', icon: 'spray-can', color: 'lavanda' },
      { id: 'a', name: 'Alimenti', icon: 'carrot', color: 'menta' },
    ],
    byProduct: { latte: 'a', burro: 'a', pril: 'p' },
  };

  test('una sezione per categoria in ordine alfabetico, Senza categoria in fondo, voci di più ricerche insieme', () => {
    const groups: ProductGroup[] = [
      { query: 'pril', rows: [row('Pril piatti', { price: 1.5 })] },
      { query: 'latte', rows: [row('Latte intero 1 l', { price: 1.19 })] },
      { query: 'pane', rows: [row('Pane comune', { price: 0.9 })] },
      { query: 'burro', rows: [row('Burro 250 g', { price: 0.99 })] },
    ];
    const sections = offerSections(groups, 'categoria', 'prezzo', categories);
    expect(view(sections)).toEqual([
      {
        title: 'Alimenti',
        products: [
          ['Burro 250 g', [['Conad', 0.99, false]]],
          ['Latte intero 1 l', [['Conad', 1.19, false]]],
        ],
      },
      { title: 'Pulizia casa', products: [['Pril piatti', [['Conad', 1.5, false]]]] },
      { title: 'Senza categoria', products: [['Pane comune', [['Conad', 0.9, false]]]] },
    ]);
    expect(sections.map((s) => s.category?.id ?? null)).toEqual(['a', 'p', null]);
  });

  test('una categoria i cui prodotti non trovano niente resta, vuota; quelle senza prodotti no', () => {
    const groups: ProductGroup[] = [{ query: 'latte', rows: [] }];
    expect(view(offerSections(groups, 'categoria', 'prezzo', categories))).toEqual([
      { title: 'Alimenti', products: [] },
    ]);
  });

  test('due ricerche della stessa categoria che trovano la stessa voce in negozi diversi: tutti i negozi', () => {
    // «latte» ha un prezzo massimo e trova solo Conad; «burro» (stessa categoria) anche Lidl.
    const groups: ProductGroup[] = [
      { query: 'latte', rows: [row('Latte intero 1 l', { price: 1.19, query: 'latte' })] },
      {
        query: 'burro',
        rows: [
          row('Latte intero 1 l', { price: 1.19, query: 'burro' }),
          row('Latte intero 1 l', { flyerName: 'Lidl', price: 1.29, query: 'burro' }),
        ],
      },
    ];
    expect(view(offerSections(groups, 'categoria', 'prezzo', categories))).toEqual([
      {
        title: 'Alimenti',
        products: [
          [
            'Latte intero 1 l',
            [
              ['Conad', 1.19, true],
              ['Lidl', 1.29, false],
            ],
          ],
        ],
      },
    ]);
  });

  test('la stessa voce trovata da due ricerche della stessa categoria: una volta', () => {
    const latte = row('Latte intero 1 l', { price: 1.19 });
    const groups: ProductGroup[] = [
      { query: 'latte', rows: [latte] },
      { query: 'burro', rows: [latte] },
    ];
    expect(view(offerSections(groups, 'categoria', 'prezzo', categories))).toEqual([
      { title: 'Alimenti', products: [['Latte intero 1 l', [['Conad', 1.19, false]]]] },
    ]);
  });
});

describe('elenco dei gruppi', () => {
  const groups: ProductGroup[] = [
    {
      query: 'latte',
      rows: [
        row('Latte intero 1 l', { query: 'latte' }),
        row('Latte intero 1 l', { query: 'latte', flyerName: 'Lidl', flyerUrl: 'l' }),
        row('Latte di capra', { query: 'latte' }),
      ],
    },
    { query: 'pane', rows: [] },
  ];
  const sections = offerSections(groups, 'ricerca', 'prezzo', NO_CATEGORIES);

  test('offerCount conta le righe di tutti i prodotti', () => {
    expect(sections.map(offerCount)).toEqual([3, 0]);
  });

  test('chosenSection: quella con la chiave, altrimenti la prima, nessuna se non ce ne sono', () => {
    expect(chosenSection(sections, 'ricerca:pane')?.title).toBe('pane');
    expect(chosenSection(sections, 'ricerca:nulla')?.title).toBe('latte');
    expect(chosenSection(sections, undefined)?.title).toBe('latte');
    expect(chosenSection([], 'ricerca:pane')).toBeUndefined();
  });
});
