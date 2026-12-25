import type { PlaceFlyers, QueueState, SavedFlyer } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';

import {
  actionFor,
  type FlyerSort,
  flyerStatus,
  isBusy,
  productsText,
  queueNotice,
  shopGroups,
  sortFlyers,
  toDownload,
} from './flyers.ts';

const flyer = (over: Partial<SavedFlyer> = {}): SavedFlyer => ({
  id: 'f1',
  url: 'https://www.doveconviene.it/volantino/f1',
  retailerSlug: 'lidl',
  retailerName: 'Lidl',
  title: null,
  imageUrl: 'https://img.test/f1.png',
  validity: null,
  expiresOn: null,
  distance: null,
  status: 'idle',
  error: null,
  pagesRead: 0,
  pagesTotal: null,
  productCount: 0,
  expired: false,
  skippedFromPage: null,
  cancelled: false,
  ...over,
});

const place = (over: Partial<PlaceFlyers> = {}): PlaceFlyers => ({
  scannedAt: null,
  flyers: [],
  queue: { state: 'active' },
  level: 'medium',
  searching: false,
  activity: { reading: null, waiting: 0 },
  ...over,
});

describe('actionFor', () => {
  test('download, cancel and retry by state', () => {
    expect(actionFor(flyer({ status: 'idle' }))).toBe('download');
    expect(actionFor(flyer({ status: 'queued' }))).toBe('cancel');
    expect(actionFor(flyer({ status: 'downloading' }))).toBe('cancel');
    expect(actionFor(flyer({ status: 'error' }))).toBe('retry');
  });

  test('nothing for downloaded flyers with products or expired ones that are not in the queue', () => {
    expect(actionFor(flyer({ status: 'downloaded', productCount: 12 }))).toBeNull();
    expect(actionFor(flyer({ status: 'idle', expired: true }))).toBeNull();
    expect(actionFor(flyer({ status: 'error', expired: true }))).toBeNull();
  });

  test('skipped flyers offer "Leggi comunque", unless expired', () => {
    const skipped = { status: 'downloaded', skippedFromPage: 3 } as const;
    expect(actionFor(flyer(skipped))).toBe('readAll');
    expect(actionFor(flyer({ ...skipped, expired: true }))).toBeNull();
  });

  test('a flyer read with no products offers "Rileggi", unless expired', () => {
    const empty = { status: 'downloaded', productCount: 0 } as const;
    expect(actionFor(flyer(empty))).toBe('reread');
    expect(actionFor(flyer({ ...empty, expired: true }))).toBeNull();
  });
});

describe('toDownload', () => {
  test('non quelli annullati a mano: si rileggono uno per uno', () => {
    expect(
      toDownload([flyer({ id: 'a' }), flyer({ id: 'b', cancelled: true }), flyer({ id: 'c' })]),
    ).toEqual(['a', 'c']);
  });

  test('only the idle flyers that are not expired', () => {
    const flyers = [
      flyer({ id: 'a', status: 'idle' }),
      flyer({ id: 'b', status: 'idle', expired: true }),
      flyer({ id: 'c', status: 'error' }),
      flyer({ id: 'd', status: 'queued' }),
      flyer({ id: 'e', status: 'downloaded' }),
      flyer({ id: 'f', status: 'idle' }),
    ];
    expect(toDownload(flyers)).toEqual(['a', 'f']);
  });
});

