// What the Volantini tab does with each flyer, and what it says about the queue.

import type { PlaceFlyers, QueueState, SavedFlyer } from '@rc/dc/model';

export function actionFor(
  f: SavedFlyer,
): 'download' | 'cancel' | 'retry' | 'readAll' | 'reread' | null {
  if (f.status === 'queued' || f.status === 'downloading') return 'cancel';
  if (f.expired) return null;
  if (f.status === 'idle') return 'download';
  if (f.status === 'error') return 'retry';
  // Saltato perché non è spesa: "Leggi comunque" lo rilegge tutto.
  if (f.skippedFromPage !== null) return 'readAll';
  // Letto senza trovare prodotti: "Rileggi" lo rilegge tutto, senza controllo "solo spesa".
  if (f.productCount === 0) return 'reread';
  return null;
}

/** Saltato perché non è spesa: letto fino a una pagina, poi lasciato. */
export const isSkipped = (f: SavedFlyer): boolean =>
  f.status === 'downloaded' && f.skippedFromPage !== null;

/**
 * Lo stato di un volantino in una parola o due, come lo mostra la scheda Volantini;
 * null per un volantino letto che ha trovato prodotti: non c'è niente da dire.
 */
export function flyerStatus(f: SavedFlyer): string | null {
  if (f.status === 'downloading') return `Pagina ${f.pagesRead} di ${f.pagesTotal ?? '?'}`;
  if (f.status === 'queued') return 'In coda';
  if (f.expired) return 'Scaduto';
  if (isSkipped(f)) return 'Non è spesa';
  if (f.status === 'downloaded') return f.productCount === 0 ? 'Nessun prodotto' : null;
  if (f.status === 'error') return 'Lettura non riuscita';
  if (f.cancelled) return 'Annullato';
  return 'Da leggere';
}

export const productsText = (n: number): string => `${n} prodott${n === 1 ? 'o' : 'i'}`;

export const flyersText = (n: number): string => `${n} volantin${n === 1 ? 'o' : 'i'}`;

/** Ha senso dire quanti prodotti ha: letto, o almeno una pagina letta. */
export const hasProductCount = (f: SavedFlyer): boolean =>
  f.status === 'downloaded' || f.pagesRead > 0;

export interface FlyerSort {
  key: 'negozio' | 'scadenza';
  desc: boolean;
}

const byShop = (a: SavedFlyer, b: SavedFlyer) =>
  a.retailerName.localeCompare(b.retailerName, 'it') ||
  (a.title ?? '').localeCompare(b.title ?? '', 'it');

/**
 * Per negozio (poi titolo) o per scadenza; gli scaduti sempre in fondo (non servono
 * più per la spesa), e senza scadenza in fondo agli altri.
 */
export function sortFlyers(list: readonly SavedFlyer[], sort: FlyerSort): SavedFlyer[] {
  const sign = sort.desc ? -1 : 1;
  return [...list].sort((a, b) => {
    if (a.expired !== b.expired) return a.expired ? 1 : -1;
    if (sort.key === 'negozio') return sign * byShop(a, b);
    if (a.expiresOn === b.expiresOn) return byShop(a, b);
    if (a.expiresOn === null) return 1;
    if (b.expiresOn === null) return -1;
    return sign * a.expiresOn.localeCompare(b.expiresOn);
  });
}

/** Un'insegna nella scheda Volantini, coi suoi volantini. */
export interface ShopGroup {
  /** Lo slug; il nome se manca. Conad, Conad City e Conad Superstore sono insegne diverse. */
  key: string;
  name: string;
  retailerSlug: string | null;
  /** Nell'ordine ricevuto. */
  flyers: SavedFlyer[];
  /** Un volantino non scaduto la cui lettura non è riuscita. */
  failed: boolean;
  /** Un volantino in lettura o in coda. */
  busy: boolean;
}

/** Le insegne dei volantini, per nome. */
export function shopGroups(flyers: readonly SavedFlyer[]): ShopGroup[] {
  const groups = new Map<string, ShopGroup>();
  for (const f of flyers) {
    const key = f.retailerSlug ?? f.retailerName;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        name: f.retailerName,
        retailerSlug: f.retailerSlug,
        flyers: [],
        failed: false,
        busy: false,
      };
      groups.set(key, g);
    }
    g.flyers.push(f);
    if (f.status === 'error' && !f.expired) g.failed = true;
    if (f.status === 'queued' || f.status === 'downloading') g.busy = true;
  }
  return [...groups.values()].sort(
    (a, b) => a.name.localeCompare(b.name, 'it') || a.key.localeCompare(b.key, 'it'),
  );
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
