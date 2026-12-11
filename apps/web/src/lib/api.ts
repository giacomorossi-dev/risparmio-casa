import { createApiClient } from '@rc/api-client';

// Base URL dell'API locale (services/api, porta API_PORT): VITE_API_URL in .env.
// Esportata per le route fuori dal client tipizzato (la ricerca in streaming).
export const apiBaseUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4101';

/** Client API tipizzato. Niente login: l'API usa sempre l'utente locale. */
export const makeApiClient = () => createApiClient({ baseUrl: apiBaseUrl });

export type { Schemas } from '@rc/api-client';
