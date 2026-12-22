// Preset, preset attivo, località e lista della spesa dell'utente, nel DB.
// dove-conviene li teneva nel localStorage; qui si salvano per intero, così le
// funzioni pure del client restano quelle di prima. Gli istanti sono ms nel
// modello e `Date` nelle colonne: la conversione sta tutta in questo file.

import { type Database, schema } from '@rc/db';
import {
  type DoveConvieneData,
  NO_CATEGORIES,
  type Place,
  type Preset,
  type ProductCategories,
  type ShoppingItem,
} from '@rc/dc/model';
import { count, eq, sql } from 'drizzle-orm';

export interface VolantiniState {
  presets: Preset[];
  activePresetId: string | null;
  place: Place | null;
  shoppingList: ShoppingItem[];
  categories: ProductCategories;
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Il database, o una transazione aperta su di esso. */
type Executor = Database | Tx;

/** Volantini ha già dei dati: l'importazione non si fa. */
export class NotEmptyError extends Error {
  constructor() {
    super('Volantini ha già dei dati');
  }
}

/**
 * Serializza, fino alla fine della transazione, chi sostituisce i dati di uno
 * stesso utente: senza, due "elimina e inserisci" sovrapposti (READ COMMITTED)
 * non vedono le righe l'uno dell'altro e il secondo va in conflitto sulla chiave.
 * Vale l'ultimo salvataggio. Lo prende anche l'importazione.
 */
export async function lockUserData(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`volantini:${userId}`}))`);
}

const {
  volantiniPresets,
  volantiniShoppingItems,
  volantiniSettings,
  volantiniPurchases,
  volantiniCategories,
} = schema;

export async function loadState(db: Database, userId: string): Promise<VolantiniState> {
  const [presetRows, itemRows, settings, categoryRows] = await Promise.all([
    db.select().from(volantiniPresets).where(eq(volantiniPresets.userId, userId)),
    db
      .select()
      .from(volantiniShoppingItems)
      .where(eq(volantiniShoppingItems.userId, userId))
      .orderBy(volantiniShoppingItems.position),
    db.select().from(volantiniSettings).where(eq(volantiniSettings.userId, userId)),
    db.select().from(volantiniCategories).where(eq(volantiniCategories.userId, userId)),
  ]);

  const presets: Preset[] = presetRows
    .map((r) => ({
      id: r.id,
      name: r.name,
      retailers: r.retailers,
      products: r.products.map((p) => ({
        name: p.name,
        ...(p.expression !== undefined && { expression: p.expression }),
        ...(p.maxPrice !== undefined && { maxPrice: p.maxPrice }),
      })),
      createdAt: r.createdAt.getTime(),
      updatedAt: r.updatedAt.getTime(),
    }))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));

  // I campi opzionali tornano assenti, non null: il giro salva→leggi è identico.
  const shoppingList: ShoppingItem[] = itemRows.map((r) => ({
    productName: r.productName,
    productImage: r.productImage,
    price: r.price,
    flyerName: r.flyerName,
    flyerUrl: r.flyerUrl,
    validUntil: r.validUntil,
    ...(r.retailerSlug !== null && { retailerSlug: r.retailerSlug }),
    ...(r.flyerTitle !== null && { flyerTitle: r.flyerTitle }),
    ...(r.flyerImage !== null && { flyerImage: r.flyerImage }),
    ...(r.query !== null && { query: r.query }),
    ...(r.page !== null && { page: r.page }),
    addedAt: r.addedAt.getTime(),
    purchased: r.purchased,
    quantity: r.quantity,
  }));

  const s = settings[0];
  return {
    presets,
    activePresetId: s?.activePresetId ?? null,
    place: s?.place ?? null,
    shoppingList,
    // Icona e colore li ha controllati lo schema dell'API al salvataggio.
    categories: categoryRows[0]
      ? ({
          list: categoryRows[0].list,
          byProduct: categoryRows[0].byProduct,
        } as ProductCategories)
      : NO_CATEGORIES,
  };
}

/**
 * Sostituisce tutti i preset, in transazione. `legacyRetailerNames` non ha una
 * colonna e si perde nel salvataggio: dove-conviene lo scartava "al salvataggio
 * successivo" allo stesso modo, e l'importazione risolve i nomi prima di salvare.
 */
/**
 * Salva i preset e dice quali insegne sono entrate o uscite dall'unione di tutti
 * i preset (in ordine alfabetico): un'insegna tolta da un preset ma ancora in un
 * altro non è né l'una né l'altra.
 */
export async function savePresets(
  db: Database,
  userId: string,
  presets: Preset[],
): Promise<{ added: string[]; removed: string[] }> {
  return db.transaction(async (tx) => {
    await lockUserData(tx, userId);
    const before = await tx
      .select({ retailers: volantiniPresets.retailers })
      .from(volantiniPresets)
      .where(eq(volantiniPresets.userId, userId));
    await replacePresets(tx, userId, presets);
    const was = new Set(before.flatMap((p) => p.retailers));
    const now = new Set(presets.flatMap((p) => p.retailers));
    return {
      added: [...now].filter((s) => !was.has(s)).sort(),
      removed: [...was].filter((s) => !now.has(s)).sort(),
    };
  });
}

async function replacePresets(tx: Tx, userId: string, presets: Preset[]): Promise<void> {
  await tx.delete(volantiniPresets).where(eq(volantiniPresets.userId, userId));
  if (presets.length === 0) return;
  await tx.insert(volantiniPresets).values(
    presets.map((p) => ({
      userId,
      id: p.id,
      name: p.name,
      retailers: p.retailers,
      products: p.products,
      createdAt: new Date(p.createdAt),
      updatedAt: new Date(p.updatedAt),
    })),
  );
}

// Un solo INSERT … ON CONFLICT: atomico, non serve il lock.
export async function saveSettings(
  db: Executor,
  userId: string,
  s: { activePresetId: string | null; place: Place | null },
): Promise<void> {
  await db
    .insert(volantiniSettings)
    .values({ userId, activePresetId: s.activePresetId, place: s.place })
    .onConflictDoUpdate({
      target: volantiniSettings.userId,
      set: { activePresetId: s.activePresetId, place: s.place },
    });
}

/** Sostituisce categorie e assegnazioni: un solo INSERT … ON CONFLICT, atomico. */
export async function saveCategories(
  db: Executor,
  userId: string,
  c: ProductCategories,
): Promise<void> {
  const values = { list: c.list, byProduct: c.byProduct, updatedAt: new Date() };
  await db
    .insert(volantiniCategories)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: volantiniCategories.userId, set: values });
}

/** Sostituisce tutta la lista, in transazione; la posizione è l'indice. */
export async function saveShoppingList(
  db: Database,
  userId: string,
  items: ShoppingItem[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserData(tx, userId);
    await replaceShoppingList(tx, userId, items);
  });
}

export async function replaceShoppingList(
  tx: Tx,
  userId: string,
  items: ShoppingItem[],
): Promise<void> {
  await tx.delete(volantiniShoppingItems).where(eq(volantiniShoppingItems.userId, userId));
  if (items.length === 0) return;
  await tx.insert(volantiniShoppingItems).values(
    items.map((i, position) => ({
      userId,
      position,
      productName: i.productName,
      productImage: i.productImage,
      price: i.price,
      flyerName: i.flyerName,
      flyerUrl: i.flyerUrl,
      validUntil: i.validUntil,
      retailerSlug: i.retailerSlug ?? null,
      flyerTitle: i.flyerTitle ?? null,
      flyerImage: i.flyerImage ?? null,
      query: i.query ?? null,
      page: i.page ?? null,
      addedAt: new Date(i.addedAt),
      purchased: i.purchased,
      quantity: i.quantity,
    })),
  );
}

/**
 * Nessun preset, nessun prodotto in lista, nessun acquisto, nessuna località salvata.
 * Le query vanno una dopo l'altra: importData la chiama dentro una
 * transazione, cioè su un solo client, dove pg non accetta query sovrapposte.
 */
export async function isEmpty(db: Executor, userId: string): Promise<boolean> {
  const [presets] = await db
    .select({ n: count() })
    .from(volantiniPresets)
    .where(eq(volantiniPresets.userId, userId));
  if ((presets?.n ?? 0) > 0) return false;
  const [items] = await db
    .select({ n: count() })
    .from(volantiniShoppingItems)
    .where(eq(volantiniShoppingItems.userId, userId));
  if ((items?.n ?? 0) > 0) return false;
  const [purchases] = await db
    .select({ n: count() })
    .from(volantiniPurchases)
    .where(eq(volantiniPurchases.userId, userId));
  if ((purchases?.n ?? 0) > 0) return false;
  const [settings] = await db
    .select({ place: volantiniSettings.place })
    .from(volantiniSettings)
    .where(eq(volantiniSettings.userId, userId));
  return !settings?.place;
}

/**
 * Importa i dati di dove-conviene in un Volantini vuoto, tutto in una transazione:
 * col lock dell'utente, si ricontrolla che sia ancora vuoto e poi si scrive.
 */
export async function importData(
  db: Database,
  userId: string,
  data: DoveConvieneData,
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserData(tx, userId);
    if (!(await isEmpty(tx, userId))) throw new NotEmptyError();
    await replacePresets(tx, userId, data.presets);
    await saveSettings(tx, userId, { activePresetId: data.activePresetId, place: data.place });
    await replaceShoppingList(tx, userId, data.shoppingList);
  });
}
