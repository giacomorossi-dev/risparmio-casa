import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { users } from '@rc/db';
import { eq } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';

const MeResponse = z
  .object({
    id: z.string().uuid(),
    email: z.string().email(),
  })
  .openapi('Me');

export const meRouter = () => {
  const router = new OpenAPIHono<UserContext>();

  router.openapi(
    createRoute({
      method: 'get',
      path: '/',
      summary: 'Utente corrente (in locale: l’utente unico)',
      responses: {
        200: {
          content: { 'application/json': { schema: MeResponse } },
          description: 'Utente',
        },
      },
    }),
    async (c) => {
      const row = await getDb().query.users.findFirst({ where: eq(users.id, c.get('userId')) });
      if (!row) throw new HTTPException(500, { message: 'Utente locale non trovato' });
      return c.json({ id: row.id, email: row.email });
    },
  );

  return router;
};
