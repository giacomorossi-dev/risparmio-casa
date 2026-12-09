import { eq } from 'drizzle-orm';

import type { Database } from './client.ts';
import { type User, users } from './schema.ts';

/**
 * Restituisce l'utente locale per un dato `clerkId`, creandolo (upsert) se è la
 * prima richiesta autenticata di quell'utente. L'email viene risolta in modo
 * pigro (`resolveEmail`) solo quando serve davvero inserire la riga, così le
 * richieste successive non pagano la chiamata a Clerk.
 */
export const getOrCreateUser = async (
  db: Database,
  clerkId: string,
  resolveEmail: () => Promise<string>,
): Promise<User> => {
  const existing = await db.query.users.findFirst({ where: eq(users.clerkId, clerkId) });
  if (existing) return existing;

  const email = await resolveEmail();
  const [row] = await db
    .insert(users)
    .values({ clerkId, email })
    .onConflictDoUpdate({ target: users.clerkId, set: { email } })
    .returning();

  if (!row) throw new Error('Provisioning utente fallito');
  return row;
};
