import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'vitest/config';

// I test col DB usano solo risparmiocasa_test: TEST_DATABASE_URL dall'ambiente o,
// se manca, dal .env della radice (i test girano da services/api, dove nessuno lo
// carica). Anche DATABASE_URL, che legge getDb(), punta lì: nessun test tocca il DB
// di sviluppo. Senza TEST_DATABASE_URL i test col DB si saltano.
const fromRootEnv = (key: string): string | undefined => {
  try {
    return parseEnv(readFileSync(new URL('../../.env', import.meta.url), 'utf8'))[key];
  } catch {
    return undefined;
  }
};

const testDatabaseUrl = process.env.TEST_DATABASE_URL || fromRootEnv('TEST_DATABASE_URL') || '';

export default defineConfig({
  test: {
    // I test Volantini svuotano tabelle comuni: non possono girare in parallelo.
    fileParallelism: false,
    // Una deprecazione (es. di pg: due query insieme sullo stesso client in una
    // transazione, che pg 9 rifiuterà) fa fallire i test invece di passare in silenzio.
    execArgv: ['--throw-deprecation'],
    env: { TEST_DATABASE_URL: testDatabaseUrl, DATABASE_URL: testDatabaseUrl },
  },
});