describe('isBusy', () => {
  test('busy while the automatic search is looking for new flyers', () => {
    expect(isBusy(place({ searching: true }))).toBe(true);
  });
  test('queued or downloading flyers', () => {
    expect(isBusy(place({ flyers: [flyer({ status: 'queued' })] }))).toBe(true);
    expect(isBusy(place({ flyers: [flyer({ status: 'downloading' })] }))).toBe(true);
  });

  test('not when everything is idle, downloaded or failed', () => {
    const flyers = [
      flyer({ status: 'idle' }),
      flyer({ status: 'downloaded' }),
      flyer({ status: 'error' }),
    ];
    expect(isBusy(place({ flyers }))).toBe(false);
  });

  test('a paused queue is busy even with nothing in it', () => {
    const queue: QueueState = { state: 'paused', availableGb: 5, neededGb: 8 };
    expect(isBusy(place({ queue }))).toBe(true);
  });

  test('the queue reading or waiting elsewhere is busy too', () => {
    const reading = { retailerName: 'PENNY', title: null, pagesRead: 1, pagesTotal: 9 };
    expect(isBusy(place({ activity: { reading, waiting: 0 } }))).toBe(true);
    expect(isBusy(place({ activity: { reading: null, waiting: 2 } }))).toBe(true);
  });

  test('a stopped queue is not', () => {
    expect(isBusy(place({ queue: { state: 'stopped', reason: 'x' } }))).toBe(false);
  });
});

describe('queueNotice', () => {
  test('paused: the memory needed and available', () => {
    expect(queueNotice({ state: 'paused', availableGb: 5, neededGb: 8 })).toBe(
      'In pausa: servono 8 GB di memoria libera, ora 5',
    );
  });

  test('stopped: the reason', () => {
    expect(queueNotice({ state: 'stopped', reason: 'Ollama non è avviato' })).toBe(
      'Ollama non è avviato',
    );
  });

  test('active: nothing', () => {
    expect(queueNotice({ state: 'active' })).toBeNull();
  });
});

describe('flyerStatus', () => {
  test('una parola per ogni stato, i letti solo se non hanno trovato niente', () => {
    expect(flyerStatus(flyer({ status: 'downloading', pagesRead: 3, pagesTotal: 12 }))).toBe(
      'Pagina 3 di 12',
    );
    expect(flyerStatus(flyer({ status: 'downloading', pagesRead: 3 }))).toBe('Pagina 3 di ?');
    expect(flyerStatus(flyer({ status: 'queued' }))).toBe('In coda');
    expect(flyerStatus(flyer({ status: 'downloaded', expired: true }))).toBe('Scaduto');
    expect(flyerStatus(flyer({ status: 'downloaded', skippedFromPage: 2 }))).toBe('Non è spesa');
    // Letto: niente da dire, se non che non ha trovato niente.
    expect(flyerStatus(flyer({ status: 'downloaded', productCount: 5 }))).toBeNull();
    expect(flyerStatus(flyer({ status: 'downloaded', productCount: 0 }))).toBe('Nessun prodotto');
    // Saltato o scaduto lo dicono anche senza prodotti.
    expect(flyerStatus(flyer({ status: 'downloaded', skippedFromPage: 1 }))).toBe('Non è spesa');
    expect(flyerStatus(flyer({ status: 'error' }))).toBe('Lettura non riuscita');
    expect(flyerStatus(flyer({ status: 'idle', cancelled: true }))).toBe('Annullato');
    expect(flyerStatus(flyer({ status: 'idle' }))).toBe('Da leggere');
  });
});

