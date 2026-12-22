// What the flyer downloads share between the API and the page.
import type { Flyer, Place } from './types.ts';

export type FlyerStatus = 'idle' | 'queued' | 'downloading' | 'downloaded' | 'error';

/** A flyer saved (or being saved) for a place. */
export interface SavedFlyer {
  id: string;
  url: string;
  retailerSlug: string | null;
  retailerName: string;
  title: string | null;
  imageUrl: string;
  validity: string | null;
  /** "YYYY-MM-DD". */
  expiresOn: string | null;
  distance: string | null;
  status: FlyerStatus;
  error: string | null;
  pagesRead: number;
  pagesTotal: number | null;
  /** I prodotti salvati finora: durante la lettura cresce pagina per pagina. */
  productCount: number;
  expired: boolean;
  /** Saltato perché non è spesa, da questa pagina; null se non saltato. */
  skippedFromPage: number | null;
  /** Annullato a mano: né la ricerca automatica né "Leggi i nuovi" lo rimettono in coda. */
  cancelled: boolean;
}

export type QueueState =
  | { state: 'active' }
  | { state: 'paused'; availableGb: number; neededGb: number }
  | { state: 'stopped'; reason: string };

/**
 * What the queue is doing, wherever the flyers are: the one being read and how
 * many wait, also from another place or from shops no preset uses any more.
 */
export interface QueueActivity {
  reading: {
    retailerName: string;
    title: string | null;
    pagesRead: number;
    pagesTotal: number | null;
  } | null;
  waiting: number;
}

export type DownloadLevel = 'low' | 'medium' | 'high';

export interface LevelRules {
  label: string;
  /** Pause after each page, as a multiple of how long the page took. */
  rest: number;
  /** Free memory needed to read a page. */
  minFreeGb: number;
  unloadWhenIdle: boolean;
}

export const DOWNLOAD_LEVELS: Record<DownloadLevel, LevelRules> = {
  low: { label: 'Basso', rest: 1, minFreeGb: 12, unloadWhenIdle: true },
  medium: { label: 'Medio', rest: 0.5, minFreeGb: 8, unloadWhenIdle: false },
  high: { label: 'Alto', rest: 0, minFreeGb: 8, unloadWhenIdle: false },
};

export const DEFAULT_LEVEL: DownloadLevel = 'medium';

/** The flyers saved for a place. */
export interface PlaceFlyers {
  scannedAt: string | null;
  flyers: SavedFlyer[];
  queue: QueueState;
  level: DownloadLevel;
  /** La ricerca automatica sta cercando volantini nuovi: l'elenco può cambiare da solo. */
  searching: boolean;
  activity: QueueActivity;
}

export interface ScanResult extends PlaceFlyers {
  errors: string[];
}

export interface SearchResult {
  flyers: Flyer[];
  notDownloaded: number;
}

/** ~100 m: nearby places share sessions, pages and saved flyers. */
export const placeKey = (p: Pick<Place, 'lat' | 'lng'>): string =>
  `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`;

/** The same flyer URL opened at another page. */
export function flyerPageUrl(url: string, page: number): string {
  const u = new URL(url);
  u.searchParams.set('flyerPage', String(page));
  return u.toString();
}

const romeFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });

/** The calendar day in Italy, "YYYY-MM-DD". */
export const romeDay = (now: Date): string => romeFormat.format(now);

/** A flyer is over the day after its expiry day (Italian time). */
export const isPastExpiry = (expiresOn: string | null, now: Date): boolean =>
  expiresOn !== null && expiresOn < romeDay(now);
