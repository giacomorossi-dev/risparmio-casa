// La foto di un prodotto della Dispensa: una sola, rimpicciolita nel browser e salvata
// nel DB (dispensa_product_images, bytea). Il prodotto porta solo l'indirizzo con la
// versione (photoUrl, in schemas.ts): l'elenco non legge mai i byte, e la foto si tiene in cache.
import { createRoute, type OpenAPIHono, z } from '@hono/zod-openapi';
import { dispensaProductImages, dispensaProducts } from '@rc/db';
import { and, eq } from 'drizzle-orm';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';
import { IdParam } from './schemas.ts';

export const PHOTO_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;
export const MAX_PHOTO_BYTES = 1_048_576;

const binary = z.string().openapi({ type: 'string', format: 'binary' });
const photoContent = Object.fromEntries(PHOTO_TYPES.map((t) => [t, { schema: binary }]));

const isPhotoType = (type: string): type is (typeof PHOTO_TYPES)[number] =>
  (PHOTO_TYPES as readonly string[]).includes(type);

const PATH = '/products/:id/image';

export const photoRoutes = (router: OpenAPIHono<UserContext>): void => {
  // Come le scritture di Volantini: una pagina di un altro sito non cambia le foto.
  router.use(PATH, async (c, next) => {
    if (c.req.method !== 'GET' && c.req.header('sec-fetch-site') === 'cross-site') {
      throw new HTTPException(403, { message: 'Richiesta da un altro sito' });
    }
    await next();
  });
  const limit = bodyLimit({
    maxSize: MAX_PHOTO_BYTES,
    onError: (c) => c.json({ code: 413, message: 'La foto è troppo grande (al più 1 MB)' }, 413),
  });
  router.use(PATH, async (c, next) => (c.req.method === 'PUT' ? limit(c, next) : next()));

  /** Il prodotto è dell'utente, altrimenti 404. */
  const assertOwned = async (userId: string, productId: string) => {
    const row = await getDb().query.dispensaProducts.findFirst({
      columns: { id: true },
      where: and(eq(dispensaProducts.id, productId), eq(dispensaProducts.userId, userId)),
    });
    if (!row) throw new HTTPException(404, { message: 'Prodotto non trovato' });
  };

  router.openapi(
    createRoute({
      method: 'put',
      path: '/products/{id}/image',
      summary: 'Mette o sostituisce la foto del prodotto',
      request: {
        params: IdParam,
        body: { content: photoContent, required: true },
      },
      responses: {
        204: { description: 'Salvata' },
        400: { description: 'Foto vuota' },
        403: { description: 'Richiesta da un altro sito' },
        404: { description: 'Prodotto non trovato' },
        413: { description: 'Foto troppo grande' },
        415: { description: 'Tipo non accettato' },
      },
    }),
    async (c) => {
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await assertOwned(userId, id);
      const type = (c.req.header('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
      if (!isPhotoType(type)) {
        throw new HTTPException(415, { message: "La foto dev'essere WebP, JPEG o PNG" });
      }
      const data = Buffer.from(await c.req.arrayBuffer());
      if (data.length === 0) throw new HTTPException(400, { message: 'La foto è vuota' });
      const now = new Date();
      await getDb()
        .insert(dispensaProductImages)
        .values({ productId: id, userId, contentType: type, data, updatedAt: now })
        .onConflictDoUpdate({
          target: dispensaProductImages.productId,
          set: { contentType: type, data, updatedAt: now },
        });
      return c.body(null, 204);
    },
  );

  router.openapi(
    createRoute({
      method: 'delete',
      path: '/products/{id}/image',
      summary: 'Toglie la foto del prodotto',
      request: { params: IdParam },
      responses: {
        204: { description: 'Tolta (anche se non c’era)' },
        403: { description: 'Richiesta da un altro sito' },
        404: { description: 'Prodotto non trovato' },
      },
    }),
    async (c) => {
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      await assertOwned(userId, id);
      await getDb().delete(dispensaProductImages).where(eq(dispensaProductImages.productId, id));
      return c.body(null, 204);
    },
  );

  router.openapi(
    createRoute({
      method: 'get',
      path: '/products/{id}/image',
      summary: 'La foto del prodotto',
      request: { params: IdParam },
      responses: {
        200: { description: 'La foto', content: photoContent },
        404: { description: 'Foto non trovata' },
      },
    }),
    async (c) => {
      const userId = c.get('userId');
      const { id } = c.req.valid('param');
      const row = await getDb().query.dispensaProductImages.findFirst({
        columns: { contentType: true, data: true },
        where: and(
          eq(dispensaProductImages.productId, id),
          eq(dispensaProductImages.userId, userId),
        ),
      });
      if (!row) throw new HTTPException(404, { message: 'Foto non trovata' });
      return c.body(new Uint8Array(row.data), 200, {
        'content-type': row.contentType,
        'cache-control': 'private, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      });
    },
  );
};
