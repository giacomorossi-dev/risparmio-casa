#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */
// Ripristina una copia di backups/ nel database di DATABASE_URL, sostituendone il
// contenuto. Prima salva lo stato attuale con un altro backup: si può tornare
// indietro ripristinando quello.

import { spawnSync } from 'node:child_process';
import { existsSync, openSync } from 'node:fs';

import { backup, targetDatabase } from './db-backup.ts';

const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error('Uso: bun run db:restore backups/<file>.dump');
  process.exit(1);
}

const { db, user } = targetDatabase();
console.log(`→ Salvo lo stato attuale di ${db}`);
const before = backup();

console.log(`→ Ripristino ${file} su ${db}`);
const restore = spawnSync(
  'docker',
  [
    'compose',
    'exec',
    '-T',
    'postgres',
    'pg_restore',
    '-U',
    user,
    '-d',
    db,
    '--clean',
    '--if-exists',
    '--no-owner',
    '--single-transaction',
  ],
  { stdio: [openSync(file, 'r'), 'inherit', 'inherit'] },
);
if (restore.status !== 0) {
  console.error(`Ripristino non riuscito: ${db} è rimasto com'era.`);
  process.exit(restore.status ?? 1);
}
console.log(`✔  ${db} ripristinato da ${file}`);
console.log(`   Per tornare a prima: bun run db:restore ${before}`);
