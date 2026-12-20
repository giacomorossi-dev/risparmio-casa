// What the flyers panel says about each flyer, the queue and the last scan.

import { type PlaceFlyers, type QueueState, romeDay, type SavedFlyer } from '@rc/dc/model';

export function statusText(f: SavedFlyer): string {
  switch (f.status) {
    case 'downloaded':
      if (f.skippedFromPage !== null) {
        return f.expired
          ? 'saltato, scaduto'
          : `saltato: non è spesa (da pag. ${f.skippedFromPage})`;
      }
      return f.expired ? 'scaricato, scaduto' : 'scaricato';
    case 'queued':
      return 'in coda';
    case 'downloading':
      return `in scaricamento ${f.pagesRead}/${f.pagesTotal ?? '?'}`;
    case 'idle':
      return f.expired ? 'scaduto' : 'da scaricare';
    case 'error':
      return f.expired ? 'scaduto' : 'errore';
  }
}

export function actionFor(f: SavedFlyer): 'download' | 'cancel' | 'retry' | 'readAll' | null {
  if (f.status === 'queued' || f.status === 'downloading') return 'cancel';
  if (f.expired) return null;
  if (f.status === 'idle') return 'download';
  if (f.status === 'error') return 'retry';
  // Saltato perché non è spesa: "Leggi comunque" lo rilegge tutto.
  if (f.skippedFromPage !== null) return 'readAll';
  return null;
}

/** The ids "Scarica tutti" queues: idle flyers that are not expired. */
export const toDownload = (flyers: readonly SavedFlyer[]): string[] =>
  flyers.filter((f) => f.status === 'idle' && !f.expired).map((f) => f.id);

/** Something is queued, downloading, or waiting for memory: worth polling. */
export const isBusy = (data: PlaceFlyers): boolean =>
  data.queue.state === 'paused' ||
  data.flyers.some((f) => f.status === 'queued' || f.status === 'downloading');

const timeFormat = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "10/12" of an Italian-time "YYYY-MM-DD". */
const dayMonth = (day: string): string => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

const dayBefore = (day: string): string =>
  new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export function panelSummary(data: PlaceFlyers, now: Date): string {
  if (data.scannedAt === null) return 'Nessuna scansione per questa località';
  const scanned = new Date(data.scannedAt);
  const day = romeDay(scanned);
  const today = romeDay(now);
  const when =
    day === today ? 'di oggi' : day === dayBefore(today) ? 'di ieri' : `del ${dayMonth(day)}`;
  const total = data.flyers.length;
  const downloaded = data.flyers.filter((f) => f.status === 'downloaded').length;
  return `${total} trovat${total === 1 ? 'o' : 'i'}, ${downloaded} scaricat${downloaded === 1 ? 'o' : 'i'} · scansione ${when} ${timeFormat.format(scanned)}`;
}

export function queueNotice(queue: QueueState): string | null {
  if (queue.state === 'paused') {
    return `In pausa: servono ${queue.neededGb} GB di memoria libera, ora ${queue.availableGb}`;
  }
  return queue.state === 'stopped' ? queue.reason : null;
}

/** The ids of the downloaded flyers; null until the flyers are known. */
export const downloadedIds = (data: PlaceFlyers | null): string[] | null =>
  data ? data.flyers.filter((f) => f.status === 'downloaded').map((f) => f.id) : null;
