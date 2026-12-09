#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

import { spawnSync } from 'node:child_process';
import { createDb, getOrCreateLocalUser } from '@rc/db';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL non impostato. Crea .env da .env.example.');
  process.exit(1);
}

console.log('→ Eseguo drizzle-kit migrate su', databaseUrl);
const migrate = spawnSync('bun', ['run', 'db:migrate'], {
  stdio: 'inherit',
  cwd: 'packages/db',
  env: { ...process.env },
});
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

console.log('→ Utente locale (idempotente)');
await getOrCreateLocalUser(createDb(databaseUrl));

console.log('✔  Dev bootstrap completato.');
console.log(`   App     → http://localhost:${process.env.WEB_PORT ?? 3000}`);
console.log(`   API     → http://localhost:${process.env.API_PORT ?? 3001}`);
console.log('   MailHog → http://localhost:8025');
