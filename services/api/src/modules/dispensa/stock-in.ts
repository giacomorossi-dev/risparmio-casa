// Dalla spesa alla dispensa: i collegamenti (prodotto del preset → marca e confezione) e il
// carico degli acquisti dopo «Ho fatto la spesa». Le marche dei prodotti a pezzi ricevono un
// carico: la somma degli acquisti che ci vanno, ognuno per i pezzi della sua confezione (2
// pacchi da 6 = 12 pezzi; senza confezione, un pezzo); i prodotti a occhio vanno a Tanto.
// Tutto in una transazione: una marca o una confezione che non è dell'utente annulla il
// carico intero.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import {
  type Database,
  dispensaGroups,
  dispensaLinks,
  dispensaPacks,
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
type Store = z.infer<typeof StockInInput>['store'];
/** Per ogni variante scelta, la sua voce e il modo della voce. */
type Targets = Map<string, { groupId: string; tracking: 'pieces' | 'level' }>;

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
    })
    .from(dispensaProducts)
    .innerJoin(dispensaGroups, eq(dispensaGroups.id, dispensaProducts.groupId))
    .where(and(eq(dispensaProducts.userId, userId), inArray(dispensaProducts.id, chosen)));
  if (owned.length !== chosen.length)
    throw new HTTPException(404, { message: 'Voce della dispensa non trovata' });
  return new Map(owned.map((p) => [p.id, { groupId: p.groupId, tracking: p.tracking }]));
}

/** I pezzi delle confezioni scelte; 404 se una non è dell'utente o non è della sua marca. */
async function chosenPacks(tx: Tx, userId: string, items: readonly Item[]) {
  const wanted = new Map<string, string>();
  for (const { target } of items)
    if ('productId' in target && target.packId) wanted.set(target.packId, target.productId);
  if (wanted.size === 0) return new Map<string, number>();
  const owned = await tx
    .select({
      id: dispensaPacks.id,
      productId: dispensaPacks.productId,
      pieces: dispensaPacks.pieces,
    })
    .from(dispensaPacks)
    .where(and(eq(dispensaPacks.userId, userId), inArray(dispensaPacks.id, [...wanted.keys()])));
  const fits = owned.filter((p) => wanted.get(p.id) === p.productId);
  if (fits.length !== wanted.size)
    throw new HTTPException(404, { message: 'Confezione della dispensa non trovata' });
  return new Map(fits.map((p) => [p.id, p.pieces]));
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
    .select({ id: dispensaProducts.id, groupId: dispensaProducts.groupId })
    .from(dispensaProducts)
    .where(eq(dispensaProducts.userId, userId))
    .orderBy(asc(dispensaProducts.createdAt), asc(dispensaProducts.id));
  const byName = new Map<string, (typeof groups)[number] & { variantId: string | null }>();
  for (const group of groups) {
    if (byName.has(productKey(group.name))) continue;
    const variant = variants.find((v) => v.groupId === group.id);
    byName.set(productKey(group.name), { ...group, variantId: variant?.id ?? null });
  }
  return byName;
}

/** Una marca nuova (senza nome né prezzo) nel prodotto, con la sua confezione singola. */
async function newVariant(tx: Tx, userId: string, groupId: string): Promise<string> {
  const [row] = await tx
    .insert(dispensaProducts)
    .values({ userId, groupId })
    .returning({ id: dispensaProducts.id });
  if (!row) throw new HTTPException(500, { message: 'Variante non creata' });
  await tx.insert(dispensaPacks).values({ userId, productId: row.id, pieces: 1 });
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
      targets.set(variantId, { groupId: same.id, tracking: same.tracking });
      continue;
    }
    const [group] = await tx
      .insert(dispensaGroups)
      .values({ userId, name, tracking: 'pieces' })
      .returning({ id: dispensaGroups.id });
    if (!group) throw new HTTPException(500, { message: 'Voce non creata' });
    const variantId = await newVariant(tx, userId, group.id);
    created.set(productKey(name), variantId);
    targets.set(variantId, { groupId: group.id, tracking: 'pieces' });
  }
  return created;
}

/**
 * A pezzi un carico con la somma sulla variante, a occhio la voce a Tanto (e la data del
 * controllo).
 */
async function load(
  tx: Tx,
  userId: string,
  pieces: Map<string, number>,
  targets: Targets,
  store: Store | undefined,
) {
  const now = new Date();
  // L'insegna dello scontrino su ogni carico.
  const where = store ? { storeName: store.name, retailerSlug: store.retailerSlug ?? null } : {};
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
        .values({ userId, productId, type: 'add', quantity, occurredAt: now, ...where });
    }
  }
}

const thisStockIn = (userId: string, id: string) =>
  and(eq(dispensaStockIns.userId, userId), eq(dispensaStockIns.id, id));

/** Il carico intero. Ritorna quante voci sono cambiate; se era già fatto, quante allora. */
async function stockIn(tx: Tx, userId: string, { id, items, store }: z.infer<typeof StockInInput>) {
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
  const packs = await chosenPacks(tx, userId, items);
  const created = await createProducts(tx, userId, items, targets);
  const targetOf = (item: Item) =>
    'productId' in item.target
      ? item.target.productId
      : (created.get(productKey(item.target.newName)) ?? '');

  // Gli acquisti sono confezioni: il carico è in pezzi.
  const packOf = (item: Item) => ('packId' in item.target ? (item.target.packId ?? null) : null);
  const pieces = new Map<string, number>();
  for (const item of items) {
    const target = targetOf(item);
    const pack = packOf(item);
    const perPack = pack ? (packs.get(pack) ?? 1) : 1;
    pieces.set(target, (pieces.get(target) ?? 0) + item.quantity * perPack);
  }
  await load(tx, userId, pieces, targets, store);

  // I collegamenti restano per le prossime spese; l'ultimo scelto vince.
  for (const item of items) {
    const target = targetOf(item);
    await tx
      .insert(dispensaLinks)
      .values({
        userId,
        productKey: productKey(item.productKey),
        productId: target,
        packId: packOf(item),
      })
      .onConflictDoUpdate({
        target: [dispensaLinks.userId, dispensaLinks.productKey],
        set: { productId: target, packId: packOf(item) },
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
        .select({
          productKey: dispensaLinks.productKey,
          productId: dispensaLinks.productId,
          packId: dispensaLinks.packId,
        })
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
      const input = c.req.valid('json');
      const updated = await getDb().transaction((tx) => stockIn(tx, userId, input));
      return c.json({ updated });
    },
  );
}
