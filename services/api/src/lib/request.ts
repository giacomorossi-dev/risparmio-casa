import { createDb, type Database } from '@rc/db';
import { HTTPException } from 'hono/http-exception';

/** Crea una connessione DB per la richiesta corrente (throw se non configurato). */
export const getDb = (): Database => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new HTTPException(500, { message: 'DB non configurato' });
  return createDb(databaseUrl);
};
