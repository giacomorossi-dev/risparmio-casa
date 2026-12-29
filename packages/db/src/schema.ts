import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Dispensa (sotto-app): tutto user-scoped (FK a users.id, cascade).
// Modello: un PRODOTTO raggruppa più OPZIONI d'acquisto (marca/negozio/confezione/
// prezzo) — riuso del concetto €/unità di «Quale conviene?». La scorta è un registro
// di MOVIMENTI datati (carico/scarico in pezzi); la scorta corrente è calcolata.
// ─────────────────────────────────────────────────────────────────────────────

export const dispensaMovementType = pgEnum('dispensa_movement_type', ['add', 'remove']);

/** Come si tiene la scorta di una voce: a pezzi (i movimenti) o a occhio (un livello). */
export const dispensaTracking = pgEnum('dispensa_tracking', ['pieces', 'level']);

/** La marca buona (⭐ Qualità) o quella che costa meno (💸 Risparmio), come nel foglio. */
export const dispensaChoice = pgEnum('dispensa_choice', ['quality', 'saving']);

/**
 * Le categorie della dispensa (nell'interfaccia «Categoria»): Cucina, Lavatrice… Con l'icona e
 * il pastello delle categorie dei Volantini (`CATEGORY_ICONS`, `CATEGORY_COLORS` di
 * `@rc/dc/model`, controllati dall'API) e un ordine scelto dall'utente.
 */
