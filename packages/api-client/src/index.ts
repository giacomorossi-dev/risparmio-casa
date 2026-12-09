import createClient from 'openapi-fetch';

import type { components, paths } from './schema.gen.ts';

// I tipi sono generati da `bun run generate` (openapi-typescript su services/api/openapi.json).
export type { components, paths } from './schema.gen.ts';
/** Scorciatoia per gli schemi: `Schemas['DispensaProduct']`, ecc. */
export type Schemas = components['schemas'];

export const createApiClient = ({ baseUrl }: { baseUrl: string }) =>
  createClient<paths>({ baseUrl });

export type ApiClient = ReturnType<typeof createApiClient>;
