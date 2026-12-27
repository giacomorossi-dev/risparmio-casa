import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import {
  type Database,
  dispensaProductImages,
  dispensaProductOptions,
  dispensaProducts,
  dispensaProductTags,
  dispensaStockMovements,
  dispensaStores,
  dispensaTags,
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
  Option,
  OptionInput,
  Product,
  ProductIdParam,
  ProductInput,
  ProductOptionParam,
  Store,
  StoreInput,
  Tag,
  TagInput,
  toMovement,
  toOption,
  toProduct,
  toStore,
  toTag,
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

/** Verifica che tutti i tag appartengano all'utente, altrimenti 404. */
const assertTagsOwned = async (db: Database, userId: string, tagIds: readonly string[]) => {
  const unique = [...new Set(tagIds)];
  if (unique.length === 0) return;
  const rows = await db
    .select({ id: dispensaTags.id })
    .from(dispensaTags)
    .where(and(inArray(dispensaTags.id, unique), eq(dispensaTags.userId, userId)));
  if (rows.length !== unique.length) throw new HTTPException(404, { message: 'Tag non trovato' });
};

/** Verifica che il negozio, se indicato, appartenga all'utente, altrimenti 404. */
const assertStoreOwned = async (db: Database, userId: string, storeId: string | undefined) => {
  if (!storeId) return;
  const row = await db.query.dispensaStores.findFirst({
    where: and(eq(dispensaStores.id, storeId), eq(dispensaStores.userId, userId)),
  });
  if (!row) throw new HTTPException(404, { message: 'Negozio non trovato' });
};

/**
 * Verifica che l'opzione, se indicata, sia di quel prodotto, altrimenti 404.
 * Il prodotto va già verificato come dell'utente (assertProductOwned).
 */
const assertOptionOfProduct = async (
  db: Database,
  productId: string,
  optionId: string | undefined,
) => {
  if (!optionId) return;
  const row = await db.query.dispensaProductOptions.findFirst({
    where: and(
      eq(dispensaProductOptions.id, optionId),
      eq(dispensaProductOptions.productId, productId),
    ),
  });
  if (!row) throw new HTTPException(404, { message: 'Opzione non trovata' });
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

/** Assembla i prodotti (con tag, opzioni, scorta corrente) per un utente. */
const loadProducts = async (db: Database, userId: string, onlyProductId?: string) => {
  const where = onlyProductId
    ? and(eq(dispensaProducts.userId, userId), eq(dispensaProducts.id, onlyProductId))
    : eq(dispensaProducts.userId, userId);

  // In ordine di nome: senza, una voce appena cambiata finirebbe in fondo (e la sua
  // scheda, spostata, perderebbe il fuoco).
  const products = await db
    .select()
    .from(dispensaProducts)
    .where(where)
    .orderBy(asc(dispensaProducts.name), asc(dispensaProducts.id));
  const ids = products.map((p) => p.id);
  if (ids.length === 0) return [];

  // Delle foto solo quando sono cambiate, mai i byte: l'elenco resta leggero.
  const [options, tagLinks, stockRows, photos] = await Promise.all([
    db.select().from(dispensaProductOptions).where(inArray(dispensaProductOptions.productId, ids)),
    db.select().from(dispensaProductTags).where(inArray(dispensaProductTags.productId, ids)),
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
      tagIds: tagLinks.filter((t) => t.productId === p.id).map((t) => t.tagId),
      options: options.filter((o) => o.productId === p.id).map(toOption),
      currentStock: stockByProduct.get(p.id) ?? 0,
      imageUpdatedAt: photoByProduct.get(p.id) ?? null,
    }),
  );
};

export const dispensaRouter = () => {
  const router = new OpenAPIHono<UserContext>();

  // ─── Tag ─────────────────────────────────────────────────────────────────
  router.openapi(
    createRoute({
      method: 'get',
      path: '/tags',
      summary: 'Lista tag',
      responses: { 200: json(z.array(Tag), 'Tag'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const rows = await db.select().from(dispensaTags).where(eq(dispensaTags.userId, userId));
      return c.json(rows.map(toTag));
    },
  );

  router.openapi(
    createRoute({
      method: 'post',
      path: '/tags',
      summary: 'Crea tag',
      request: body(TagInput),
      responses: { 201: json(Tag, 'Tag creato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const input = c.req.valid('json');
      const [row] = await db
        .insert(dispensaTags)
        .values({ userId, label: input.label, color: input.color })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione tag non riuscita' });
      return c.json(toTag(row), 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/tags/{id}',
      summary: 'Aggiorna tag',
      request: { params: IdParam, ...body(TagInput.partial()) },
      responses: { 200: json(Tag, 'Tag aggiornato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      const input = c.req.valid('json');
      const [row] = await db
        .update(dispensaTags)
        .set(input)
        .where(and(eq(dispensaTags.id, id), eq(dispensaTags.userId, userId)))
        .returning();
      if (!row) throw new HTTPException(404, { message: 'Tag non trovato' });
      return c.json(toTag(row));
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/tags/{id}',
      summary: 'Elimina tag',
      request: { params: IdParam },
      responses: { 204: { description: 'Eliminato' }, ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await db
        .delete(dispensaTags)
        .where(and(eq(dispensaTags.id, id), eq(dispensaTags.userId, userId)));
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
      summary: 'Lista prodotti (con opzioni e scorta corrente)',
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
      if (input.tagIds) await assertTagsOwned(db, userId, input.tagIds);
      const [row] = await db
        .insert(dispensaProducts)
        .values({
          userId,
          name: input.name,
          description: input.description ?? null,
          unit: input.unit,
          tracking: input.tracking ?? 'pieces',
          level: input.level ?? null,
          levelCheckedAt: input.level === undefined ? null : new Date(),
        })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione prodotto non riuscita' });
      if (input.tagIds?.length) {
        await db
          .insert(dispensaProductTags)
          .values(input.tagIds.map((tagId) => ({ productId: row.id, tagId })));
      }
      const [product] = await loadProducts(db, userId, row.id);
      return c.json(product, 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/products/{id}',
      summary: 'Aggiorna prodotto',
      request: { params: IdParam, ...body(ProductInput.partial()) },
      responses: { 200: json(Product, 'Prodotto aggiornato'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await assertProductOwned(db, userId, id);
      const { tagIds, ...fields } = c.req.valid('json');
      if (tagIds) await assertTagsOwned(db, userId, tagIds);
      if (Object.keys(fields).length > 0) {
        const now = new Date();
        await db
          .update(dispensaProducts)
          // Un livello, anche lo stesso di prima, è un controllo: ne segna la data.
          .set({
            ...fields,
            ...(fields.level !== undefined && { levelCheckedAt: now }),
            updatedAt: now,
          })
          .where(and(eq(dispensaProducts.id, id), eq(dispensaProducts.userId, userId)));
      }
      if (tagIds) {
        await db.delete(dispensaProductTags).where(eq(dispensaProductTags.productId, id));
        if (tagIds.length > 0) {
          await db
            .insert(dispensaProductTags)
            .values(tagIds.map((tagId) => ({ productId: id, tagId })));
        }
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

  // ─── Opzioni d'acquisto (nested sotto il prodotto) ─────────────────────────
  router.openapi(
    createRoute({
      method: 'post',
      path: '/products/{productId}/options',
      summary: "Aggiunge un'opzione d'acquisto",
      request: { params: ProductIdParam, ...body(OptionInput) },
      responses: { 201: json(Option, 'Opzione creata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { productId } = c.req.valid('param');
      await assertProductOwned(db, userId, productId);
      const input = c.req.valid('json');
      await assertStoreOwned(db, userId, input.storeId);
      const [row] = await db
        .insert(dispensaProductOptions)
        .values({
          productId,
          brand: input.brand ?? null,
          storeId: input.storeId ?? null,
          packageQty: String(input.packageQty),
          packagePrice: input.packagePrice === undefined ? null : String(input.packagePrice),
          quality: input.quality ?? null,
          note: input.note ?? null,
        })
        .returning();
      if (!row) throw new HTTPException(500, { message: 'Creazione opzione non riuscita' });
      return c.json(toOption(row), 201);
    },
  );

  router.openapi(
    createRoute({
      method: 'patch',
      path: '/products/{productId}/options/{optionId}',
      summary: "Aggiorna un'opzione d'acquisto",
      request: { params: ProductOptionParam, ...body(OptionInput.partial()) },
      responses: { 200: json(Option, 'Opzione aggiornata'), ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { productId, optionId } = c.req.valid('param');
      await assertProductOwned(db, userId, productId);
      const input = c.req.valid('json');
      await assertStoreOwned(db, userId, input.storeId);
      const [row] = await db
        .update(dispensaProductOptions)
        .set({
          ...(input.brand !== undefined && { brand: input.brand }),
          ...(input.storeId !== undefined && { storeId: input.storeId }),
          ...(input.packageQty !== undefined && { packageQty: String(input.packageQty) }),
          ...(input.packagePrice !== undefined && { packagePrice: String(input.packagePrice) }),
          ...(input.quality !== undefined && { quality: input.quality }),
          ...(input.note !== undefined && { note: input.note }),
        })
        .where(
          and(
            eq(dispensaProductOptions.id, optionId),
            eq(dispensaProductOptions.productId, productId),
          ),
        )
        .returning();
      if (!row) throw new HTTPException(404, { message: 'Opzione non trovata' });
      return c.json(toOption(row));
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/products/{productId}/options/{optionId}',
      summary: "Elimina un'opzione d'acquisto",
      request: { params: ProductOptionParam },
      responses: { 204: { description: 'Eliminata' }, ...ErrorResponses },
    }),
    async (c) => {
      const db = getDb();
      const userId = c.get('userId');
      const { productId, optionId } = c.req.valid('param');
      await assertProductOwned(db, userId, productId);
      await db
        .delete(dispensaProductOptions)
        .where(
          and(
            eq(dispensaProductOptions.id, optionId),
            eq(dispensaProductOptions.productId, productId),
          ),
        );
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
      await assertOptionOfProduct(db, productId, input.optionId);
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
            optionId: input.optionId ?? null,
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