export const dispensaSections = pgTable('dispensa_sections', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  icon: text('icon').notNull().default('package'),
  color: text('color').notNull().default('grigio'),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
export const dispensaStores = pgTable('dispensa_stores', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  address: text('address'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Le unità in cui una voce conta le sue soglie, oltre ai pezzi (null): litri, chili, lavaggi…
 * Le varianti si sommano convertendo la loro confezione (500 ml = 0,5 l).
 */
export const DISPENSA_COUNT_UNITS = [
  'l',
  'kg',
  'lavaggio',
  'capsula',
  'rotolo',
  'strappo',
] as const;

/**
 * Una voce della dispensa: quello che serve in casa («Detergente piatti»). Le varianti (i
 * prodotti: Svelto 1 l, Dexal 1 l) si sommano; il modo e le soglie stanno qui.
 */
export const dispensaGroups = pgTable(
  'dispensa_groups',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    sectionId: uuid('section_id').references(() => dispensaSections.id, { onDelete: 'set null' }),
    tracking: dispensaTracking('tracking').notNull().default('pieces'),
    /** a occhio: 0 finito, 1 poco, 2 medio, 3 tanto; null finché non lo si sceglie */
    level: smallint('level'),
    /** l'ultima volta che si è scelto o confermato il livello */
    levelCheckedAt: timestamp('level_checked_at', { withTimezone: true }),
    /** a pezzi: sotto questa quantità è «poco» (ti serve); null = 1 pezzo o meno */
    lowBelow: numeric('low_below', { precision: 12, scale: 4 }),
    /** a pezzi: da questa quantità è «tanto», sotto «medio»; null = nessuno dei due */
    fullFrom: numeric('full_from', { precision: 12, scale: 4 }),
    /** l'unità delle soglie (`DISPENSA_COUNT_UNITS`); null = pezzi */
    countUnit: text('count_unit'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('dispensa_groups_level_range', sql`${t.level} between 0 and 3`)],
);

export const dispensaProducts = pgTable('dispensa_products', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** la voce di cui il prodotto è una variante */
  groupId: uuid('group_id')
    .notNull()
    .references(() => dispensaGroups.id, { onDelete: 'cascade' }),
  brand: text('brand'),
  /** il nome che la distingue dalle altre della stessa marca: «Maxipacco», «Ricarica» */
  variantName: text('variant_name'),
  /** quanto c'è in un pezzo (una bottiglia, un rotolo), nell'unità della marca, es. 1 Litro */
  packageQty: numeric('package_qty', { precision: 12, scale: 4 }),
  /** unità di misura del prodotto, es. Litro / Kilo / Lavaggio / Unità */
  unit: text('unit'),
  choice: dispensaChoice('choice'),
  /** note libere (colonna "Extra" del foglio) */
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Le confezioni in cui si compra una marca: la singola, il pacco da 6, da 12. Ognuna ha i
 * suoi pezzi, il suo prezzo e il suo negozio; la scorta della marca conta i pezzi, e un
 * carico di una confezione li aggiunge tutti.
 */
export const dispensaPacks = pgTable(
  'dispensa_packs',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
    /** quanti pezzi: 1 la singola, 6 il pacco da 6 */
    pieces: integer('pieces').notNull().default(1),
    /** prezzo della confezione in € */
    price: numeric('price', { precision: 12, scale: 4 }),
    storeId: uuid('store_id').references(() => dispensaStores.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('dispensa_packs_pieces_range', sql`${t.pieces} between 1 and 999`),
    index('dispensa_packs_product_idx').on(t.productId),
  ],
);

/** I byte grezzi (bytea): drizzle-orm 0.45 non ha un tipo suo. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

/** La foto di un prodotto, una sola: rimpicciolita nel browser (lato lungo ≤ 800 px). */
export const dispensaProductImages = pgTable('dispensa_product_images', {
  productId: uuid('product_id')
    .primaryKey()
    .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** image/webp, image/jpeg o image/png */
  contentType: text('content_type').notNull(),
  data: bytea('data').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dispensaStockMovements = pgTable('dispensa_stock_movements', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  productId: uuid('product_id')
    .notNull()
    .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
  type: dispensaMovementType('type').notNull(),
  /** quantità in pezzi/confezioni (interi) */
  quantity: integer('quantity').notNull(),
  /** data effettiva del movimento (default oggi) */
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  storeId: uuid('store_id').references(() => dispensaStores.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Dalla spesa alla dispensa: un prodotto dei preset di Volantini (per nome, la chiave
 * `productKey`) → la voce della dispensa in cui vanno i suoi acquisti.
 */
export const dispensaLinks = pgTable(
  'dispensa_links',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    productKey: text('product_key').notNull(),
    productId: uuid('product_id')
      .notNull()
      .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
    /** la confezione scelta l'ultima volta; null = un pezzo */
    packId: uuid('pack_id').references(() => dispensaPacks.id, { onDelete: 'set null' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productKey] })],
);

/**
 * I carichi della spesa già fatti (l'id lo sceglie il browser): riprovare non raddoppia,
 * e risponde quante voci erano cambiate (`updated`).
 */
export const dispensaStockIns = pgTable(
  'dispensa_stock_ins',
  {
    id: uuid('id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    updated: integer('updated').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export type DispensaSection = typeof dispensaSections.$inferSelect;
export type NewDispensaSection = typeof dispensaSections.$inferInsert;
export type DispensaStore = typeof dispensaStores.$inferSelect;
export type NewDispensaStore = typeof dispensaStores.$inferInsert;
export type DispensaGroup = typeof dispensaGroups.$inferSelect;
export type NewDispensaGroup = typeof dispensaGroups.$inferInsert;
export type DispensaProduct = typeof dispensaProducts.$inferSelect;
export type NewDispensaProduct = typeof dispensaProducts.$inferInsert;
export type DispensaPack = typeof dispensaPacks.$inferSelect;
export type DispensaStockMovement = typeof dispensaStockMovements.$inferSelect;
export type NewDispensaStockMovement = typeof dispensaStockMovements.$inferInsert;

// --- Volantini -------------------------------------------------------------
// Tipi strutturali minimi dei jsonb: @rc/db non dipende dal codice di dove-conviene.
type JsonPlace = { name: string; zip: string | null; lat: number; lng: number };
/** Icona e colore sono nomi controllati dall'API (`CATEGORY_ICONS`, `CATEGORY_COLORS`). */
type JsonProductCategory = { id: string; name: string; icon: string; color: string };
type JsonProductQuery = {
  name: string;
  expression?: string | undefined;
  maxPrice?: number | undefined;
};
// Uguali a FlyerStatus e DownloadLevel di @rc/dc/model, che qui non si importa.
type FlyerStatus = 'idle' | 'queued' | 'downloading' | 'downloaded' | 'error';
type DownloadLevel = 'low' | 'medium' | 'high';

/** Elenco delle insegne di dc (kind: negozio o marchio). */
export const volantiniRetailers = pgTable('volantini_retailers', {
  slug: text('slug').primaryKey(),
  name: text('name').notNull(),
  imageUrl: text('image_url').notNull(),
  categorySlug: text('category_slug').notNull(),
  kind: text('kind').$type<'store' | 'brand'>().notNull(),
});

/** Riga singola (id = 1): quando l'elenco è stato aggiornato, l'eventuale parziale, l'ultimo errore. */
export const volantiniCatalogState = pgTable('volantini_catalog_state', {
  id: smallint('id').primaryKey().default(1),
  updatedAt: timestamp('updated_at', { withTimezone: true }),
  partial: jsonb('partial').$type<Record<string, unknown>>(),
  lastError: text('last_error'),
});

/** Un volantino di dc, uguale per tutte le località che lo mostrano (unico per dc_flyer_id). */
export const volantiniFlyers = pgTable('volantini_flyers', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  dcFlyerId: text('dc_flyer_id').notNull().unique(),
  url: text('url').notNull(),
  retailerSlug: text('retailer_slug'),
  retailerName: text('retailer_name').notNull(),
  title: text('title'),
  imageUrl: text('image_url').notNull(),
  categorySlug: text('category_slug').notNull(),
  validity: text('validity'),
  expiresOn: date('expires_on', { mode: 'string' }),
  publicationId: text('publication_id'),
  status: text('status').$type<FlyerStatus>().notNull().default('idle'),
  error: text('error'),
  pagesTotal: integer('pages_total'),
  pagesRead: integer('pages_read').notNull().default(0),
  /** Saltato perché non è spesa: la prima delle 2 pagine non spesa di fila (null = non saltato). */
  skippedFromPage: integer('skipped_from_page'),
  /** "Leggi comunque": questo volantino si legge tutto, senza il controllo della spesa. */
  readAll: boolean('read_all').notNull().default(false),
  queuedAt: timestamp('queued_at', { withTimezone: true }),
  /** Annullato a mano: la ricerca automatica non lo rimette in coda (null = no). "Leggi" lo toglie. */
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  downloadedAt: timestamp('downloaded_at', { withTimezone: true }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
});

export const volantiniFlyerProducts = pgTable(
  'volantini_flyer_products',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    flyerId: uuid('flyer_id')
      .notNull()
      .references(() => volantiniFlyers.id, { onDelete: 'cascade' }),
    page: integer('page').notNull(),
    position: integer('position').notNull(),
    name: text('name').notNull(),
    price: doublePrecision('price'),
  },
  (t) => [
    unique('volantini_flyer_products_flyer_page_position_unique').on(t.flyerId, t.page, t.position),
  ],
);

/** Quali volantini ha visto una località (place_key: coordinate a ~100 m). */
export const volantiniPlaceFlyers = pgTable(
  'volantini_place_flyers',
  {
    placeKey: text('place_key').notNull(),
    flyerId: uuid('flyer_id')
      .notNull()
      .references(() => volantiniFlyers.id, { onDelete: 'cascade' }),
    distance: text('distance'),
    seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.placeKey, t.flyerId] })],
);

/** Riga singola (id = 1): il livello di risorse dei download e la spunta "solo spesa". */
export const volantiniDownloadSettings = pgTable('volantini_download_settings', {
  id: smallint('id').primaryKey().default(1),
  level: text('level').$type<DownloadLevel>().notNull().default('medium'),
  onlyGroceries: boolean('only_groceries').notNull().default(true),
});

/** La ricerca automatica dei volantini nuovi (riga unica): l'ultima esecuzione e com'è andata. */
export const volantiniAutoScan = pgTable('volantini_auto_scan', {
  id: smallint('id').primaryKey().default(1),
  ranAt: timestamp('ran_at', { withTimezone: true }),
  /** L'ultima esecuzione senza errori. */
  succeededAt: timestamp('succeeded_at', { withTimezone: true }),
  /** Le esecuzioni dall'ultima mezzanotte di Roma: dopo un errore si riprova, ma al più 4 al giorno. */
  attempts: integer('attempts').notNull().default(0),
  /** Quanti volantini ha messo in coda l'ultima esecuzione. */
  queued: integer('queued').notNull().default(0),
  errors: jsonb('errors').$type<string[]>().notNull().default([]),
});

export const volantiniPresets = pgTable(
  'volantini_presets',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    name: text('name').notNull(),
    retailers: jsonb('retailers').$type<string[]>().notNull(),
    products: jsonb('products').$type<JsonProductQuery[]>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.id] })],
);

export const volantiniShoppingItems = pgTable(
  'volantini_shopping_items',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    productName: text('product_name').notNull(),
    productImage: text('product_image'),
    price: doublePrecision('price'),
    flyerName: text('flyer_name').notNull(),
    flyerUrl: text('flyer_url').notNull(),
    validUntil: text('valid_until'),
    retailerSlug: text('retailer_slug'),
    flyerTitle: text('flyer_title'),
    flyerImage: text('flyer_image'),
    page: integer('page'),
    query: text('query'),
    addedAt: timestamp('added_at', { withTimezone: true }).notNull().defaultNow(),
    purchased: boolean('purchased').notNull().default(false),
    // Quanti prenderne; le righe salvate prima valgono 1.
    quantity: doublePrecision('quantity').notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.userId, t.position] })],
);

