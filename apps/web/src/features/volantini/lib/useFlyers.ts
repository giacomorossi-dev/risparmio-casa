import type { ApiClient } from '@rc/api-client';
import {
  type DownloadLevel,
  type Flyer,
  type Place,
  type PlaceFlyers,
  placeKey,
} from '@rc/dc/model';
import { useEffect, useRef, useState } from 'react';

import { isBusy } from './flyers.ts';

export interface FlyersState {
  /** null until the first read for this place and retailers arrives. */
  data: PlaceFlyers | null;
  /** False while there is nothing to look for: the preset has no retailer the catalog knows. */
  canScan: boolean;
  scanning: boolean;
  /** The server could not be reached. */
  error: string | null;
  /** The categories the last scan could not read. */
  scanErrors: string[];
  scan(): void;
  download(ids: string[]): void;
  cancel(id: string): void;
  /** "Leggi comunque": a skipped flyer goes back in the queue, to be read in full. */
  readAll(id: string): void;
  resume(): void;
  setLevel(level: DownloadLevel): void;
}

type Request = { place: Place; retailers: Flyer[] };

const UNREADABLE = 'Non riesco a leggere i volantini dal server: è acceso?';
const POLL_MS = 3_000;

/** Resolves with the body of a successful answer; an error status or a network failure rejects. */
const dataOf = async <T>(request: Promise<{ data?: T; response: Response }>): Promise<T> => {
  const { data, response } = await request;
  if (!response.ok || data === undefined) throw new Error(response.statusText);
  return data;
};

const succeeded = async (request: Promise<{ response: Response }>): Promise<void> => {
  const { response } = await request;
  if (!response.ok) throw new Error(response.statusText);
};

/** The request as the typed client takes it: plain objects for the place and the retailers. */
const bodyOf = ({ place, retailers }: Request) => ({
  place: { ...place },
  retailers: retailers.map((r) => ({ ...r })),
});

const keyOf = ({ place, retailers }: Request): string =>
  [placeKey(place), ...retailers.map((r) => `${r.slug ?? ''}|${r.name}`)].join(';');

/**
 * The flyers saved for the preset's place and retailers, and what to do with
 * them. Read when the place or retailers change (once `saved` resolves: the
 * server looks for a new retailer's flyers only after the presets are saved)
 * and after every action; polled every 3 s only while something is queued,
 * downloading, paused or being searched for. Answers that belong to an older
 * request, or are older than another read, are dropped.
 */
export function useFlyers(
  client: ApiClient,
  request: Request | null,
  saved: () => Promise<void> = () => Promise.resolve(),
): FlyersState {
  const [data, setData] = useState<PlaceFlyers | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanErrors, setScanErrors] = useState<string[]>([]);
  // Counts finished reads: the poll schedules its next read after each one.
  const [reads, setReads] = useState(0);

  const key = request ? keyOf(request) : null;
  const latest = useRef({ request, key });
  latest.current = { request, key };
  const sequence = useRef(0);

  /** True while `started` is still the request on screen. */
  const current = (started: string | null) => latest.current.key === started;

  const read = async () => {
    const { request: asked, key: startedKey } = latest.current;
    if (!asked) return;
    const mine = ++sequence.current;
    try {
      const next = await dataOf(client.POST('/api/volantini/flyers', { body: bodyOf(asked) }));
      if (!current(startedKey) || mine !== sequence.current) return;
      setData(next);
      setError(null);
    } catch {
      if (!current(startedKey) || mine !== sequence.current) return;
      setError(UNREADABLE);
    }
    setReads((n) => n + 1);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: another place or retailer set is a new request; read reads the latest one
  useEffect(() => {
    setData(null);
    setError(null);
    setScanErrors([]);
    setScanning(false);
    void saved().then(read);
  }, [client, key]);

  const busy = data !== null && isBusy(data);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `reads` is how a finished read asks for the next poll
  useEffect(() => {
    if (!busy) return;
    const id = setTimeout(() => void read(), POLL_MS);
    return () => clearTimeout(id);
  }, [busy, key, reads]);

  /** Runs an action, then reads again; a failure shows as the server being unreachable. */
  const act = (action: () => Promise<void>) => {
    const started = latest.current.key;
    void action()
      .catch(() => {
        if (current(started)) setError(UNREADABLE);
      })
      .then(() => (current(started) ? read() : undefined));
  };

  const scan = () => {
    const { request: asked, key: startedKey } = latest.current;
    if (!asked || scanning) return;
    setScanning(true);
    dataOf(client.POST('/api/volantini/scan', { body: bodyOf(asked) }))
      .then(({ errors, ...found }) => {
        if (!current(startedKey)) return;
        sequence.current += 1;
        setData(found);
        setScanErrors(errors);
        setError(null);
        setReads((n) => n + 1);
      })
      .catch(() => {
        if (current(startedKey)) setError(UNREADABLE);
      })
      .finally(() => {
        if (current(startedKey)) setScanning(false);
      });
  };

  return {
    data,
    canScan: request !== null,
    scanning,
    error,
    scanErrors,
    scan,
    download: (ids) =>
      act(() => succeeded(client.POST('/api/volantini/flyers/download', { body: { ids } }))),
    cancel: (id) =>
      act(() => succeeded(client.POST('/api/volantini/flyers/cancel', { body: { id } }))),
    readAll: (id) =>
      act(() => succeeded(client.POST('/api/volantini/flyers/read-all', { body: { id } }))),
    resume: () => act(() => succeeded(client.POST('/api/volantini/queue/resume'))),
    setLevel: (level) =>
      act(() => succeeded(client.PUT('/api/volantini/queue/level', { body: { level } }))),
  };
}
