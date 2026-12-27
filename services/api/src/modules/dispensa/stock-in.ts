// Dalla spesa alla dispensa: i collegamenti (prodotto del preset → voce) e il carico
// degli acquisti dopo «Ho fatto la spesa». Le voci a pezzi ricevono un carico (la somma
// degli acquisti che ci vanno), quelle a occhio vanno a Tanto. Tutto in una transazione:
// una voce che non è dell'utente annulla il carico intero.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import {
  type Database,
  dispensaLinks,
  dispensaProducts,
  dispensaStockIns,
  dispensaStockMovements,
} from '@rc/db';
import { productKey } from '@rc/dc/model';
import { and, eq, inArray } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';
import { Link, StockInInput, StockInResult } from './schemas.ts';

/** Il livello di una voce a occhio appena comprata. */
const FULL = 3;

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Item = z.infer<typeof StockInInput>['items'][number];
type Tracking = Map<string, 'pieces' | 'level'>;

/** Il modo delle voci scelte; 404 se una non è dell'utente. */
async function chosenTracking(tx: Tx, userId: string, items: readonly Item[]): Promise<Tracking> {
  const chosen = [
    ...new Set(items.flatMap((i) => ('productId' in i.target ? [i.target.productId] : []))),
  ];
  if (chosen.length === 0) return new Map();
  const owned = await tx
    .select({ id: dispensaProducts.id, tracking: dispensaProducts.tracking })
    .from(dispensaProducts)
    .where(and(eq(dispensaProducts.userId, userId), inArray(dispensaProducts.id, chosen)));
  if (owned.length !== chosen.length)
    throw new HTTPException(404, { message: 'Voce della dispensa non trovata' });
  return new Map(owned.map((p) => [p.id, p.tracking]));
}

/** Le voci nuove, a pezzi: una per nome, anche se più acquisti ci vanno. Nome → id. */
async function createProducts(
  tx: Tx,
  userId: string,
  items: readonly Item[],
  tracking: Tracking,
): Promise<Map<string, string>> {
  const created = new Map<string, string>();
  const names = items.flatMap((i) => ('newName' in i.target ? [i.target.newName] : []));
  for (const name of names) {
    if (created.has(productKey(name))) continue;
    const [row] = await tx
      .insert(dispensaProducts)
      .values({ userId, name, unit: 'Pezzo', tracking: 'pieces' })
      .returning({ id: dispensaProducts.id });
    if (!row) throw new HTTPException(500, { message: 'Voce non creata' });
    created.set(productKey(name), row.id);
    tracking.set(row.id, 'pieces');
  }
  return created;
}

/** A pezzi un carico con la somma, a occhio il livello a Tanto (e la data del controllo). */
async function load(tx: Tx, userId: string, pieces: Map<string, number>, tracking: Tracking) {
  const now = new Date();
  for (const [productId, quantity] of pieces) {
    if (tracking.get(productId) === 'level') {
      await tx
        .update(dispensaProducts)
        .set({ level: FULL, levelCheckedAt: now, updatedAt: now })
        .where(eq(dispensaProducts.id, productId));
    } else {
      await tx
        .insert(dispensaStockMovements)
        .values({ userId, productId, type: 'add', quantity, occurredAt: now });
    }
  }
}

/** Il carico intero; 0 se era già stato fatto. Ritorna quante voci sono cambiate. */
async function stockIn(tx: Tx, userId: string, id: string, items: readonly Item[]) {
  const [fresh] = await tx
    .insert(dispensaStockIns)
    .values({ id, userId })
    .onConflictDoNothing()
    .returning({ id: dispensaStockIns.id });
  if (!fresh) return 0;
  const tracking = await chosenTracking(tx, userId, items);
  const created = await createProducts(tx, userId, items, tracking);
  const targetOf = (item: Item) =>
    'productId' in item.target
      ? item.target.productId
      : (created.get(productKey(item.target.newName)) ?? '');

  const pieces = new Map<string, number>();
  for (const item of items) {
    const target = targetOf(item);
    pieces.set(target, (pieces.get(target) ?? 0) + item.quantity);
  }
  await load(tx, userId, pieces, tracking);

  // I collegamenti restano per le prossime spese; l'ultimo scelto vince.
  for (const item of items) {
    const target = targetOf(item);
    await tx
      .insert(dispensaLinks)
      .values({ userId, productKey: productKey(item.productKey), productId: target })
      .onConflictDoUpdate({
        target: [dispensaLinks.userId, dispensaLinks.productKey],
        set: { productId: target },
      });
  }
  return pieces.size;
}

export function stockInRoutes(router: OpenAPIHono<UserContext>) {
  router.openapi(
    createRoute({
      method: 'get',
      path: '/links',
      summary: 'Collegamenti dai prodotti dei preset alle voci della dispensa',
      responses: {
        200: {
          content: { 'application/json': { schema: z.array(Link) } },
          description: 'Collegamenti',
        },
      },
    }),
    async (c) => {
      const rows = await getDb()
        .select({ productKey: dispensaLinks.productKey, productId: dispensaLinks.productId })
        .from(dispensaLinks)
        .where(eq(dispensaLinks.userId, c.get('userId')));
      return c.json(rows);
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/stock-in',
      summary: 'Mette in dispensa gli acquisti di una spesa e ricorda i collegamenti',
      request: { body: { content: { 'application/json': { schema: StockInInput } } } },
      responses: {
        200: { content: { 'application/json': { schema: StockInResult } }, description: 'Fatto' },
        404: { description: 'Una voce non è dell’utente' },
      },
    }),
    async (c) => {
      const userId = c.get('userId');
      const { id, items } = c.req.valid('json');
      const updated = await getDb().transaction((tx) => stockIn(tx, userId, id, items));
      return c.json({ updated });
    },
  );
}
