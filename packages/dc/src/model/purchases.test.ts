import { describe, expect, test } from 'vitest';

import {
  type CloseLine,
  closeShop,
  forcedClosures,
  localDay,
  MAX_PAID_PRICE,
  MAX_QUANTITY,
  type Purchase,
  parseAmount,
  priceChange,
  shoppingTrips,
} from './purchases.ts';
import { itemKey, type ShoppingItem } from './shopping.ts';

/** 15/10/2026 at noon, local time. */
const NOW = new Date(2026, 9, 15, 12);

const item = (over: Partial<ShoppingItem> & Pick<ShoppingItem, 'productName'>): ShoppingItem => ({
  productImage: null,
  price: 1.19,
  flyerName: 'Conad',
  flyerUrl: 'https://dc/conad?flyerId=1',
  validUntil: '2026-10-21',
  retailerSlug: 'conad',
  addedAt: 1,
  purchased: false,
  ...over,
});

const LATTE = item({ productName: 'Latte intero 1 l', query: 'latte', page: 12 });
const PANE = item({ productName: 'Pane', price: 0.5 });
const BURRO = item({ productName: 'Burro 250 g', price: 2.39, validUntil: '2026-10-10' });
const PASTA = item({
  productName: 'Pasta penne',
  price: 0.89,
  flyerName: 'Lidl',
  flyerUrl: 'https://dc/lidl?flyerId=2',
  retailerSlug: 'lidl',
  validUntil: '2026-10-12',
});

const line = (i: ShoppingItem, over: Partial<CloseLine> = {}): CloseLine => ({
  key: itemKey(i),
  taken: true,
  quantity: 1,
  paidPrice: i.price ?? 0,
  ...over,
});

const ids = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe('closeShop, a mano', () => {
  const opts = { day: '2026-10-15', now: NOW, newId: ids() };
  const items = [LATTE, PASTA, PANE, BURRO];
  const { purchases, keep } = closeShop(
    items,
    'Conad',
    [line(LATTE, { quantity: 2, paidPrice: 1.1 }), line(PANE, { taken: false })],
    opts,
  );

  test('la voce presa diventa un acquisto con quantità, prezzo pagato e giorno', () => {
    expect(purchases).toEqual([
      {
        id: 'id-1',
        day: '2026-10-15',
        retailerSlug: 'conad',
        retailerName: 'Conad',
        flyerTitle: null,
        flyerUrl: 'https://dc/conad?flyerId=1',
        flyerImage: null,
        page: 12,
        productName: 'Latte intero 1 l',
        productImage: null,
        query: 'latte',
        flyerPrice: 1.19,
        paidPrice: 1.1,
        quantity: 2,
        validUntil: '2026-10-21',
      },
    ]);
  });

  test('restano le voci non prese ancora valide, quelle delle altre insegne e quelle senza riga', () => {
    // Il burro è scaduto ma non era nella finestra (non l'ha visto nessuno): resta, e lo
    // chiederà la chiusura d'obbligo.
    expect(keep).toEqual([PASTA, PANE, BURRO]);
  });

  test('una voce scaduta che era nella finestra e non è presa esce', () => {
    const closed = closeShop([BURRO], 'Conad', [line(BURRO, { taken: false })], {
      ...opts,
      newId: ids(),
    });
    expect(closed).toEqual({ purchases: [], keep: [] });
  });
});

describe("closeShop, d'obbligo", () => {
  test('il giorno di ogni acquisto è la fine del suo volantino, o oggi senza', () => {
    const noDate = item({ productName: 'Uova', validUntil: null });
    const { purchases, keep } = closeShop([BURRO, noDate], 'Conad', [line(BURRO), line(noDate)], {
      day: null,
      now: NOW,
      newId: ids(),
    });
    expect(purchases.map((p) => p.day)).toEqual(['2026-10-10', '2026-10-15']);
    expect(keep).toEqual([]);
  });
});