/**
 * Gli acquisti registrati chiudendo una lista ("Ho fatto la spesa" o la
 * chiusura d'obbligo). Tutto quello che si sapeva della voce, più quanto e a
 * che prezzo; la pulizia dei volantini non li tocca. `id` lo sceglie il
 * browser, così una chiusura rimandata non li duplica.
 */
export const volantiniPurchases = pgTable(
  'volantini_purchases',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    id: text('id').notNull(),
    /** Il giorno della spesa, YYYY-MM-DD. */
    day: text('day').notNull(),
    retailerSlug: text('retailer_slug'),
    retailerName: text('retailer_name').notNull(),
    flyerTitle: text('flyer_title'),
    flyerUrl: text('flyer_url').notNull(),
    flyerImage: text('flyer_image'),
    page: integer('page'),
    productName: text('product_name').notNull(),
    productImage: text('product_image'),
    query: text('query'),
    flyerPrice: doublePrecision('flyer_price'),
    /** A pezzo. */
    paidPrice: doublePrecision('paid_price').notNull(),
    /** Anche decimale, per i prodotti a peso. */
    quantity: doublePrecision('quantity').notNull(),
    validUntil: text('valid_until'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index('volantini_purchases_user_day_idx').on(t.userId, t.day),
  ],
);

export const volantiniSettings = pgTable('volantini_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  place: jsonb('place').$type<JsonPlace>(),
});

