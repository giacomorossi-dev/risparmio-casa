// Gli acquisti dell'utente, nel DB. Si scrivono chiudendo una lista: gli
// acquisti e la lista nuova insieme, in una transazione, così una voce comprata
// non resta in lista e non si perde. Le date sono stringhe YYYY-MM-DD.

import { type Database, schema } from '@rc/db';
import type { NewPurchase, Purchase, PurchasePatch, ShoppingItem } from '@rc/dc/model';
import { and, asc, desc, eq, sql } from 'drizzle-orm';

import { lockUserData, replaceShoppingList } from './user-data.ts';

const { volantiniPurchases } = schema;

type Row = typeof volantiniPurchases.$inferSelect;

const toPurchase = ({ userId: _, recordedAt, ...rest }: Row): Purchase => ({
  ...rest,
  recordedAt: recordedAt.toISOString(),
});

/**
 * Gli acquisti, dal giorno più recente; nello stesso giorno, dall'ultimo
 * registrato; nella stessa chiusura (registrati insieme), per id.
 */
export async function listPurchases(db: Database, userId: string): Promise<Purchase[]> {
  const rows = await db
    .select()
    .from(volantiniPurchases)
    .where(eq(volantiniPurchases.userId, userId))
    .orderBy(
      desc(volantiniPurchases.day),
      desc(volantiniPurchases.recordedAt),
      asc(volantiniPurchases.id),
    );
  return rows.map(toPurchase);
}

/**
 * Chiude una spesa: salva gli acquisti e sostituisce la lista, insieme. Un
 * acquisto con un id già salvato si ignora: rimandare la stessa chiusura
 * (la risposta non era arrivata) non lo duplica.
 */
export async function closeShopping(
  db: Database,
  userId: string,
  purchases: NewPurchase[],
  shoppingList: ShoppingItem[],
): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserData(tx, userId);
    if (purchases.length > 0) {
      await tx
        .insert(volantiniPurchases)
        .values(purchases.map((p) => ({ ...p, userId })))
        // Lo stesso acquisto rimandato (un tentativo la cui risposta si era persa):
        // vale l'ultimo, con quantità, prezzo e giorno magari corretti.
        .onConflictDoUpdate({
          target: [volantiniPurchases.userId, volantiniPurchases.id],
          set: {
            day: sql.raw(`excluded.${volantiniPurchases.day.name}`),
            paidPrice: sql.raw(`excluded.${volantiniPurchases.paidPrice.name}`),
            quantity: sql.raw(`excluded.${volantiniPurchases.quantity.name}`),
          },
        });
    }
    await replaceShoppingList(tx, userId, shoppingList);
  });
}

const byId = (userId: string, id: string) =>
  and(eq(volantiniPurchases.userId, userId), eq(volantiniPurchases.id, id));

/** Corregge giorno, prezzo pagato o quantità; null se l'acquisto non c'è. */
export async function updatePurchase(
  db: Database,
  userId: string,
  id: string,
  patch: PurchasePatch,
): Promise<Purchase | null> {
  const [row] = await db.update(volantiniPurchases).set(patch).where(byId(userId, id)).returning();
  return row ? toPurchase(row) : null;
}

/** Cancella un acquisto; false se non c'era. */
export async function deletePurchase(db: Database, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(volantiniPurchases)
    .where(byId(userId, id))
    .returning({ id: volantiniPurchases.id });
  return rows.length > 0;
}
