import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  type Database,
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
  IdParam,
  Movement,
  MovementInput,
  Product,
  ProductIdParam,
  ProductInput,
  Section,
  SectionInput,
  Store,
  StoreInput,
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
const productColumns = ({ packageQty, packagePrice, ...rest }: ProductFields) => ({
  ...rest,
  ...(packageQty !== undefined && { packageQty: numericText(packageQty) }),
  ...(packagePrice !== undefined && { packagePrice: numericText(packagePrice) }),
});

/** Negozio e sezione del prodotto devono essere dell'utente. */
const assertRefsOwned = async (db: Database, userId: string, input: ProductFields) => {
  await assertStoreOwned(db, userId, input.storeId);
  await assertSectionOwned(db, userId, input.sectionId);
};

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

  // In ordine di nome e marca: senza, una voce appena cambiata finirebbe in fondo (e la
  // sua riga, spostata, perderebbe il fuoco).
  const products = await db
    .select()
    .from(dispensaProducts)
    .where(where)
    .orderBy(asc(dispensaProducts.name), asc(dispensaProducts.brand), asc(dispensaProducts.id));
  const ids = products.map((p) => p.id);
  if (ids.length === 0) return [];

  // Delle foto solo quando sono cambiate, mai i byte: l'elenco resta leggero.
  const [stockRows, photos] = await Promise.all([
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
  ]);

  const stockByProduct = new Map(stockRows.map((r) => [r.productId, r.stock]));
  const photoByProduct = new Map(photos.map((r) => [r.productId, r.updatedAt]));

  return products.map((p) =>
    toProduct(p, {
      currentStock: stockByProduct.get(p.id) ?? 0,
      imageUpdatedAt: photoByProduct.get(p.id) ?? null,
    }),
  );
};

export const dispensaRouter = () => {
  const router = new OpenAPIHono<UserContext>();

  // ─── Sezioni ───────────────────────────────────────────────────────────────
  router.openapi(
    createRoute({
      method: 'get',
      path: '/sections',
      summary: 'Lista sezioni',
      responses: { 200: json(z.array(Section), 'Sezioni'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const rows = await db
        .select()
        .from(dispensaSections)
        .where(eq(dispensaSections.userId, userId))
        .orderBy(asc(dispensaSections.name), asc(dispensaSections.id));
      return c.json(rows.map(toSection));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/sections',
      summary: 'Crea sezione',
      request: body(SectionInput),
      responses: { 201: json(Section, 'Sezione creata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const [row] = await db
        .insert(dispensaSections)
        .values({ userId, name: c.req.valid('json').name })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione sezione non riuscita' });
      return c.json(toSection(row), 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/sections/{id}',
      summary: 'Rinomina sezione',
      request: { params: IdParam, ...body(SectionInput) },
      responses: { 200: json(Section, 'Sezione rinominata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      const [row] = await db
        .update(dispensaSections)
        .set({ name: c.req.valid('json').name })
        .where(and(eq(dispensaSections.id, id), eq(dispensaSections.userId, userId)))
        .returning();
      if (!row) throw new HTTPException(404, { message: 'Sezione non trovata' });
      return c.json(toSection(row));
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/sections/{id}',
      summary: 'Elimina sezione (i suoi prodotti restano, senza sezione)',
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
      const [row] = await db
        .insert(dispensaProducts)
        .values({
          ...productColumns(input),
          userId,
          name: input.name,
          levelCheckedAt: input.level === undefined ? null : new Date(),
        })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione prodotto non riuscita' });
      const [product] = await loadProducts(db, userId, row.id);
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
        const now = new Date();
        await db
          .update(dispensaProducts)
          // Un livello, anche lo stesso di prima, è un controllo: ne segna la data.
          .set({
            ...productColumns(fields),
            ...(fields.level !== undefined && { levelCheckedAt: now }),
            updatedAt: now,
          })
          .where(and(eq(dispensaProducts.id, id), eq(dispensaProducts.userId, userId)));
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
