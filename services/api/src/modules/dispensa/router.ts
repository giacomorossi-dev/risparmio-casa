import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  type Database,
  dispensaGroups,
  dispensaPacks,
  dispensaProductImages,
  dispensaProducts,
  dispensaSections,
  dispensaStockMovements,
  dispensaStores,
} from '@rc/db';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';
import { photoRoutes } from './photo.ts';
import {
  Group,
  GroupInput,
  IdParam,
  Movement,
  MovementInput,
  type PackInput,
  Product,
  ProductIdParam,
  ProductInput,
  Section,
  SectionInput,
  SectionOrder,
  SectionPatch,
  Store,
  StoreInput,
  toGroup,
  toMovement,
  toProduct,
  toSection,
  toStore,
} from './schemas.ts';
import { stockInRoutes } from './stock-in.ts';

const json = <T extends z.ZodTypeAny>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
});

const body = <T extends z.ZodTypeAny>(schema: T) => ({
  body: { content: { 'application/json': { schema } } },
});

const ErrorResponses = {
  401: { description: 'Non autenticato' },
  404: { description: 'Risorsa non trovata' },
} as const;

/** Verifica che il prodotto appartenga all'utente, altrimenti 404. */
const assertProductOwned = async (db: Database, userId: string, productId: string) => {
  const row = await db.query.dispensaProducts.findFirst({
    where: and(eq(dispensaProducts.id, productId), eq(dispensaProducts.userId, userId)),
  });
  if (!row) throw new HTTPException(404, { message: 'Prodotto non trovato' });
  return row;
};

/** Verifica che la voce appartenga all'utente, altrimenti 404. */
const assertGroupOwned = async (db: Database, userId: string, groupId: string) => {
  const row = await db.query.dispensaGroups.findFirst({
    where: and(eq(dispensaGroups.id, groupId), eq(dispensaGroups.userId, userId)),
  });
  if (!row) throw new HTTPException(404, { message: 'Voce non trovata' });
  return row;
};

/** Verifica che la sezione, se indicata, appartenga all'utente, altrimenti 404. */
const assertSectionOwned = async (
  db: Database,
  userId: string,
  sectionId: string | null | undefined,
) => {
  if (!sectionId) return;
  const row = await db.query.dispensaSections.findFirst({
    where: and(eq(dispensaSections.id, sectionId), eq(dispensaSections.userId, userId)),
  });
  if (!row) throw new HTTPException(404, { message: 'Sezione non trovata' });
};

/** Verifica che il negozio, se indicato, appartenga all'utente, altrimenti 404. */
const assertStoreOwned = async (
  db: Database,
  userId: string,
  storeId: string | null | undefined,
) => {
  if (!storeId) return;
  const row = await db.query.dispensaStores.findFirst({
    where: and(eq(dispensaStores.id, storeId), eq(dispensaStores.userId, userId)),
  });
  if (!row) throw new HTTPException(404, { message: 'Negozio non trovato' });
};

/** La modifica: ogni campo è facoltativo (anche il nome). */
const ProductPatch = ProductInput.partial();
type ProductFields = z.infer<typeof ProductPatch>;

const numericText = (value: number | null) => (value === null ? null : String(value));

/**
 * I campi del prodotto come le colonne: i numeri in testo (numeric). `null` svuota,
 * un campo assente non c'è nemmeno qui, così una modifica lo lascia com'è.
 */
const productColumns = ({ packageQty, packs: _packs, ...rest }: ProductFields) => ({
  ...rest,
  ...(packageQty !== undefined && { packageQty: numericText(packageQty) }),
});

/** La voce del prodotto e i negozi delle sue confezioni devono essere dell'utente. */
const assertRefsOwned = async (db: Database, userId: string, input: ProductFields) => {
  const stores = new Set((input.packs ?? []).flatMap((p) => (p.storeId ? [p.storeId] : [])));
  for (const storeId of stores) await assertStoreOwned(db, userId, storeId);
  if (input.groupId) await assertGroupOwned(db, userId, input.groupId);
};

type PackFields = z.infer<typeof PackInput>;

/**
 * Le confezioni di una marca, tutte: quelle con un id della marca restano (cambiate), le
 * altre si creano, quelle che mancano spariscono (i collegamenti che le ricordavano tornano
 * a un pezzo).
 */
