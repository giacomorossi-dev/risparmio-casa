// Dalla spesa alla dispensa: i collegamenti (prodotto del preset → voce) e il carico
// degli acquisti dopo «Ho fatto la spesa». Le voci a pezzi ricevono un carico sulla
// variante: la somma degli acquisti che ci vanno, in confezioni, per i pezzi di una
// confezione (2 pacchi da 3 = 6 pezzi); quelle a occhio vanno a Tanto (la voce). Tutto in
// una transazione: una voce che non è dell'utente annulla il carico intero.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import {
  type Database,
  dispensaGroups,
  dispensaLinks,
  dispensaProducts,
  dispensaStockIns,
  dispensaStockMovements,
} from '@rc/db';
import { productKey } from '@rc/dc/model';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';
import { Link, StockInInput, StockInResult } from './schemas.ts';

/** Il livello di una voce a occhio appena comprata. */
const FULL = 3;

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Item = z.infer<typeof StockInInput>['items'][number];
/** Per ogni variante scelta, la sua voce, il modo della voce e i pezzi di una confezione. */
type Targets = Map<
  string,
  { groupId: string; tracking: 'pieces' | 'level'; piecesPerPack: number }
>;

/** Voce e modo delle varianti scelte; 404 se una non è dell'utente. */
async function chosenTargets(tx: Tx, userId: string, items: readonly Item[]): Promise<Targets> {
  const chosen = [
    ...new Set(items.flatMap((i) => ('productId' in i.target ? [i.target.productId] : []))),
  ];
  if (chosen.length === 0) return new Map();
  const owned = await tx
    .select({
      id: dispensaProducts.id,
      groupId: dispensaProducts.groupId,
      tracking: dispensaGroups.tracking,
      piecesPerPack: dispensaProducts.piecesPerPack,
    })
    .from(dispensaProducts)
    .innerJoin(dispensaGroups, eq(dispensaGroups.id, dispensaProducts.groupId))
    .where(and(eq(dispensaProducts.userId, userId), inArray(dispensaProducts.id, chosen)));
  if (owned.length !== chosen.length)
    throw new HTTPException(404, { message: 'Voce della dispensa non trovata' });
  return new Map(
    owned.map((p) => [
      p.id,
      { groupId: p.groupId, tracking: p.tracking, piecesPerPack: p.piecesPerPack },
    ]),
  );
}

/**
 * Le voci già in dispensa per nome (senza maiuscole né accenti): la prima per data, con la
 * sua prima variante se ne ha.
 */
async function namesakes(tx: Tx, userId: string) {
  const groups = await tx
    .select({ id: dispensaGroups.id, name: dispensaGroups.name, tracking: dispensaGroups.tracking })
    .from(dispensaGroups)
    .where(eq(dispensaGroups.userId, userId))
    .orderBy(asc(dispensaGroups.createdAt), asc(dispensaGroups.id));
  const variants = await tx
    .select({
      id: dispensaProducts.id,
      groupId: dispensaProducts.groupId,
      piecesPerPack: dispensaProducts.piecesPerPack,
    })
    .from(dispensaProducts)
    .where(eq(dispensaProducts.userId, userId))
    .orderBy(asc(dispensaProducts.createdAt), asc(dispensaProducts.id));
  const byName = new Map<
    string,
    (typeof groups)[number] & { variantId: string | null; piecesPerPack: number }
  >();
  for (const group of groups) {
    if (byName.has(productKey(group.name))) continue;
    const variant = variants.find((v) => v.groupId === group.id);
    byName.set(productKey(group.name), {
      ...group,
      variantId: variant?.id ?? null,
      piecesPerPack: variant?.piecesPerPack ?? 1,
    });
  }
  return byName;
}

/** Una variante nuova (senza marca né confezione) nella voce. */
async function newVariant(tx: Tx, userId: string, groupId: string): Promise<string> {
  const [row] = await tx
    .insert(dispensaProducts)
    .values({ userId, groupId })
    .returning({ id: dispensaProducts.id });
  if (!row) throw new HTTPException(500, { message: 'Variante non creata' });
  return row.id;
}

