import { getOrCreateLocalUser } from '@rc/db';
import { createMiddleware } from 'hono/factory';

import { getDb } from './request.ts';

/** Le route che lavorano sui dati dell'utente leggono `userId` (`users.id`). */
export type UserContext = {
  Variables: {
    userId: string;
  };
};

/** Nessun login: ogni richiesta è dell'utente locale unico. */
export const localUser = () =>
  createMiddleware<UserContext>(async (c, next) => {
    const user = await getOrCreateLocalUser(getDb());
    c.set('userId', user.id);
    await next();
  });