const savePacks = async (
  tx: Tx,
  userId: string,
  productId: string,
  packs: readonly PackFields[],
) => {
  const current = await tx
    .select({ id: dispensaPacks.id })
    .from(dispensaPacks)
    .where(eq(dispensaPacks.productId, productId));
  const known = new Set(current.map((r) => r.id));
  const kept = new Set<string>();
  const now = new Date();
  for (const pack of packs) {
    const values = {
      pieces: pack.pieces,
      price: numericText(pack.price ?? null),
      storeId: pack.storeId ?? null,
    };
    if (pack.id && known.has(pack.id) && !kept.has(pack.id)) {
      kept.add(pack.id);
      await tx
        .update(dispensaPacks)
        .set({ ...values, updatedAt: now })
        .where(eq(dispensaPacks.id, pack.id));
    } else await tx.insert(dispensaPacks).values({ ...values, userId, productId });
  }
  const gone = [...known].filter((id) => !kept.has(id));
  if (gone.length > 0) await tx.delete(dispensaPacks).where(inArray(dispensaPacks.id, gone));
};

/** La modifica di una voce: ogni campo è facoltativo (anche il nome). */
const GroupPatch = GroupInput.partial();
type GroupFields = z.infer<typeof GroupPatch>;

/** I campi della voce come le colonne: le soglie in testo (numeric), `null` le toglie. */
const groupColumns = ({ lowBelow, fullFrom, ...rest }: GroupFields) => ({
  ...rest,
  ...(lowBelow !== undefined && { lowBelow: numericText(lowBelow) }),
  ...(fullFrom !== undefined && { fullFrom: numericText(fullFrom) }),
});

/** La somma dei movimenti: carichi meno scarichi. */
const stockSum = sql<number>`coalesce(sum(case when ${dispensaStockMovements.type} = 'add' then ${dispensaStockMovements.quantity} else -${dispensaStockMovements.quantity} end), 0)`;

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

/** La scorta di una voce adesso. */
const stockOf = async (tx: Tx, productId: string): Promise<number> => {
  const [row] = await tx
    .select({ stock: stockSum.mapWith(Number) })
    .from(dispensaStockMovements)
    .where(eq(dispensaStockMovements.productId, productId));
  return row?.stock ?? 0;
};

/** Assembla i prodotti (con la scorta corrente e la foto) per un utente. */
const loadProducts = async (db: Database, userId: string, onlyProductId?: string) => {
  const where = onlyProductId
    ? and(eq(dispensaProducts.userId, userId), eq(dispensaProducts.id, onlyProductId))
    : eq(dispensaProducts.userId, userId);

  // In ordine di nome (della voce) e marca: senza, una voce appena cambiata finirebbe in
  // fondo (e la sua riga, spostata, perderebbe il fuoco).
  const rows = await db
    .select({
      product: dispensaProducts,
      group: {
        name: dispensaGroups.name,
        sectionId: dispensaGroups.sectionId,
        tracking: dispensaGroups.tracking,
      },
    })
    .from(dispensaProducts)
    .innerJoin(dispensaGroups, eq(dispensaGroups.id, dispensaProducts.groupId))
    .where(where)
    .orderBy(
      asc(dispensaGroups.name),
      asc(dispensaProducts.brand),
      asc(dispensaProducts.variantName),
      asc(dispensaProducts.id),
    );
  const ids = rows.map((r) => r.product.id);
  if (ids.length === 0) return [];

  // Delle foto solo quando sono cambiate, mai i byte: l'elenco resta leggero.
  const [stockRows, photos, packs] = await Promise.all([
    db
      .select({
        productId: dispensaStockMovements.productId,
        stock: stockSum.mapWith(Number),
      })
      .from(dispensaStockMovements)
      .where(inArray(dispensaStockMovements.productId, ids))
      .groupBy(dispensaStockMovements.productId),
    db
      .select({
        productId: dispensaProductImages.productId,
        updatedAt: dispensaProductImages.updatedAt,
      })
      .from(dispensaProductImages)
      .where(inArray(dispensaProductImages.productId, ids)),
    // Dalla più piccola; a pari pezzi la meno cara, poi quella aggiunta prima.
    db
      .select()
      .from(dispensaPacks)
      .where(inArray(dispensaPacks.productId, ids))
      .orderBy(
        asc(dispensaPacks.pieces),
        sql`${dispensaPacks.price} asc nulls last`,
        asc(dispensaPacks.createdAt),
        asc(dispensaPacks.id),
      ),
  ]);

  const stockByProduct = new Map(stockRows.map((r) => [r.productId, r.stock]));
  const photoByProduct = new Map(photos.map((r) => [r.productId, r.updatedAt]));
  const packsByProduct = new Map<string, (typeof packs)[number][]>();
  for (const pack of packs)
    packsByProduct.set(pack.productId, [...(packsByProduct.get(pack.productId) ?? []), pack]);

  return rows.map(({ product, group }) =>
    toProduct(product, group, {
      packs: packsByProduct.get(product.id) ?? [],
      currentStock: stockByProduct.get(product.id) ?? 0,
      imageUpdatedAt: photoByProduct.get(product.id) ?? null,
    }),
  );
};

