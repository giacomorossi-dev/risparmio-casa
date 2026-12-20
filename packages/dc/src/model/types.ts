// Domain and API types shared by the API server and the client.
import type { Category } from './categories.ts';

/** Where to look for flyers: a town or one of its postal codes. */
export interface Place {
  name: string;
  /** Set when a postal code was picked (or found via geolocation). */
  zip: string | null;
  lat: number;
  lng: number;
}

/** A location suggestion from GET /api/places. */
export interface PlaceSuggestion extends Place {
  /** dc-style text: "Reggiolo, Reggio nell'Emilia, Italia", "47921, Rimini, Italia". */
  label: string;
}

export interface Product {
  name: string;
  imageUrl: string | null;
  price: number | null;
  /** The searched product it was found for, as typed in the preset. */
  query?: string;
  /** The flyer page it was read from. */
  page?: number;
}

/**
 * A dc retailer ("insegna"): one per chain nationwide, e.g. "Conad City";
 * its stores and flyers vary by area.
 */
export interface Retailer {
  name: string;
  /** dc's id for the retailer, as in /volantino/conad-city. */
  slug: string;
  imageUrl: string;
  category: Category;
  /**
   * "store": a chain with its own points of sale; "brand": sold by other
   * chains (Barilla, Garnier…). Unknown for local retailers not in the list.
   */
  kind?: 'store' | 'brand';
}

/** How far a build of the retailer list got. */
export interface BuildProgress {
  /** Reading dc's sitemaps, then every retailer page, then re-checking kinds. */
  phase: 'sitemaps' | 'pages' | 'kinds';
  done: number;
  total: number;
}

/** GET /api/retailers/status: the local retailer list and its builds. */
export interface CatalogStatus {
  /** When the local list was last built; null until the first build ends. */
  updatedAt: string | null;
  count: number;
  /** A build is running: the first one, or an update (the old list stays). */
  building: boolean;
  progress: BuildProgress | null;
  /** Why the last build failed, if it did. */
  error: string | null;
}

/**
 * A selected retailer or, once scraped, one of its flyers near the chosen
 * place with the matching products.
 */
export interface Flyer {
  /** The retailer, e.g. "Conad". */
  name: string;
  /** The cover of the flyer; for a retailer choice, its logo. */
  imageUrl: string;
  category: Category;
  /** Retailer slug; missing in presets saved before it existed. */
  slug?: string;
  url?: string;
  validUntil?: string;
  products?: Product[];
  /** The flyer's own name, e.g. "BIS", "Sottocosto". */
  title?: string;
  /** As dc says it: "Scade domenica", "Valido da domani". */
  validity?: string;
  /** To the nearest store: "277 m", "1.1 km". */
  distance?: string;
}

/** Un prodotto del preset: una regola di ricerca (vedi rules.ts). */
export interface ProductQuery {
  /** Come si chiama: il titolo dei risultati e il nome negli acquisti. */
  name: string;
  /** Cosa cercare ("pizza or italpizza -buitoni"); mancante o vuota = il nome. */
  expression?: string | undefined;
  maxPrice?: number;
}
