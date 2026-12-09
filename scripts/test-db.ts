#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

import { spawnSync } from 'node:child_process';
import { SQL } from 'bun';

const TEST_DB = 'risparmiocasa_test';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL non impostato. Crea .env da .env.example.');
  process.exit(1);
}

const adminUrl = new URL(databaseUrl);
adminUrl.pathname = '/postgres';
const testUrl = new URL(databaseUrl);
testUrl.pathname = `/${TEST_DB}`;

const admin = new SQL(adminUrl.toString());
try {
  const found = await admin`select 1 from pg_database where datname = ${TEST_DB}`;
  if (found.length === 0) {
    console.log(`→ Creo il database ${TEST_DB}`);
    await admin.unsafe(`create database ${TEST_DB}`);
  }
} finally {
  await admin.close();
}

console.log(`→ Eseguo drizzle-kit migrate su ${TEST_DB}`);
const migrate = spawnSync('bun', ['run', 'db:migrate'], {
  stdio: 'inherit',
  cwd: 'packages/db',
  env: { ...process.env, DATABASE_URL: testUrl.toString() },
});
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

console.log('✔  Database di test pronto.');
console.log(`   TEST_DATABASE_URL=${testUrl.toString()}`);
