import type { Purchase } from '@rc/dc/model';
import { describe, expect, it } from 'vitest';

import { lastPurchaseLike } from './lastPurchase.ts';

const purchase = (over: Partial<Purchase> & Pick<Purchase, 'id' | 'productName'>): Purchase => ({
  day: '2026-12-10',
  retailerSlug: 'conad',
  retailerName: 'Conad',
  flyerTitle: null,
  flyerUrl: 'https://www.doveconviene.it/volantino/conad',
  flyerImage: null,
  page: 1,
  productImage: null,
  query: null,
  flyerPrice: 1.19,
  paidPrice: 1,
  quantity: 1,
  validUntil: null,
  recordedAt: '2026-12-10T10:00:00.000Z',
  ...over,
});

describe('lastPurchaseLike', () => {
  const old = purchase({ id: 'a', productName: 'Latte intero 1 l', day: '2026-12-01' });
  const newer = purchase({ id: 'b', productName: 'LATTE INTERO 1 L', day: '2026-12-15' });
  const sameDayLater = purchase({
    id: 'c',
    productName: 'Latte intero 1 l',
    day: '2026-12-15',
    recordedAt: '2026-12-15T18:00:00.000Z',
  });
  const other = purchase({ id: 'd', productName: 'Latte intero 2 l', day: '2026-12-19' });

  it('il più recente fra quelli dello stesso prodotto', () => {
    expect(lastPurchaseLike('Latte intero 1 l', [old, newer, other])?.id).toBe('b');
  });
  it('a parità di giorno, quello registrato dopo', () => {
    expect(lastPurchaseLike('Latte intero 1 l', [sameDayLater, newer, old])?.id).toBe('c');
  });
  it('null se non si è mai comprato', () => {
    expect(lastPurchaseLike('Burro 250 g', [old, other])).toBeNull();
    expect(lastPurchaseLike('Latte intero 1 l', [])).toBeNull();
  });
});
