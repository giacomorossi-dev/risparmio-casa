#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

import { spawnSync } from 'node:child_process';
import { createDb, getOrCreateLocalUser } from '@rc/db';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL non impostato. Crea .env da .env.example.');
  process.exit(1);
}

/** Lancia un comando mostrandone l'output; si ferma se fallisce. */
const run = (command: string, args: string[], cwd = '.') => {
  const result = spawnSync(command, args, { stdio: 'inherit', cwd, env: { ...process.env } });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

console.log('→ Postgres (docker compose), finché non è pronto');
run('docker', ['compose', 'up', '-d', '--wait', 'postgres']);

console.log('→ Eseguo drizzle-kit migrate su', databaseUrl);
run('bun', ['run', 'db:migrate'], 'packages/db');

console.log('→ Utente locale (idempotente)');
await getOrCreateLocalUser(createDb(databaseUrl));

console.log('→ Database di test');
run('bun', ['run', 'scripts/test-db.ts']);

console.log('→ Ollama e il modello (in .ollama/)');
run('bun', ['run', 'setup'], 'services/ollama');

// Il Chromium della versione di Playwright in uso (già scaricato: non fa nulla).
console.log('→ Browser per gli e2e (Playwright)');
run('bun', ['run', 'e2e:browser'], 'apps/web');

console.log('✔  Dev bootstrap completato.');
console.log(`   App → http://localhost:${process.env.WEB_PORT ?? 4100}`);
console.log(`   API → http://localhost:${process.env.API_PORT ?? 4101}`);
