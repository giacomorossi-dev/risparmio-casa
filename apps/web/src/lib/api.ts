import { createApiClient } from '@rc/api-client';

// Base URL dell'API locale (services/api, porta API_PORT): VITE_API_URL in .env.
const baseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001';

/** Client API tipizzato. Niente login: l'API usa sempre l'utente locale. */
export const makeApiClient = () => createApiClient({ baseUrl });

export type { Schemas } from '@rc/api-client';