export const dispensaRouter = () => {
  const router = new OpenAPIHono<UserContext>();

  // ─── Categorie (nel codice «sezioni») ───────────────────────────────────────
  const sectionsOf = (db: Database | Tx, userId: string) =>
    db
      .select()
      .from(dispensaSections)
      .where(eq(dispensaSections.userId, userId))
      .orderBy(
        asc(dispensaSections.position),
        asc(dispensaSections.name),
        asc(dispensaSections.id),
      );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/sections',
      summary: 'Lista categorie, nell’ordine scelto',
      responses: { 200: json(z.array(Section), 'Categorie'), ...ErrorResponses },
    }),
    async (c) => {
      const rows = await sectionsOf(getDb(), c.get('userId'));
      return c.json(rows.map(toSection));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/sections',
      summary: 'Crea categoria (va in fondo)',
      request: body(SectionInput),
      responses: { 201: json(Section, 'Categoria creata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const input = c.req.valid('json');
      const [row] = await db
        .insert(dispensaSections)
        .values({
          userId,
          name: input.name,
          ...(input.icon && { icon: input.icon }),
          ...(input.color && { color: input.color }),
          position: sql`(select coalesce(max(${dispensaSections.position}) + 1, 0) from ${dispensaSections} where ${dispensaSections.userId} = ${userId})`,
        })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione categoria non riuscita' });
      return c.json(toSection(row), 201);
    },
  );

  // Prima di /sections/{id}: «order» non è un id.
  router.openapi(
    createRoute({
      method: 'put',
      path: '/sections/order',
      summary: 'Riordina le categorie (tutte, nel nuovo ordine)',
      request: body(SectionOrder),
      responses: {
        200: json(z.array(Section), 'Categorie nel nuovo ordine'),
        409: { description: 'L’elenco non è quello delle categorie dell’utente' },
        ...ErrorResponses,
      },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { ids } = c.req.valid('json');
      const rows = await db.transaction(async (tx) => {
        const current = await tx
          .select({ id: dispensaSections.id })
          .from(dispensaSections)
          .where(eq(dispensaSections.userId, userId))
          .for('update');
        const known = new Set(current.map((r) => r.id));
        const same =
          ids.length === known.size &&
          new Set(ids).size === ids.length &&
          ids.every((id) => known.has(id));
        if (!same)
          throw new HTTPException(409, { message: 'Le categorie sono cambiate: rileggi l’elenco' });
        for (const [position, id] of ids.entries())
          await tx
            .update(dispensaSections)
            .set({ position })
            .where(and(eq(dispensaSections.id, id), eq(dispensaSections.userId, userId)));
        return sectionsOf(tx, userId);
      });
      return c.json(rows.map(toSection), 200);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/sections/{id}',
      summary: 'Cambia nome, icona o colore di una categoria',
      request: { params: IdParam, ...body(SectionPatch) },
      responses: { 200: json(Section, 'Categoria cambiata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      const { name, icon, color } = c.req.valid('json');
      const [row] = await db
        .update(dispensaSections)
        .set({
          ...(name !== undefined && { name }),
          ...(icon !== undefined && { icon }),
          ...(color !== undefined && { color }),
        })
        .where(and(eq(dispensaSections.id, id), eq(dispensaSections.userId, userId)))
        .returning();
      if (!row) throw new HTTPException(404, { message: 'Categoria non trovata' });
      return c.json(toSection(row));
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/sections/{id}',
      summary: 'Elimina categoria (i suoi prodotti restano, senza categoria)',
      request: { params: IdParam },
      responses: { 204: { description: 'Eliminata' }, ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await db
        .delete(dispensaSections)
        .where(and(eq(dispensaSections.id, id), eq(dispensaSections.userId, userId)));
      return c.body(null, 204);
    },
  );

  // ─── Negozi ────────────────────────────────────────────────────────────────
  router.openapi(
    createRoute({
      method: 'get',
      path: '/stores',
      summary: 'Lista negozi',
      responses: { 200: json(z.array(Store), 'Negozi'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const rows = await db.select().from(dispensaStores).where(eq(dispensaStores.userId, userId));
      return c.json(rows.map(toStore));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/stores',
      summary: 'Crea negozio',
      request: body(StoreInput),
      responses: { 201: json(Store, 'Negozio creato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const input = c.req.valid('json');
      const [row] = await db
        .insert(dispensaStores)
        .values({ userId, name: input.name, address: input.address ?? null })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione negozio non riuscita' });
      return c.json(toStore(row), 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/stores/{id}',
      summary: 'Aggiorna negozio',
      request: { params: IdParam, ...body(StoreInput.partial()) },
      responses: { 200: json(Store, 'Negozio aggiornato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      const [row] = await db
        .update(dispensaStores)
        .set(c.req.valid('json'))
        .where(and(eq(dispensaStores.id, id), eq(dispensaStores.userId, userId)))
        .returning();
      if (!row) throw new HTTPException(404, { message: 'Negozio non trovato' });
      return c.json(toStore(row));
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/stores/{id}',
      summary: 'Elimina negozio',
      request: { params: IdParam },
      responses: { 204: { description: 'Eliminato' }, ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await db
        .delete(dispensaStores)
        .where(and(eq(dispensaStores.id, id), eq(dispensaStores.userId, userId)));
      return c.body(null, 204);
    },
  );

  // ─── Voci ────────────────────────────────────────────────────────────────────
  router.openapi(
    createRoute({
      method: 'get',
      path: '/groups',
      summary: 'Lista voci (in ordine di nome)',
      responses: { 200: json(z.array(Group), 'Voci'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(dispensaGroups)
        .where(eq(dispensaGroups.userId, c.get('userId')))
        .orderBy(asc(dispensaGroups.name), asc(dispensaGroups.id));
      return c.json(rows.map(toGroup));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/groups',
      summary: 'Crea voce',
      request: body(GroupInput),
      responses: { 201: json(Group, 'Voce creata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const input = c.req.valid('json');
      await assertSectionOwned(db, userId, input.sectionId);
      const [row] = await db
        .insert(dispensaGroups)
        .values({
          ...groupColumns(input),
          userId,
          name: input.name,
          levelCheckedAt: input.level === undefined ? null : new Date(),
        })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione voce non riuscita' });
      return c.json(toGroup(row), 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/groups/{id}',
      summary: 'Aggiorna voce',
      request: { params: IdParam, ...body(GroupPatch) },
      responses: { 200: json(Group, 'Voce aggiornata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      const current = await assertGroupOwned(db, userId, id);
      const fields = c.req.valid('json');
      await assertSectionOwned(db, userId, fields.sectionId);
      if (Object.keys(fields).length === 0) return c.json(toGroup(current));
      const now = new Date();
      const [row] = await db
        .update(dispensaGroups)
        // Un livello, anche lo stesso di prima, è un controllo: ne segna la data.
        .set({
          ...groupColumns(fields),
          ...(fields.level !== undefined && { levelCheckedAt: now }),
          updatedAt: now,
        })
        .where(and(eq(dispensaGroups.id, id), eq(dispensaGroups.userId, userId)))
        .returning();
      if (!row) throw new HTTPException(404, { message: 'Voce non trovata' });
      return c.json(toGroup(row));
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/groups/{id}',
      summary: 'Elimina voce, con le sue varianti',
      request: { params: IdParam },
      responses: { 204: { description: 'Eliminata' }, ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await assertGroupOwned(db, userId, id);
      await db
        .delete(dispensaGroups)
        .where(and(eq(dispensaGroups.id, id), eq(dispensaGroups.userId, userId)));
      return c.body(null, 204);
    },
  );

  // ─── Prodotti ────────────────────────────────────────────────────────────────
  router.openapi(
    createRoute({
      method: 'get',
      path: '/products',
      summary: 'Lista prodotti (con scorta corrente e foto)',
      responses: { 200: json(z.array(Product), 'Prodotti'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      return c.json(await loadProducts(db, userId));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/products',
      summary: 'Crea prodotto',
      request: body(ProductInput),
      responses: { 201: json(Product, 'Prodotto creato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const input = c.req.valid('json');
      await assertRefsOwned(db, userId, input);
      const id = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(dispensaProducts)
          .values({ ...productColumns(input), userId, groupId: input.groupId })
          .returning({ id: dispensaProducts.id });
        if (!row) throw new HTTPException(500, { message: 'Creazione prodotto non riuscita' });
        // Senza confezioni, la singola senza prezzo: una marca ne ha sempre almeno una.
        await savePacks(tx, userId, row.id, input.packs ?? [{ pieces: 1 }]);
        return row.id;
      });
      const [product] = await loadProducts(db, userId, id);
      return c.json(product, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/products/{id}',
      summary: 'Aggiorna prodotto',
      request: { params: IdParam, ...body(ProductPatch) },
      responses: { 200: json(Product, 'Prodotto aggiornato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await assertProductOwned(db, userId, id);
      const fields = c.req.valid('json');
      await assertRefsOwned(db, userId, fields);
      if (Object.keys(fields).length > 0) {
        await db.transaction(async (tx) => {
          await tx
            .update(dispensaProducts)
            .set({ ...productColumns(fields), updatedAt: new Date() })
            .where(and(eq(dispensaProducts.id, id), eq(dispensaProducts.userId, userId)));
          if (fields.packs) await savePacks(tx, userId, id, fields.packs);
        });
      }
      const [product] = await loadProducts(db, userId, id);
      return c.json(product);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/products/{id}',
      summary: 'Elimina prodotto',
      request: { params: IdParam },
      responses: { 204: { description: 'Eliminato' }, ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await db
        .delete(dispensaProducts)
        .where(and(eq(dispensaProducts.id, id), eq(dispensaProducts.userId, userId)));
      return c.body(null, 204);
    },
  );

  // ─── Movimenti di scorta ─────────────────────────────────────────────────────
  router.openapi(
    createRoute({
      method: 'get',
      path: '/products/{productId}/movements',
      summary: 'Storico movimenti del prodotto',
      request: { params: ProductIdParam },
      responses: { 200: json(z.array(Movement), 'Movimenti'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { productId } = c.req.valid('param');
      await assertProductOwned(db, userId, productId);
      const rows = await db
        .select()
        .from(dispensaStockMovements)
        .where(eq(dispensaStockMovements.productId, productId));
      return c.json(rows.map(toMovement));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/products/{productId}/movements',
      summary: 'Registra carico/scarico',
      request: { params: ProductIdParam, ...body(MovementInput) },
      responses: {
        201: json(Movement, 'Movimento registrato'),
        ...ErrorResponses,
        409: { description: 'Scarico più grande della scorta' },
      },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { productId } = c.req.valid('param');
      await assertProductOwned(db, userId, productId);
      const input = c.req.valid('json');
      await assertStoreOwned(db, userId, input.storeId);
      const row = await db.transaction(async (tx) => {
        // La voce bloccata: due scarichi insieme non passano tutti e due il controllo.
        await tx
          .select({ id: dispensaProducts.id })
          .from(dispensaProducts)
          .where(eq(dispensaProducts.id, productId))
          .for('update');
        if (input.type === 'remove' && (await stockOf(tx, productId)) < input.quantity)
          throw new HTTPException(409, { message: 'La scorta non basta per questo scarico' });
        const [inserted] = await tx
          .insert(dispensaStockMovements)
          .values({
            userId,
            productId,
            type: input.type,
            quantity: input.quantity,
            occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
            storeId: input.storeId ?? null,
          })
          .returning();
        return inserted;
      });
      if (!row) throw new HTTPException(500, { message: 'Registrazione movimento non riuscita' });
      return c.json(toMovement(row), 201);
    },
  );

  stockInRoutes(router);
  photoRoutes(router);

  return router;
};