describe('sortFlyers', () => {
  const names = (list: SavedFlyer[]) => list.map((f) => `${f.retailerName} ${f.title ?? ''}`);
  const byShop: FlyerSort = { key: 'negozio', desc: false };
  const byDate: FlyerSort = { key: 'scadenza', desc: false };
  const lidl = flyer({ id: 'l', retailerName: 'Lidl', title: 'B', expiresOn: '2026-12-27' });
  const conadZ = flyer({ id: 'z', retailerName: 'Conad', title: 'Z', expiresOn: null });
  const conadA = flyer({ id: 'a', retailerName: 'Conad', title: 'A', expiresOn: '2026-12-24' });

  test('per negozio, poi per titolo; al contrario a richiesta', () => {
    expect(names(sortFlyers([lidl, conadZ, conadA], byShop))).toEqual([
      'Conad A',
      'Conad Z',
      'Lidl B',
    ]);
    expect(names(sortFlyers([lidl, conadZ, conadA], { ...byShop, desc: true }))).toEqual([
      'Lidl B',
      'Conad Z',
      'Conad A',
    ]);
  });

  test('per scadenza, senza data sempre in fondo', () => {
    expect(names(sortFlyers([lidl, conadZ, conadA], byDate))).toEqual([
      'Conad A',
      'Lidl B',
      'Conad Z',
    ]);
    expect(names(sortFlyers([lidl, conadZ, conadA], { ...byDate, desc: true }))).toEqual([
      'Lidl B',
      'Conad A',
      'Conad Z',
    ]);
  });

  test('a parità di scadenza, per negozio', () => {
    const md = flyer({ id: 'm', retailerName: 'MD', expiresOn: '2026-12-24' });
    const aldi = flyer({ id: 'x', retailerName: 'Aldi', expiresOn: '2026-12-24' });
    expect(names(sortFlyers([md, aldi], byDate))).toEqual(['Aldi ', 'MD ']);
  });

  test('gli scaduti sempre in fondo, in ogni ordine', () => {
    const old = flyer({ id: 'o', retailerName: 'Aldi', expiresOn: '2026-12-01', expired: true });
    const list = [old, lidl, conadZ, conadA];
    for (const sort of [byShop, { ...byShop, desc: true }, byDate, { ...byDate, desc: true }])
      expect(sortFlyers(list, sort).at(-1)?.id, JSON.stringify(sort)).toBe('o');
    // Fra gli scaduti, lo stesso ordine degli altri.
    const older = flyer({ id: 'p', retailerName: 'Coop', expiresOn: '2026-11-30', expired: true });
    expect(names(sortFlyers([older, old, lidl], byDate))).toEqual(['Lidl B', 'Coop ', 'Aldi ']);
  });

  test('non cambia l’elenco che riceve', () => {
    const list = [lidl, conadA];
    sortFlyers(list, byShop);
    expect(list).toEqual([lidl, conadA]);
  });
});

describe('productsText', () => {
  test('singolare e plurale', () => {
    expect(productsText(1)).toBe('1 prodotto');
    expect(productsText(292)).toBe('292 prodotti');
    expect(productsText(0)).toBe('0 prodotti');
  });
});

describe('shopGroups', () => {
  test('un gruppo per insegna, per nome, coi suoi volantini', () => {
    const g = shopGroups([
      flyer({ id: 'a', retailerSlug: 'conad-city', retailerName: 'Conad City' }),
      flyer({ id: 'b', retailerSlug: 'conad', retailerName: 'Conad' }),
      flyer({ id: 'c', retailerSlug: 'conad', retailerName: 'Conad' }),
    ]);
    expect(g.map((x) => [x.key, x.name, x.flyers.map((f) => f.id)])).toEqual([
      ['conad', 'Conad', ['b', 'c']],
      ['conad-city', 'Conad City', ['a']],
    ]);
  });

  test('senza slug la chiave è il nome', () => {
    const [g] = shopGroups([flyer({ id: 'a', retailerSlug: null, retailerName: 'Il Gigante' })]);
    expect(g?.key).toBe('Il Gigante');
    expect(g?.retailerSlug).toBeNull();
  });

  test('failed: un errore non scaduto; busy: in coda o in lettura', () => {
    const [a, b, c, d] = shopGroups([
      flyer({ id: '1', retailerSlug: 'a', retailerName: 'A', status: 'error' }),
      flyer({ id: '2', retailerSlug: 'b', retailerName: 'B', status: 'error', expired: true }),
      flyer({ id: '3', retailerSlug: 'c', retailerName: 'C', status: 'queued' }),
      flyer({ id: '4', retailerSlug: 'd', retailerName: 'D', status: 'downloading' }),
    ]);
    expect([a?.failed, a?.busy, b?.failed, c?.failed, c?.busy, d?.busy]).toEqual([
      true,
      false,
      false,
      false,
      true,
      true,
    ]);
  });

  test('nessun volantino, nessun gruppo', () => {
    expect(shopGroups([])).toEqual([]);
  });
});
