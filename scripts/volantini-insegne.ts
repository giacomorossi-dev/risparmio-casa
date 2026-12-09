#!/usr/bin/env bun
/* biome-ignore-all lint/suspicious/noConsole: dev tool output */

// Carica nel DB l'elenco insegne di dove-conviene (data/retailers.json).
// Uso: bun run volantini:insegne <percorso di retailers.json>

import { readFile } from 'node:fs/promises';
import { createDb } from '@rc/db';
import type { CatalogEntry } from '@rc/dc/server';
import { createCatalogStore } from '../services/api/src/modules/volantini/catalog-store.ts';

const file = process.argv[2];
if (!file) {
  console.error('Uso: bun run volantini:insegne <percorso di retailers.json>');
  process.exit(1);
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL non impostato. Crea .env da .env.example.');
  process.exit(1);
}

const stored = JSON.parse(await readFile(file, 'utf8')) as {
  version: number;
  updatedAt: string;
  retailers: CatalogEntry[];
};
if (stored.version !== 1 || !stored.updatedAt || !Array.isArray(stored.retailers)) {
  console.error('File non riconosciuto: mi aspetto { version: 1, updatedAt, retailers }.');
  process.exit(1);
}

const result = await createCatalogStore(createDb(databaseUrl)).importList(
  stored.retailers,
  stored.updatedAt,
);
if (result === 'older') {
  console.log("Nel DB c'è già un elenco più recente: niente da fare");
} else {
  console.log(`Caricate ${stored.retailers.length} insegne (aggiornate il ${stored.updatedAt})`);
}
process.exit(0);
