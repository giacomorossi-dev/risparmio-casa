import { describe, expect, test } from 'vitest';
import {
  assignCategory,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryOf,
  EXAMPLE_CATEGORIES,
  groupByCategory,
  NO_CATEGORIES,
  type ProductCategories,
  type ProductCategory,
  productKey,
  removeCategory,
  renameProduct,
  sameCategoryName,
  upsertCategory,
} from './product-categories.ts';

const cibo: ProductCategory = { id: 'c1', name: 'Alimenti', icon: 'carrot', color: 'menta' };
const pulizia: ProductCategory = {
  id: 'c2',
  name: 'Pulizia casa',
  icon: 'spray-can',
  color: 'lavanda',
};
const both: ProductCategories = { list: [pulizia, cibo], byProduct: {} };

describe('productKey e sameCategoryName', () => {
  test('senza maiuscole, accenti, punteggiatura e spazi in più', () => {
    expect(productKey('Pane-Integrale ')).toBe(productKey('pane integrale'));
    expect(sameCategoryName('Pulizia', 'pulìzia')).toBe(true);
    expect(sameCategoryName('Pulizia', 'Pulizia casa')).toBe(false);
  });
});

describe('assegnare una categoria', () => {
  test('si ritrova col nome scritto in un altro modo; null la toglie', () => {
    const c = assignCategory(both, 'Latte', 'c1');
    expect(categoryOf(c, 'LATTE ')).toEqual(cibo);
    expect(categoryOf(assignCategory(c, 'latte', null), 'latte')).toBeNull();
  });

  test('un id che non è più tra le categorie, o nessun nome, vale nessuna categoria', () => {
    const c: ProductCategories = { list: [cibo], byProduct: { latte: 'sparita' } };
    expect(categoryOf(c, 'latte')).toBeNull();
    expect(categoryOf(c, undefined)).toBeNull();
  });
});

describe('rinominare un prodotto', () => {
  test('il nome nuovo prende la categoria del vecchio, che la tiene', () => {
    const c = renameProduct(assignCategory(both, 'latte', 'c1'), 'latte', 'latte intero');
    expect(categoryOf(c, 'latte intero')).toEqual(cibo);
    expect(categoryOf(c, 'latte')).toEqual(cibo);
  });

  test('se il nome nuovo ha già una categoria resta la sua', () => {
    const c = assignCategory(assignCategory(both, 'latte', 'c1'), 'latte intero', 'c2');
    expect(categoryOf(renameProduct(c, 'latte', 'latte intero'), 'latte intero')).toEqual(pulizia);
  });

  test('senza categoria sul vecchio nome non cambia niente', () => {
    expect(renameProduct(both, 'latte', 'latte intero')).toEqual(both);
  });
});

describe('modificare le categorie', () => {
  test('cancellarne una toglie anche le sue assegnazioni, non le altre', () => {
    const c = assignCategory(assignCategory(both, 'latte', 'c1'), 'pril', 'c2');
    const after = removeCategory(c, 'c1');
    expect(after.list).toEqual([pulizia]);
    expect(after.byProduct).toEqual({ pril: 'c2' });
  });

  test('upsert sostituisce per id e aggiunge in fondo un id nuovo', () => {
    const renamed = { ...cibo, name: 'Cibo' };
    expect(upsertCategory(both, renamed).list).toEqual([pulizia, renamed]);
    const nuova: ProductCategory = { id: 'c3', name: 'Animali', icon: 'paw-print', color: 'rosa' };
    expect(upsertCategory(both, nuova).list).toEqual([pulizia, cibo, nuova]);
  });
});

describe('raggruppare per categoria', () => {
  test('categorie in ordine alfabetico, senza categoria in fondo, voci nel loro ordine', () => {
    const c = assignCategory(assignCategory(both, 'latte', 'c1'), 'pril', 'c2');
    const items = [
      { id: 1, q: 'pril' },
      { id: 2, q: 'latte' },
      { id: 3, q: 'pane' },
      { id: 4, q: undefined },
      { id: 5, q: 'latte' },
    ];
    const groups = groupByCategory(items, (i) => i.q, c);
    expect(groups.map((g) => g.category?.name ?? null)).toEqual(['Alimenti', 'Pulizia casa', null]);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([[2, 5], [1], [3, 4]]);
  });

  test('i gruppi vuoti non ci sono', () => {
    expect(groupByCategory([{ q: 'pane' }], (i) => i.q, both)).toEqual([
      { category: null, items: [{ q: 'pane' }] },
    ]);
    expect(groupByCategory([], () => undefined, NO_CATEGORIES)).toEqual([]);
  });
});

describe('categorie di esempio', () => {
  test('sei, con icone e colori ammessi', () => {
    expect(EXAMPLE_CATEGORIES.map((e) => e.name)).toEqual([
      'Alimenti',
      'Bevande',
      'Surgelati',
      'Pulizia casa',
      'Igiene personale',
      'Animali',
    ]);
    for (const e of EXAMPLE_CATEGORIES) {
      expect(CATEGORY_ICONS).toContain(e.icon);
      expect(CATEGORY_COLORS).toContain(e.color);
    }
  });
});
