import { createDb, type Database } from '@rc/db';
import { HTTPException } from 'hono/http-exception';

let cached: { url: string; db: Database } | undefined;

/** Connessione DB condivisa dal processo (throw se non configurato). */
export const getDb = (): Database => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new HTTPException(500, { message: 'DB non configurato' });
  if (cached?.url !== databaseUrl) cached = { url: databaseUrl, db: createDb(databaseUrl) };
  return cached.db;
};