describe("closeShop, d'obbligo con una scadenza con l'ora", () => {
  test("il giorno è la data della scadenza, senza l'ora (il server vuole AAAA-MM-GG)", () => {
    const withTime = item({ productName: 'Burro', validUntil: '2026-12-16T23:59:59' });
    const { purchases } = closeShop([withTime], 'Conad', [line(withTime)], {
      day: null,
      now: new Date(2026, 11, 20, 10),
      newId: () => 'x',
    });
    expect(purchases[0]?.day).toBe('2026-12-16');
  });
});

describe('forcedClosures', () => {
  test('solo le voci scadute, una lista per insegna, in ordine alfabetico', () => {
    const noDate = item({ productName: 'Uova', validUntil: null });
    expect(forcedClosures([LATTE, PASTA, noDate, BURRO], NOW)).toEqual([
      { shop: 'Conad', items: [BURRO] },
      { shop: 'Lidl', items: [PASTA] },
    ]);
  });

  test('niente di scaduto, niente da chiudere', () => {
    expect(forcedClosures([LATTE, item({ productName: 'Uova', validUntil: null })], NOW)).toEqual(
      [],
    );
  });
});

const purchase = (over: Partial<Purchase> & Pick<Purchase, 'id'>): Purchase => ({
  day: '2026-10-15',
  retailerSlug: 'conad',
  retailerName: 'Conad',
  flyerTitle: null,
  flyerUrl: 'https://dc/conad?flyerId=1',
  flyerImage: null,
  page: null,
  productName: 'Latte',
  productImage: null,
  query: null,
  flyerPrice: null,
  paidPrice: 1,
  quantity: 1,
  validUntil: null,
  recordedAt: '2026-10-15T10:00:00.000Z',
  ...over,
});

describe('shoppingTrips', () => {
  const a = purchase({
    id: 'a',
    paidPrice: 2.39,
    quantity: 0.5,
    recordedAt: '2026-10-15T11:00:00Z',
  });
  const b = purchase({ id: 'b', paidPrice: 1.19, recordedAt: '2026-10-15T09:00:00Z' });
  const c = purchase({ id: 'c', retailerName: 'Lidl', retailerSlug: 'lidl' });
  const d = purchase({ id: 'd', day: '2026-10-01' });

  test('stessa insegna e stesso giorno: una spesa; insegne diverse: due', () => {
    const trips = shoppingTrips([d, a, c, b]);
    expect(trips.map((t) => [t.day, t.retailerName, t.purchases.map((p) => p.id)])).toEqual([
      ['2026-10-15', 'Conad', ['b', 'a']],
      ['2026-10-15', 'Lidl', ['c']],
      ['2026-10-01', 'Conad', ['d']],
    ]);
  });

  test('il totale è prezzo pagato per quantità, al centesimo', () => {
    expect(shoppingTrips([a, b])[0]?.total).toBe(2.39);
  });
});

describe('priceChange', () => {
  test('in percentuale sul prezzo pagato', () => {
    expect(priceChange(1.19, 1)).toBe('+19%');
    expect(priceChange(0.9, 1)).toBe('−10%');
  });

  test('sotto il mezzo punto è lo stesso prezzo', () => {
    expect(priceChange(1.004, 1)).toBe('stesso prezzo');
  });
});

describe('parseAmount', () => {
  test('oltre il massimo: null (il server rifiuterebbe tutta la chiusura)', () => {
    expect(parseAmount('10000', MAX_QUANTITY)).toBe(10_000);
    expect(parseAmount('10001', MAX_QUANTITY)).toBeNull();
    expect(parseAmount('100000', MAX_PAID_PRICE)).toBe(100_000);
    expect(parseAmount('100000,01', MAX_PAID_PRICE)).toBeNull();
  });

  test('con la virgola o il punto', () => {
    expect(parseAmount('1,5')).toBe(1.5);
    expect(parseAmount(' 1.5 ')).toBe(1.5);
    expect(parseAmount('2')).toBe(2);
  });

  test('vuoto, non un numero, zero o negativo: null', () => {
    for (const raw of ['', 'abc', '0', '-1', '1,2,3']) expect(parseAmount(raw)).toBeNull();
  });
});

describe('localDay', () => {
  test('il giorno locale', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