/**
 * Le categorie dei prodotti dell'utente e a quali prodotti (per nome) vanno:
 * una riga, salvata intera come i preset. Vedi `product-categories.ts` in @rc/dc.
 */
export const volantiniCategories = pgTable('volantini_categories', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  list: jsonb('list').$type<JsonProductCategory[]>().notNull().default([]),
  byProduct: jsonb('by_product').$type<Record<string, string>>().notNull().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type VolantiniRetailer = typeof volantiniRetailers.$inferSelect;
export type NewVolantiniRetailer = typeof volantiniRetailers.$inferInsert;
export type VolantiniCatalogState = typeof volantiniCatalogState.$inferSelect;
export type NewVolantiniCatalogState = typeof volantiniCatalogState.$inferInsert;
export type VolantiniFlyer = typeof volantiniFlyers.$inferSelect;
export type NewVolantiniFlyer = typeof volantiniFlyers.$inferInsert;
export type VolantiniFlyerProduct = typeof volantiniFlyerProducts.$inferSelect;
export type NewVolantiniFlyerProduct = typeof volantiniFlyerProducts.$inferInsert;
export type VolantiniPlaceFlyer = typeof volantiniPlaceFlyers.$inferSelect;
export type NewVolantiniPlaceFlyer = typeof volantiniPlaceFlyers.$inferInsert;
export type VolantiniPreset = typeof volantiniPresets.$inferSelect;
export type NewVolantiniPreset = typeof volantiniPresets.$inferInsert;
export type VolantiniShoppingItem = typeof volantiniShoppingItems.$inferSelect;
export type VolantiniPurchase = typeof volantiniPurchases.$inferSelect;
export type NewVolantiniShoppingItem = typeof volantiniShoppingItems.$inferInsert;
export type VolantiniSettings = typeof volantiniSettings.$inferSelect;
export type NewVolantiniSettings = typeof volantiniSettings.$inferInsert;