/**
 * Le voci nuove, a pezzi, con una variante: una per nome, anche se più acquisti ci vanno.
 * Una voce con lo stesso nome c'è già (creata in un'altra scheda, o a mano)? Si usa la sua
 * prima variante, o una nuova se non ne ha. Nome → id della variante.
 */
async function createProducts(
  tx: Tx,
  userId: string,
  items: readonly Item[],
  targets: Targets,
): Promise<Map<string, string>> {
  const created = new Map<string, string>();
  const names = items.flatMap((i) => ('newName' in i.target ? [i.target.newName] : []));
  if (names.length === 0) return created;
  const existing = await namesakes(tx, userId);
  for (const name of names) {
    if (created.has(productKey(name))) continue;
    const same = existing.get(productKey(name));
    if (same) {
      const variantId = same.variantId ?? (await newVariant(tx, userId, same.id));
      created.set(productKey(name), variantId);
      targets.set(variantId, {
        groupId: same.id,
        tracking: same.tracking,
        piecesPerPack: same.variantId ? same.piecesPerPack : 1,
      });
      continue;
    }
    const [group] = await tx
      .insert(dispensaGroups)
      .values({ userId, name, tracking: 'pieces' })
      .returning({ id: dispensaGroups.id });
    if (!group) throw new HTTPException(500, { message: 'Voce non creata' });
    const variantId = await newVariant(tx, userId, group.id);
    created.set(productKey(name), variantId);
    targets.set(variantId, { groupId: group.id, tracking: 'pieces', piecesPerPack: 1 });
  }
  return created;
}

/**
 * A pezzi un carico con la somma sulla variante, a occhio la voce a Tanto (e la data del
 * controllo).
 */
async function load(tx: Tx, userId: string, pieces: Map<string, number>, targets: Targets) {
  const now = new Date();
  for (const [productId, quantity] of pieces) {
    const target = targets.get(productId);
    if (target?.tracking === 'level') {
      await tx
        .update(dispensaGroups)
        .set({ level: FULL, levelCheckedAt: now, updatedAt: now })
        .where(eq(dispensaGroups.id, target.groupId));
    } else {
      await tx
        .insert(dispensaStockMovements)
        .values({ userId, productId, type: 'add', quantity, occurredAt: now });
    }
  }
}

const thisStockIn = (userId: string, id: string) =>
  and(eq(dispensaStockIns.userId, userId), eq(dispensaStockIns.id, id));

/** Il carico intero. Ritorna quante voci sono cambiate; se era già fatto, quante allora. */
async function stockIn(tx: Tx, userId: string, id: string, items: readonly Item[]) {
  const [fresh] = await tx
    .insert(dispensaStockIns)
    .values({ id, userId })
    .onConflictDoNothing()
    .returning({ id: dispensaStockIns.id });
  if (!fresh) {
    const [done] = await tx
      .select({ updated: dispensaStockIns.updated })
      .from(dispensaStockIns)
      .where(thisStockIn(userId, id));
    return done?.updated ?? 0;
  }
  const targets = await chosenTargets(tx, userId, items);
  const created = await createProducts(tx, userId, items, targets);
  const targetOf = (item: Item) =>
    'productId' in item.target
      ? item.target.productId
      : (created.get(productKey(item.target.newName)) ?? '');

  // Gli acquisti sono confezioni: il carico è in pezzi.
  const pieces = new Map<string, number>();
  for (const item of items) {
    const target = targetOf(item);
    const perPack = targets.get(target)?.piecesPerPack ?? 1;
    pieces.set(target, (pieces.get(target) ?? 0) + item.quantity * perPack);
  }
  await load(tx, userId, pieces, targets);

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
  await tx.update(dispensaStockIns).set({ updated: pieces.size }).where(thisStockIn(userId, id));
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
