// Database dei test: `risparmiocasa_test`, letto da TEST_DATABASE_URL (senza, i test si saltano).
// Crealo con `bun run db:test`.
import { randomUUID } from 'node:crypto';
import { createDb, type Database, schema } from '@rc/db';
import { describe } from 'vitest';

const readTestDatabaseUrl = (): string | undefined => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return undefined;
  const name = new URL(url).pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) {
    throw new Error(`TEST_DATABASE_URL deve puntare a un database "*_test", trovato "${name}"`);
  }
  return url;
};

export const testDatabaseUrl: string | undefined = readTestDatabaseUrl();

export const describeWithTestDb = describe.skipIf(!testDatabaseUrl);

let db: Database | undefined;

export const testDb = (): Database => {
  if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL non impostato');
  db ??= createDb(testDatabaseUrl);
  return db;
};

export const newTestUser = async (database: Database): Promise<string> => {
  const [user] = await database
    .insert(schema.users)
    .values({ email: `test-${randomUUID()}@test.local` })
    .returning({ id: schema.users.id });
  if (!user) throw new Error('utente di test non creato');
  return user.id;
};

/** Svuota le tabelle comuni (senza utente) di Volantini. */
export const resetCommonTables = async (database: Database): Promise<void> => {
  await database.delete(schema.volantiniRetailers);
  await database.delete(schema.volantiniCatalogState);
  await database.delete(schema.volantiniFlyers);
  await database.delete(schema.volantiniDownloadSettings);
  await database.delete(schema.volantiniAutoScan);
};
