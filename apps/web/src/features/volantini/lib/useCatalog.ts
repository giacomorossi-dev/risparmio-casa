import type { ApiClient } from '@rc/api-client';
import type { CatalogStatus, Retailer } from '@rc/dc/model';
import { useEffect, useMemo, useState } from 'react';

/** The body of a successful answer; an error status or a network failure rejects. */
const dataOf = async <T>(request: Promise<{ data?: T; response: Response }>): Promise<T> => {
  const { data, response } = await request;
  if (!response.ok || data === undefined) throw new Error(response.statusText);
  return data;
};

export interface CatalogState {
  /** null until the first status arrives. */
  status: CatalogStatus | null;
  /** The national retailer list; empty until the first build ends. */
  retailers: Retailer[];
  bySlug: ReadonlyMap<string, Retailer>;
  /** Starts an update, or retries a failed first build. */
  update: () => void;
  /** Why the list couldn't be read from the server, if it couldn't. */
  error: string | null;
  /** Reads status and list again (not a new build). */
  retry: () => void;
}

const UNREADABLE = "Non riesco a leggere l'elenco delle insegne dal server: è acceso?";

/**
 * The local national retailer list and its builds (the first one or an
 * update). Called once, in VolantiniProvider, and passed down.
 */
export function useCatalog(client: ApiClient): CatalogState {
  const [status, setStatus] = useState<CatalogStatus | null>(null);
  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt reads the status again
  useEffect(() => {
    dataOf(client.GET('/api/volantini/retailers/status'))
      .then((s) => {
        setStatus(s);
        setError(null);
      })
      .catch(() => setError(UNREADABLE));
  }, [client, attempt]);

  // Follow a running build.
  const building = status?.building ?? false;
  useEffect(() => {
    if (!building) return;
    const id = setInterval(() => {
      dataOf(client.GET('/api/volantini/retailers/status'))
        .then(setStatus)
        .catch(() => {});
    }, 3_000);
    return () => clearInterval(id);
  }, [client, building]);

  // (Re)load the list whenever a build has produced a new one.
  const updatedAt = status?.updatedAt ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new attempt reads the list again
  useEffect(() => {
    if (!updatedAt) return;
    dataOf(client.GET('/api/volantini/retailers'))
      .then(setRetailers)
      .catch(() => setError(UNREADABLE));
  }, [client, updatedAt, attempt]);

  const bySlug = useMemo(() => new Map(retailers.map((r) => [r.slug, r])), [retailers]);

  const update = () => {
    dataOf(client.POST('/api/volantini/retailers/update'))
      .then(setStatus)
      .catch(() => {});
  };

  const retry = () => {
    setError(null);
    setAttempt((a) => a + 1);
  };

  return { status, retailers, bySlug, update, error, retry };
}
