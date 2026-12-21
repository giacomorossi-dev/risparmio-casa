// What the Volantini tab does with each flyer, and what it says about the queue.

import type { PlaceFlyers, QueueState, SavedFlyer } from '@rc/dc/model';

export function actionFor(f: SavedFlyer): 'download' | 'cancel' | 'retry' | 'readAll' | null {
  if (f.status === 'queued' || f.status === 'downloading') return 'cancel';
  if (f.expired) return null;
  if (f.status === 'idle') return 'download';
  if (f.status === 'error') return 'retry';
  // Saltato perché non è spesa: "Leggi comunque" lo rilegge tutto.
  if (f.skippedFromPage !== null) return 'readAll';
  return null;
}

/**
 * The ids "Leggi i nuovi" queues: idle flyers that are not expired and were not
 * cancelled by hand (those go back one by one, with their own "Leggi").
 */
export const toDownload = (flyers: readonly SavedFlyer[]): string[] =>
  flyers.filter((f) => f.status === 'idle' && !f.expired && !f.cancelled).map((f) => f.id);

/**
 * Something is queued, downloading (here or anywhere: the queue reads every
 * place), waiting for memory, or being searched for: worth polling.
 */
export const isBusy = (data: PlaceFlyers): boolean =>
  data.searching ||
  data.queue.state === 'paused' ||
  data.activity.reading !== null ||
  data.activity.waiting > 0 ||
  data.flyers.some((f) => f.status === 'queued' || f.status === 'downloading');

export function queueNotice(queue: QueueState): string | null {
  if (queue.state === 'paused') {
    return `In pausa: servono ${queue.neededGb} GB di memoria libera, ora ${queue.availableGb}`;
  }
  return queue.state === 'stopped' ? queue.reason : null;
}
