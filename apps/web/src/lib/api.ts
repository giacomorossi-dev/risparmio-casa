import { createApiClient } from '@rc/api-client';

// Base URL dell'API. In dev `services/api` gira su :3001 (vedi turbo dev);
// override via VITE_API_URL per staging/prod.
const baseUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3001';

/**
 * Crea un client API tipizzato che inietta il token Clerk (`getToken`) come
 * Bearer su ogni richiesta. In modalità key-less `getToken` torna `null` e le
 * richieste partono senza auth (l'API offline accetta lo stub).
 */
export const makeApiClient = (getToken: () => Promise<string | null | undefined>) =>
  createApiClient({ baseUrl, getToken });

export type { Schemas } from '@rc/api-client';
