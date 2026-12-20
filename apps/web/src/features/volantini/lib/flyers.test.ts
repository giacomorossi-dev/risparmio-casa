import type { PlaceFlyers, QueueState, SavedFlyer } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';

import {
  actionFor,
  downloadedIds,
  isBusy,
  panelSummary,
  queueNotice,
  statusText,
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
  expired: false,
  skippedFromPage: null,
  ...over,
});

const place = (over: Partial<PlaceFlyers> = {}): PlaceFlyers => ({
  scannedAt: null,
  flyers: [],
  queue: { state: 'active' },
  level: 'medium',
  ...over,
});

describe('statusText', () => {
  test('one text per state', () => {
    expect(statusText(flyer({ status: 'idle' }))).toBe('da scaricare');
    expect(statusText(flyer({ status: 'queued' }))).toBe('in coda');
    expect(statusText(flyer({ status: 'downloaded' }))).toBe('scaricato');
    expect(statusText(flyer({ status: 'error' }))).toBe('errore');
  });

  test('downloading shows the pages read, "?" while the total is unknown', () => {
    const base = { status: 'downloading', pagesRead: 12 } as const;
    expect(statusText(flyer({ ...base, pagesTotal: 40 }))).toBe('in scaricamento 12/40');
    expect(statusText(flyer({ ...base, pagesTotal: null }))).toBe('in scaricamento 12/?');
  });

  test('expired: "scaduto" if not downloaded, "scaricato, scaduto" if it was', () => {
    expect(statusText(flyer({ status: 'idle', expired: true }))).toBe('scaduto');
    expect(statusText(flyer({ status: 'error', expired: true }))).toBe('scaduto');
    expect(statusText(flyer({ status: 'downloaded', expired: true }))).toBe('scaricato, scaduto');
  });

  test('skipped: the page it was skipped from; "saltato, scaduto" once expired', () => {
    const skipped = { status: 'downloaded', skippedFromPage: 3 } as const;
    expect(statusText(flyer(skipped))).toBe('saltato: non è spesa (da pag. 3)');
    expect(statusText(flyer({ ...skipped, expired: true }))).toBe('saltato, scaduto');
  });
});

describe('actionFor', () => {
  test('download, cancel and retry by state', () => {
    expect(actionFor(flyer({ status: 'idle' }))).toBe('download');
    expect(actionFor(flyer({ status: 'queued' }))).toBe('cancel');
    expect(actionFor(flyer({ status: 'downloading' }))).toBe('cancel');
    expect(actionFor(flyer({ status: 'error' }))).toBe('retry');
  });

  test('nothing for downloaded flyers or expired ones that are not in the queue', () => {
    expect(actionFor(flyer({ status: 'downloaded' }))).toBeNull();
    expect(actionFor(flyer({ status: 'idle', expired: true }))).toBeNull();
    expect(actionFor(flyer({ status: 'error', expired: true }))).toBeNull();
  });

  test('skipped flyers offer "Leggi comunque", unless expired', () => {
    const skipped = { status: 'downloaded', skippedFromPage: 3 } as const;
    expect(actionFor(flyer(skipped))).toBe('readAll');
    expect(actionFor(flyer({ ...skipped, expired: true }))).toBeNull();
  });
});

describe('toDownload', () => {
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

  test('a stopped queue is not', () => {
    expect(isBusy(place({ queue: { state: 'stopped', reason: 'x' } }))).toBe(false);
  });
});

describe('panelSummary', () => {
  const now = new Date('2026-12-12T12:00:00+01:00');
  const found = (n: number, downloaded: number) =>
    Array.from({ length: n }, (_, i) =>
      flyer({ id: String(i), status: i < downloaded ? 'downloaded' : 'idle' }),
    );

  test('today', () => {
    const data = place({ scannedAt: '2026-12-12T10:32:00+01:00', flyers: found(5, 1) });
    expect(panelSummary(data, now)).toBe('5 trovati, 1 scaricato · scansione di oggi 10:32');
  });

  test('yesterday', () => {
    const data = place({ scannedAt: '2026-12-11T18:05:00+01:00', flyers: found(5, 2) });
    expect(panelSummary(data, now)).toBe('5 trovati, 2 scaricati · scansione di ieri 18:05');
  });

  test('another day', () => {
    const data = place({ scannedAt: '2026-12-10T09:00:00+01:00', flyers: found(1, 0) });
    expect(panelSummary(data, now)).toBe('1 trovato, 0 scaricati · scansione del 10/12 09:00');
  });

  test('no scan yet', () => {
    expect(panelSummary(place(), now)).toBe('Nessuna scansione per questa località');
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

describe('downloadedIds', () => {
  test('null until the flyers are known', () => {
    expect(downloadedIds(null)).toBeNull();
  });

  test('only the downloaded flyers', () => {
    const data = place({
      flyers: [
        flyer({ id: 'a', status: 'downloaded' }),
        flyer({ id: 'b', status: 'downloading' }),
        flyer({ id: 'c', status: 'idle' }),
      ],
    });
    expect(downloadedIds(data)).toEqual(['a']);
    expect(downloadedIds(place())).toEqual([]);
  });
});
