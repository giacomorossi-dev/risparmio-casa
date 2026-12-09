import type { Database } from './client.ts';
import { type User, users } from './schema.ts';

/** L'app gira in locale con un solo utente, senza login: è sempre questo. */
export const LOCAL_USER_EMAIL = 'locale@risparmiocasa.local';

/** L'utente locale, creato alla prima richiesta. */
export const getOrCreateLocalUser = async (db: Database): Promise<User> => {
  const [row] = await db
    .insert(users)
    .values({ email: LOCAL_USER_EMAIL })
    .onConflictDoUpdate({ target: users.email, set: { email: LOCAL_USER_EMAIL } })
    .returning();
  if (!row) throw new Error('Utente locale non creato');
  return row;
};
