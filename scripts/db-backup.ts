#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */
// Copia del database di DATABASE_URL (in sviluppo, quello con i dati veri) in
// backups/, che resta fuori da git. pg_dump gira dentro il container di
// compose.yml, quindi ha la stessa versione del server.

import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, openSync, rmSync, statSync } from 'node:fs';

/** Nome del database e utente da DATABASE_URL. */
export const targetDatabase = (): { db: string; user: string } => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('DATABASE_URL non impostato. Crea .env da .env.example.');
    process.exit(1);
  }
  const url = new URL(databaseUrl);
  return { db: url.pathname.slice(1), user: decodeURIComponent(url.username) };
};

/** Data e ora locali per il nome del file: 20261211-0930. */
const stamp = (d = new Date()): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
};

/** Scrive backups/<db>-<data>.dump (formato custom di pg_dump) e ne restituisce il percorso. */
export const backup = (): string => {
  const { db, user } = targetDatabase();
  mkdirSync('backups', { recursive: true });
  const file = `backups/${db}-${stamp()}.dump`;
  const out = openSync(file, 'wx');
  const dump = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'postgres', 'pg_dump', '-U', user, '-d', db, '--format=custom'],
    { stdio: ['ignore', out, 'inherit'] },
  );
  closeSync(out);
  if (dump.status !== 0) {
    rmSync(file);
    console.error(`pg_dump non riuscito: Postgres è acceso? (docker compose up -d)`);
    process.exit(dump.status ?? 1);
  }
  console.log(`✔  ${file} (${Math.ceil(statSync(file).size / 1024)} kB)`);
  return file;
};

if (import.meta.main) {
  const file = backup();
  console.log(`   Per ripristinarlo: bun run db:restore ${file}`);
}
