import createClient from 'openapi-fetch';

import type { components, paths } from './schema.gen.ts';

// I tipi sono generati da `bun run generate` (openapi-typescript su services/api/openapi.json).
export type { components, paths } from './schema.gen.ts';
/** Scorciatoia per gli schemi: `Schemas['DispensaProduct']`, ecc. */
export type Schemas = components['schemas'];

type CreateApiClientArgs = {
  baseUrl: string;
  getToken?: () => Promise<string | null | undefined>;
};

export const createApiClient = ({ baseUrl, getToken }: CreateApiClientArgs) => {
  const client = createClient<paths>({ baseUrl });

  if (getToken) {
    client.use({
      onRequest: async ({ request }) => {
        const token = await getToken();
        if (token) request.headers.set('Authorization', `Bearer ${token}`);
        return request;
      },
    });
  }

  return client;
};

export type ApiClient = ReturnType<typeof createApiClient>;
