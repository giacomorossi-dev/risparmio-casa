import { clerkServerClient } from '@rc/auth/server';
import { createDb, type Database, getOrCreateUser } from '@rc/db';
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';

/** Crea una connessione DB per la richiesta corrente (throw se non configurato). */
export const getDb = (): Database => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new HTTPException(500, { message: 'DB non configurato' });
  return createDb(databaseUrl);
};

const OFFLINE_STUB_EMAIL = 'offline@dev.local';

/**
 * Risolve l'ID utente locale (`users.id`) a partire dal `clerkId` iniettato da
 * `clerkAuth()`, provisioning incluso. In modalità offline usa un'email stub;
 * online recupera l'email primaria da Clerk solo alla prima creazione.
 */
export const resolveUserId = async (c: Context, db: Database): Promise<string> => {
  const clerkId = c.get('userId') as string;

  const resolveEmail = async (): Promise<string> => {
    if (process.env.OFFLINE_AUTH === '1' || !process.env.CLERK_SECRET_KEY) {
      return OFFLINE_STUB_EMAIL;
    }
    const user = await clerkServerClient().users.getUser(clerkId);
    return user.primaryEmailAddress?.emailAddress ?? `${clerkId}@unknown.local`;
  };

  const user = await getOrCreateUser(db, clerkId, resolveEmail);
  return user.id;
};
