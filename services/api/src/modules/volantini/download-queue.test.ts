import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { type NewVolantiniFlyer, schema } from '@rc/db';
import type { QueueState } from '@rc/dc/model';
import { HttpError } from '@rc/dc/server';
import { OllamaUnavailable, type PageContext, type ReadProduct } from '@rc/reader';
import { asc, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { describeWithTestDb, resetCommonTables, testDb } from '../../test/db.ts';
import {
  availableMemory,
  createDownloadQueue,
  GB,
  MEMORY_RECHECK,
  READY_RETRY,
  type ReaderDeps,
  wait,
} from './download-queue.ts';
import { createDownloadStore, type DownloadStore } from './download-store.ts';

const { volantiniFlyers, volantiniFlyerProducts, volantiniDownloadSettings } = schema;

const T0 = Date.parse('2026-12-13T10:00:00Z');
const OLLAMA_OFF = 'Ollama non è avviato: lancia `bun run dev`';
const HOLD_REASON = "Coda non ripartita all'avvio (VOLANTINI_JOBS=off): premi Riprendi";

const flyerUrl = (key: string) => `https://dc.test/volantino/${key}`;
const pageUrl = (key: string, page: number) => `https://img.test/${key}/${page}.jpg`;
/** Un uuid fisso, per scegliere l'ordine degli id. */
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** I prodotti che il modello finto legge in una pagina: diversi per volantino e pagina. */
const pageProducts = (key: string, page: number): ReadProduct[] => [
  { name: `${key} pag. ${page} primo`, price: page + 0.99 },
  { name: `${key} pag. ${page} secondo`, price: null },
];

const expectedProducts = (key: string, pages: number[]) =>
  pages.flatMap((page) => pageProducts(key, page).map((p, i) => ({ page, position: i + 1, ...p })));

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
}

const deferred = (): Deferred => {
  let resolve = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

/**
 * dc, visualizzatore, modello e sistema finti. Un volantino è una chiave ("A"):
 * indirizzo su dc, codice della pubblicazione e immagini delle pagine ne derivano.
 */
function fakeReader() {
  const holds = new Map<string, { reached: Deferred; gate: Deferred }>();
  const fake = {
    /** Numero di pagine di ogni volantino nel visualizzatore. */
    pages: new Map<string, number>(),
    metaErrors: new Map<string, Error>(),
    pagesErrors: new Map<string, Error>(),
    /** Volantini la cui pagina di dc non ha il codice della pubblicazione. */
    noPublication: new Set<string>(),
    /** Scadenza letta dalla pagina di dc; senza voce, 2026-12-20. */
    expiresOn: new Map<string, string>(),
    readError: null as Error | null,
    /** GB liberi a ogni controllo; l'ultimo valore resta. */
    memoryGb: [16],
    /** GB del nostro modello già caricato in Ollama (non contati da MemAvailable). */
    loadedGb: 0,
    /** Risposta di ready() a ogni controllo (null = Ollama pronto); l'ultimo valore resta. */
    notReady: [null] as (string | null)[],
    /** Quello che succede, in ordine: "ollama?", "meta A", "pages A", "read A/1", "wait 10000", "unload". */
    log: [] as string[],
    images: [] as string[],
    /** Il contesto di una pagina ("A/2"); senza voce, spesa. */
    contexts: new Map<string, PageContext>(),
    /** stopOnOther ricevuto da ogni lettura, in ordine. */
    stopOnOther: [] as boolean[],
    /** Il segnale ricevuto da ogni lettura. */
    readSignals: [] as AbortSignal[],
    waits: [] as { ms: number; state: QueueState; reads: number }[],
    reads: 0,
    readingNow: 0,
    maxReading: 0,
    unloads: 0,
    /** L'ora della coda (ms): misura le pagine e dice se un volantino è scaduto. */
    clock: T0,
    queueState: (): QueueState => ({ state: 'active' }),
    /** Lavoro da fare dentro wait e unload, prima che finiscano. */
    onWait: null as ((signal: AbortSignal) => Promise<void>) | null,
    onUnload: null as (() => Promise<void>) | null,
    /** Trattiene la lettura di una pagina: `reached` quando inizia, `release()` la lascia finire. */
    hold(key: string, page: number) {
      const h = { reached: deferred(), gate: deferred() };
      holds.set(pageUrl(key, page), h);
      return { reached: h.reached.promise, release: h.gate.resolve };
    },
  };

  const deps: ReaderDeps = {
    async meta(url) {
      const key = url.slice(flyerUrl('').length);
      fake.log.push(`meta ${key}`);
      const error = fake.metaErrors.get(key);
      if (error) throw error;
      return {
        publicationId: fake.noPublication.has(key) ? null : `it_it_${key}`,
        expiresOn: fake.expiresOn.get(key) ?? '2026-12-20',
      };
    },
    async pages(publicationId) {
      const key = publicationId.replace('it_it_', '');
      fake.log.push(`pages ${key}`);
      const error = fake.pagesErrors.get(key);
      if (error) throw error;
      return Array.from({ length: fake.pages.get(key) ?? 0 }, (_, i) => ({
        page: i + 1,
        imageUrl: pageUrl(key, i + 1),
      }));
    },
    async image(url) {
      fake.images.push(url);
      return new TextEncoder().encode(url);
    },
    async fit(image) {
      return image;
    },
    async read(jpeg, signal, { stopOnOther }) {
      fake.readSignals.push(signal);
      fake.stopOnOther.push(stopOnOther);
      const url = new TextDecoder().decode(jpeg);
      const [, key = '', page = ''] = /^https:\/\/img\.test\/(\w+)\/(\d+)\.jpg$/.exec(url) ?? [];
      fake.log.push(`read ${key}/${page}`);
      fake.reads++;
      fake.readingNow++;
      fake.maxReading = Math.max(fake.maxReading, fake.readingNow);
      fake.clock += 20_000;
      try {
        const h = holds.get(url);
        if (h) {
          holds.delete(url);
          h.reached.resolve();
          await h.gate.promise;
        }
        if (fake.readError) throw fake.readError;
        // Come readPage: con ALTRO e stopOnOther la risposta si interrompe senza prodotti.
        const context = fake.contexts.get(`${key}/${page}`) ?? 'groceries';
        if (context === 'none') return { context, products: [] };
        if (context === 'other' && stopOnOther) return { context, products: [] };
        return { context, products: pageProducts(key, Number(page)) };
      } finally {
        fake.readingNow--;
      }
    },
    async availableMemory() {
      const gb = (fake.memoryGb.length > 1 ? fake.memoryGb.shift() : fake.memoryGb[0]) ?? 0;
      return gb * GB;
    },
    async loadedModelBytes() {
      return fake.loadedGb * GB;
    },
    async ready() {
      fake.log.push('ollama?');
      return (fake.notReady.length > 1 ? fake.notReady.shift() : fake.notReady[0]) ?? null;
    },
    async wait(ms, signal) {
      fake.log.push(`wait ${ms}`);
      fake.waits.push({ ms, state: fake.queueState(), reads: fake.reads });
      await fake.onWait?.(signal);
      signal.throwIfAborted();
    },
    async unload() {
      fake.log.push('unload');
      fake.unloads++;
      await fake.onUnload?.();
    },
    now: () => fake.clock,
  };
  return { fake, deps };
}

describeWithTestDb('volantini: coda di scaricamento', () => {
  const db = () => testDb();
  let clock = T0;
  let store: DownloadStore;

  beforeEach(async () => {
    await resetCommonTables(db());
    clock = T0;
    // Ogni scrittura un secondo dopo la precedente: queued_at segue l'ordine delle richieste.
    store = createDownloadStore(db(), () => {
      clock += 1000;
      return new Date(clock);
    });
    // Livello Alto: i test che non parlano di livelli non vedono pause.
    await store.setLevel('high');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const setup = () => {
    const { fake, deps } = fakeReader();
    const queue = createDownloadQueue(store, deps);
    fake.queueState = () => queue.state();
    return { fake, queue };
  };

  const insertFlyer = async (key: string, extra: Partial<NewVolantiniFlyer> = {}) => {
    const [row] = await db()
      .insert(volantiniFlyers)
      .values({
        dcFlyerId: key,
        url: flyerUrl(key),
        retailerName: `Insegna ${key}`,
        imageUrl: `https://img.test/${key}/copertina.jpg`,
        categorySlug: 'iper-e-super',
        ...extra,
      })
      .returning({ id: volantiniFlyers.id });
    if (!row) throw new Error('volantino di prova non inserito');
    return row.id;
  };

  const flyerRow = async (id: string) => {
    const [row] = await db().select().from(volantiniFlyers).where(eq(volantiniFlyers.id, id));
    return row;
  };

  const savedProducts = (id: string) =>
    db()
      .select({
        page: volantiniFlyerProducts.page,
        position: volantiniFlyerProducts.position,
        name: volantiniFlyerProducts.name,
        price: volantiniFlyerProducts.price,
      })
      .from(volantiniFlyerProducts)
      .where(eq(volantiniFlyerProducts.flyerId, id))
      .orderBy(asc(volantiniFlyerProducts.page), asc(volantiniFlyerProducts.position));

  it('scarica pagina per pagina: prodotti con pagina e ordine, poi scaricato', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 3);
    const a = await insertFlyer('A');

    await queue.enqueue([a]);
    await queue.settled();

    const row = await flyerRow(a);
    expect(row).toMatchObject({
      status: 'downloaded',
      error: null,
      pagesTotal: 3,
      pagesRead: 3,
      publicationId: 'it_it_A',
      expiresOn: '2026-12-20',
    });
    expect(row?.downloadedAt).toBeInstanceOf(Date);
    expect(await savedProducts(a)).toEqual(expectedProducts('A', [1, 2, 3]));
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('un volantino alla volta, in ordine di richiesta', async () => {
    const { fake, queue } = setup();
    for (const key of ['A', 'B', 'C']) fake.pages.set(key, 2);
    // Id in ordine inverso a quello delle richieste: l'ordine non viene dall'id.
    const a = await insertFlyer('A', { id: uuid(3) });
    const b = await insertFlyer('B', { id: uuid(2) });
    const c = await insertFlyer('C', { id: uuid(1) });
    const held = fake.hold('A', 1);

    await queue.enqueue([a]);
    await held.reached;
    await queue.enqueue([b]);
    await queue.enqueue([c]);
    held.release();
    await queue.settled();

    expect(fake.log.filter((l) => l.startsWith('meta'))).toEqual(['meta A', 'meta B', 'meta C']);
    expect(fake.maxReading).toBe(1);
    for (const id of [a, b, c]) expect((await flyerRow(id))?.status).toBe('downloaded');
  });

  it("Scarica tutti: si legge nell'ordine dell'elenco", async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    fake.pages.set('B', 1);
    // Id in ordine inverso a quello dell'elenco.
    const a = await insertFlyer('A', { id: uuid(1) });
    const b = await insertFlyer('B', { id: uuid(2) });

    await queue.enqueue([b, a]);
    await queue.settled();

    expect(fake.log.filter((l) => l.startsWith('meta'))).toEqual(['meta B', 'meta A']);
    // queued_at = ora della richiesta + posizione nell'elenco in ms.
    expect((await flyerRow(b))?.queuedAt).toEqual(new Date(T0 + 1000));
    expect((await flyerRow(a))?.queuedAt).toEqual(new Date(T0 + 1001));
  });

  it('Annulla durante la lettura: la pagina si scarta, torna da scaricare con le pagine lette', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 3);
    const a = await insertFlyer('A');
    const held = fake.hold('A', 2);

    await queue.enqueue([a]);
    await held.reached;
    await queue.cancel(a);
    expect(await flyerRow(a)).toMatchObject({ status: 'idle', pagesRead: 1 });
    // La richiesta in corso al modello si interrompe.
    expect(fake.readSignals.at(-1)?.aborted).toBe(true);

    held.release();
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({ status: 'idle', pagesRead: 1, error: null });
    expect(await savedProducts(a)).toEqual(expectedProducts('A', [1]));
    expect(fake.images).toEqual([pageUrl('A', 1), pageUrl('A', 2)]);
    expect(queue.state()).toEqual({ state: 'active' });

    fake.images.length = 0;
    await queue.enqueue([a]);
    await queue.settled();
    expect(fake.images).toEqual([pageUrl('A', 2), pageUrl('A', 3)]);
    expect(await flyerRow(a)).toMatchObject({ status: 'downloaded', pagesRead: 3 });
    expect(await savedProducts(a)).toEqual(expectedProducts('A', [1, 2, 3]));
  });

  it('Annulla durante la pausa di livello: la pausa finisce, non si legge altro', async () => {
    await store.setLevel('medium');
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    const a = await insertFlyer('A');
    const inPause = deferred();
    let pause: Promise<void> | undefined;
    // La pausa finisce solo se il suo segnale si annulla.
    fake.onWait = (signal) => {
      inPause.resolve();
      pause = new Promise<void>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
      return pause;
    };

    await queue.enqueue([a]);
    await inPause.promise;
    await queue.cancel(a);
    await queue.settled();

    await expect(pause).rejects.toMatchObject({ name: 'AbortError' });
    expect(await flyerRow(a)).toMatchObject({ status: 'idle', pagesRead: 1 });
    expect(fake.log.filter((l) => l.startsWith('read'))).toEqual(['read A/1']);
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('Annulla di un volantino in coda: torna da scaricare, non si legge', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    fake.pages.set('B', 2);
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');
    const held = fake.hold('A', 1);

    await queue.enqueue([a]);
    await held.reached;
    await queue.enqueue([b]);
    await queue.cancel(b);
    expect((await flyerRow(b))?.status).toBe('idle');

    held.release();
    await queue.settled();
    expect((await flyerRow(a))?.status).toBe('downloaded');
    expect(await flyerRow(b)).toMatchObject({ status: 'idle', pagesRead: 0, pagesTotal: null });
    expect(fake.log.filter((l) => l.includes('B'))).toEqual([]);
  });

  it('riavvio: un volantino rimasto in scaricamento torna in coda e riparte dalla prima pagina non letta', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 3);
    const a = await insertFlyer('A', {
      status: 'downloading',
      publicationId: 'it_it_A',
      pagesTotal: 3,
      pagesRead: 2,
      queuedAt: new Date(T0),
    });
    await db()
      .insert(volantiniFlyerProducts)
      .values(expectedProducts('A', [1, 2]).map((p) => ({ flyerId: a, ...p })));

    queue.start();
    await queue.settled();

    expect(fake.images).toEqual([pageUrl('A', 3)]);
    expect(fake.log).not.toContain('meta A');
    expect(await flyerRow(a)).toMatchObject({ status: 'downloaded', pagesRead: 3 });
    expect(await savedProducts(a)).toEqual(expectedProducts('A', [1, 2, 3]));
  });

  it("lavori spenti all'avvio: hold rimette in coda il volantino interrotto e ferma la coda; Riprendi lo scarica", async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    const a = await insertFlyer('A', {
      status: 'downloading',
      publicationId: 'it_it_A',
      pagesTotal: 2,
      pagesRead: 1,
      queuedAt: new Date(T0),
    });

    await queue.hold(HOLD_REASON);
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({ status: 'queued', pagesRead: 1 });
    expect(queue.state()).toEqual({ state: 'stopped', reason: HOLD_REASON });
    expect(fake.log).toEqual([]);

    queue.resume();
    await queue.settled();
    expect(fake.images).toEqual([pageUrl('A', 2)]);
    expect(await flyerRow(a)).toMatchObject({ status: 'downloaded', pagesRead: 2 });
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('hold senza volantini in coda: la coda resta attiva', async () => {
    const { fake, queue } = setup();
    await insertFlyer('A');

    await queue.hold(HOLD_REASON);

    expect(queue.state()).toEqual({ state: 'active' });
    expect(fake.log).toEqual([]);
  });

  it('Ollama spento: errore sul volantino, coda ferma, gli altri restano in coda; Riprendi riparte', async () => {
    const { fake, queue } = setup();
    for (const key of ['A', 'B', 'C']) fake.pages.set(key, 2);
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');
    const c = await insertFlyer('C');
    const held = fake.hold('A', 1);

    await queue.enqueue([a]);
    await held.reached;
    await queue.enqueue([b]);
    fake.readError = new OllamaUnavailable(OLLAMA_OFF);
    held.release();
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({ status: 'error', error: OLLAMA_OFF });
    expect((await flyerRow(b))?.status).toBe('queued');
    expect(fake.log).not.toContain('pages B');
    expect(queue.state()).toEqual({ state: 'stopped', reason: OLLAMA_OFF });

    // Riprendi
    fake.readError = null;
    queue.resume();
    await queue.settled();
    expect((await flyerRow(b))?.status).toBe('downloaded');
    expect((await flyerRow(a))?.status).toBe('error');
    expect(queue.state()).toEqual({ state: 'active' });

    // Riprova
    await queue.enqueue([a]);
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({ status: 'downloaded', error: null, pagesRead: 2 });

    // Anche uno Scarica fa ripartire una coda ferma.
    fake.readError = new OllamaUnavailable(OLLAMA_OFF);
    await queue.enqueue([c]);
    await queue.settled();
    expect(queue.state()).toEqual({ state: 'stopped', reason: OLLAMA_OFF });
    fake.readError = null;
    await queue.enqueue([c]);
    await queue.settled();
    expect((await flyerRow(c))?.status).toBe('downloaded');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('Ollama spento: la coda si ferma senza prendere volantini; Riprendi non li tocca finché non risponde', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    const a = await insertFlyer('A');
    fake.notReady = [OLLAMA_OFF];

    // Primo giro del processo: Ollama può essere in avvio, lo si aspetta 30 s.
    await queue.enqueue([a]);
    await queue.settled();
    expect(fake.waits.map((w) => w.ms)).toEqual(Array(15).fill(READY_RETRY));
    expect(queue.state()).toEqual({ state: 'stopped', reason: OLLAMA_OFF });
    expect(await flyerRow(a)).toMatchObject({ status: 'queued', error: null });

    // Riprendi con Ollama ancora spento: subito ferma, il volantino resta in coda.
    queue.resume();
    await queue.settled();
    expect(fake.waits).toHaveLength(15);
    expect(queue.state()).toEqual({ state: 'stopped', reason: OLLAMA_OFF });
    expect(await flyerRow(a)).toMatchObject({ status: 'queued', error: null });
    expect(fake.log.filter((l) => l !== 'ollama?' && !l.startsWith('wait'))).toEqual([]);

    // Anche Scarica.
    await queue.enqueue([a]);
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({ status: 'queued', error: null });

    fake.notReady = [null];
    queue.resume();
    await queue.settled();
    expect((await flyerRow(a))?.status).toBe('downloaded');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it("all'avvio Ollama che parte dopo qualche secondo: la coda lo aspetta e scarica", async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    const a = await insertFlyer('A', { status: 'queued', queuedAt: new Date(T0) });
    fake.notReady = [OLLAMA_OFF, OLLAMA_OFF, null];

    queue.start();
    await queue.settled();

    expect(fake.log.slice(0, 6)).toEqual([
      'ollama?',
      `wait ${READY_RETRY}`,
      'ollama?',
      `wait ${READY_RETRY}`,
      'ollama?',
      'meta A',
    ]);
    expect((await flyerRow(a))?.status).toBe('downloaded');
  });

  it('a coda vuota non si chiede niente a Ollama', async () => {
    const { fake, queue } = setup();
    fake.notReady = [OLLAMA_OFF];

    queue.start();
    await queue.settled();

    expect(fake.log).toEqual([]);
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('un errore del singolo volantino non ferma la coda', async () => {
    const { fake, queue } = setup();
    for (const key of ['A', 'B', 'C', 'D', 'E']) fake.pages.set(key, 2);
    const viewerA = new HttpError('https://viewer.test/it_it_A', 500);
    const viewerD = new HttpError('https://viewer.test/it_it_D', 404);
    fake.pagesErrors.set('A', viewerA);
    fake.metaErrors.set('B', new HttpError(flyerUrl('B'), 404));
    fake.noPublication.add('C');
    // Un 404 del visualizzatore non vuol dire che il volantino non è più su dc.
    fake.pagesErrors.set('D', viewerD);
    const ids = await Promise.all(['A', 'B', 'C', 'D', 'E'].map((key) => insertFlyer(key)));
    const [a = '', b = '', c = '', d = '', e = ''] = ids;

    await queue.enqueue(ids);
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({ status: 'error', error: viewerA.message });
    expect(await flyerRow(b)).toMatchObject({
      status: 'error',
      error: 'Il volantino non è più su dc',
    });
    expect(await flyerRow(c)).toMatchObject({
      status: 'error',
      error: 'Codice della pubblicazione non trovato nella pagina di dc',
    });
    expect(await flyerRow(d)).toMatchObject({ status: 'error', error: viewerD.message });
    expect((await flyerRow(e))?.status).toBe('downloaded');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('nessuna pagina dal visualizzatore → errore', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 0);
    const a = await insertFlyer('A');

    await queue.enqueue([a]);
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({
      status: 'error',
      error: 'Il visualizzatore non ha pagine per questo volantino',
      pagesRead: 0,
    });
    expect(fake.reads).toBe(0);
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('memoria sotto 8 GB: in pausa senza leggere, poi riprende da sola', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    fake.memoryGb = [5.5, 9];
    const a = await insertFlyer('A');

    await queue.enqueue([a]);
    await queue.settled();

    expect(fake.waits).toEqual([
      {
        ms: MEMORY_RECHECK,
        state: { state: 'paused', availableGb: 5, neededGb: 8 },
        reads: 0,
      },
    ]);
    expect(fake.reads).toBe(1);
    expect((await flyerRow(a))?.status).toBe('downloaded');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('la memoria del modello già caricato conta come libera: 6 GB caricati + 3 liberi bastano a Medio', async () => {
    await store.setLevel('medium');
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    fake.memoryGb = [3];
    fake.loadedGb = 6;
    const a = await insertFlyer('A');
    // Una pausa durerebbe per sempre: si annulla, così il test fallisce senza restare appeso.
    fake.onWait = () => queue.cancel(a);

    await queue.enqueue([a]);
    await queue.settled();

    expect(fake.waits).toEqual([]);
    expect((await flyerRow(a))?.status).toBe('downloaded');
  });

  it('senza modello caricato 3 GB liberi a Medio non bastano: pausa con 3 GB', async () => {
    await store.setLevel('medium');
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    fake.memoryGb = [3, 9];
    const a = await insertFlyer('A');

    await queue.enqueue([a]);
    await queue.settled();

    expect(fake.waits).toEqual([
      { ms: MEMORY_RECHECK, state: { state: 'paused', availableGb: 3, neededGb: 8 }, reads: 0 },
    ]);
    expect((await flyerRow(a))?.status).toBe('downloaded');
  });

  it('Annulla durante la pausa per la memoria: la coda non resta in pausa', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    fake.memoryGb = [5];
    const a = await insertFlyer('A');
    fake.onWait = () => queue.cancel(a);

    await queue.enqueue([a]);
    await queue.settled();

    expect(fake.waits).toHaveLength(1);
    expect(fake.reads).toBe(0);
    expect((await flyerRow(a))?.status).toBe('idle');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('un livello cambiato durante la pausa per la memoria vale al controllo successivo', async () => {
    await store.setLevel('low');
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    // 10 GB per sempre: a Basso (12) non basta, a Medio (8) sì.
    fake.memoryGb = [10];
    const a = await insertFlyer('A');
    fake.onWait = async () => {
      // Se il livello nuovo non valesse, la pausa durerebbe per sempre: al secondo
      // controllo si annulla, così il test fallisce senza restare appeso.
      if (fake.waits.length > 1) await queue.cancel(a);
      else await store.setLevel('medium');
    };

    await queue.enqueue([a]);
    await queue.settled();

    expect(fake.waits).toEqual([
      { ms: MEMORY_RECHECK, state: { state: 'paused', availableGb: 10, neededGb: 12 }, reads: 0 },
    ]);
    expect(fake.reads).toBe(1);
    expect((await flyerRow(a))?.status).toBe('downloaded');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('un volantino scaduto non entra in coda', async () => {
    const { fake, queue } = setup();
    fake.pages.set('B', 1);
    const a = await insertFlyer('A', { expiresOn: '2026-12-12' });
    // Il giorno della scadenza vale ancora.
    const b = await insertFlyer('B', { expiresOn: '2026-12-13' });

    await queue.enqueue([a, b]);
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({ status: 'idle', queuedAt: null });
    expect(fake.log).not.toContain('meta A');
    expect((await flyerRow(b))?.status).toBe('downloaded');
  });

  it('una scadenza scoperta allo scaricamento: torna da scaricare, senza errore, e la coda passa al successivo', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    fake.pages.set('B', 1);
    // Il giorno prima di T0 (ora italiana).
    fake.expiresOn.set('A', '2026-12-12');
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');

    await queue.enqueue([a, b]);
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({
      status: 'idle',
      error: null,
      expiresOn: '2026-12-12',
      pagesRead: 0,
    });
    expect(fake.log).not.toContain('pages A');
    expect(fake.images).toEqual([pageUrl('B', 1)]);
    expect((await flyerRow(b))?.status).toBe('downloaded');
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('un volantino in coda scaduto nel frattempo non si scarica: torna da scaricare', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    const a = await insertFlyer('A', {
      status: 'queued',
      queuedAt: new Date(T0),
      publicationId: 'it_it_A',
      expiresOn: '2026-12-12',
    });

    queue.start();
    await queue.settled();

    expect(await flyerRow(a)).toMatchObject({ status: 'idle', error: null });
    expect(fake.log.filter((l) => l !== 'ollama?')).toEqual([]);
    expect(fake.images).toEqual([]);
  });

  it('un volantino cancellato durante la lettura: la coda passa al successivo', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    fake.pages.set('B', 1);
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');
    const held = fake.hold('A', 1);

    await queue.enqueue([a]);
    await held.reached;
    await queue.enqueue([b]);
    await db().delete(volantiniFlyers).where(eq(volantiniFlyers.id, a));
    held.release();
    await queue.settled();

    expect((await flyerRow(b))?.status).toBe('downloaded');
    expect(await flyerRow(a)).toBeUndefined();
    expect(await savedProducts(a)).toEqual([]);
    expect(fake.images).not.toContain(pageUrl('A', 2));
    expect(error).not.toHaveBeenCalled();
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('un errore del DB ferma il giro; il giro dopo rimette in coda il volantino rimasto in lettura', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { fake, deps } = fakeReader();
    // Il DB non risponde una volta, proprio mentre si segna l'errore di A.
    let down = true;
    const flaky: DownloadStore = {
      ...store,
      async fail(id, message) {
        if (down) {
          down = false;
          throw new Error('DB non raggiungibile');
        }
        await store.fail(id, message);
      },
    };
    const queue = createDownloadQueue(flaky, deps);
    fake.pages.set('A', 1);
    fake.pages.set('B', 1);
    fake.pagesErrors.set('A', new HttpError('https://viewer.test/it_it_A', 500));
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');

    await queue.enqueue([a]);
    await queue.settled();
    expect(error).toHaveBeenCalledOnce();
    expect((await flyerRow(a))?.status).toBe('downloading');

    fake.pagesErrors.clear();
    await queue.enqueue([b]);
    await queue.settled();
    expect((await flyerRow(a))?.status).toBe('downloaded');
    expect((await flyerRow(b))?.status).toBe('downloaded');
  });

  it('Medio: prima di ogni pagina successiva riposa metà della precedente, anche fra volantini', async () => {
    await store.setLevel('medium');
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    fake.pages.set('B', 1);
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');
    const held = fake.hold('A', 1);

    await queue.enqueue([a]);
    await held.reached;
    await queue.enqueue([b]);
    held.release();
    await queue.settled();

    expect(fake.log.filter((l) => l.startsWith('read') || l.startsWith('wait'))).toEqual([
      'read A/1',
      'wait 10000',
      'read A/2',
      'wait 10000',
      'read B/1',
    ]);
  });

  it('Basso: riposa quanto la pagina e chiede 12 GB liberi', async () => {
    await store.setLevel('low');
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    fake.memoryGb = [10, 16];
    const a = await insertFlyer('A');

    await queue.enqueue([a]);
    await queue.settled();

    expect(fake.log.filter((l) => l.startsWith('read') || l.startsWith('wait'))).toEqual([
      `wait ${MEMORY_RECHECK}`,
      'read A/1',
      'wait 20000',
      'read A/2',
    ]);
    expect(fake.waits[0]?.state).toEqual({ state: 'paused', availableGb: 10, neededGb: 12 });
    expect(queue.state()).toEqual({ state: 'active' });
  });

  it('Basso: a coda vuota libera il modello; Medio e Alto no', async () => {
    // Un giro che non ha preso nessun volantino non ha niente da liberare.
    await store.setLevel('low');
    const idle = setup();
    idle.queue.start();
    await idle.queue.settled();
    expect(idle.fake.unloads).toBe(0);

    const unloads: Record<string, number> = {};
    for (const level of ['low', 'medium', 'high'] as const) {
      await store.setLevel(level);
      const { fake, queue } = setup();
      fake.pages.set(level, 1);
      const id = await insertFlyer(level);
      await queue.enqueue([id]);
      await queue.settled();
      expect(fake.log.at(-1)).toBe(level === 'low' ? 'unload' : `read ${level}/1`);
      unloads[level] = fake.unloads;
    }
    expect(unloads).toEqual({ low: 1, medium: 0, high: 0 });
  });

  it('uno Scarica arrivato mentre il giro finisce non resta in coda', async () => {
    await store.setLevel('low');
    const { fake, queue } = setup();
    fake.pages.set('A', 1);
    fake.pages.set('B', 1);
    const a = await insertFlyer('A');
    const b = await insertFlyer('B');
    // Il giro di A ha già visto la coda vuota e sta liberando il modello.
    fake.onUnload = async () => {
      fake.onUnload = null;
      await queue.enqueue([b]);
    };

    await queue.enqueue([a]);
    await queue.settled();

    expect((await flyerRow(a))?.status).toBe('downloaded');
    expect((await flyerRow(b))?.status).toBe('downloaded');
    expect(fake.unloads).toBe(2);
  });

  it('il livello cambiato vale dalla pagina successiva', async () => {
    await store.setLevel('medium');
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    const a = await insertFlyer('A');
    const held = fake.hold('A', 1);

    await queue.enqueue([a]);
    await held.reached;
    await queue.setLevel('high');
    held.release();
    await queue.settled();

    expect(fake.waits).toEqual([]);
    expect(await queue.level()).toBe('high');
    expect((await flyerRow(a))?.status).toBe('downloaded');
  });
});

describeWithTestDb('volantini: solo i volantini della spesa', () => {
  const db = () => testDb();
  let clock = T0;
  let store: DownloadStore;

  beforeEach(async () => {
    await resetCommonTables(db());
    clock = T0;
    store = createDownloadStore(db(), () => {
      clock += 1000;
      return new Date(clock);
    });
    await store.setLevel('high');
  });

  const setup = () => {
    const { fake, deps } = fakeReader();
    const queue = createDownloadQueue(store, deps);
    fake.queueState = () => queue.state();
    return { fake, queue };
  };

  const insertFlyer = async (key: string, extra: Partial<NewVolantiniFlyer> = {}) => {
    const [row] = await db()
      .insert(volantiniFlyers)
      .values({
        dcFlyerId: key,
        url: flyerUrl(key),
        retailerName: `Insegna ${key}`,
        imageUrl: `https://img.test/${key}/copertina.jpg`,
        categorySlug: 'iper-e-super',
        ...extra,
      })
      .returning({ id: volantiniFlyers.id });
    if (!row) throw new Error('volantino di prova non inserito');
    return row.id;
  };

  const flyerRow = async (id: string) => {
    const [row] = await db().select().from(volantiniFlyers).where(eq(volantiniFlyers.id, id));
    return row;
  };

  const savedPages = async (id: string) => [
    ...new Set(
      (
        await db()
          .select({ page: volantiniFlyerProducts.page })
          .from(volantiniFlyerProducts)
          .where(eq(volantiniFlyerProducts.flyerId, id))
          .orderBy(asc(volantiniFlyerProducts.page))
      ).map((r) => r.page),
    ),
  ];

  /** Saltato da pag. 2 in una lettura di prima: letti 3 di 4 pagine, prodotti della 1. */
  const insertSkipped = async (key: string, extra: Partial<NewVolantiniFlyer> = {}) => {
    const id = await insertFlyer(key, {
      status: 'downloaded',
      publicationId: `it_it_${key}`,
      expiresOn: '2026-12-20',
      pagesTotal: 4,
      pagesRead: 3,
      skippedFromPage: 2,
      ...extra,
    });
    await db()
      .insert(volantiniFlyerProducts)
      .values(expectedProducts(key, [1]).map((p) => ({ flyerId: id, ...p })));
    return id;
  };

  it('il fake read riceve stopOnOther true quando la spunta è accesa', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 2);
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(fake.stopOnOther).toEqual([true, true]);
    expect(await queue.onlyGroceries()).toBe(true);
  });

  it('spesa, altro, spesa: la pagina altro si salta senza prodotti e si prosegue', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 3);
    fake.contexts.set('A/2', 'other');
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 3,
      skippedFromPage: null,
    });
    expect(await savedPages(a)).toEqual([1, 3]);
  });

  it('due pagine altro di fila prima di ogni pagina di spesa: volantino saltato dalla prima delle due, niente finish', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 5);
    fake.contexts.set('A/1', 'none');
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 3,
      skippedFromPage: 2,
      readAll: false,
    });
    expect(fake.log).not.toContain('read A/4');
    expect(await savedPages(a)).toEqual([]);
  });

  it('dopo una pagina di spesa il volantino non si salta più: le pagine altro di fila si salvano senza prodotti fino in fondo', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 5);
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    fake.contexts.set('A/5', 'other');
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(fake.stopOnOther).toEqual([true, true, true, true, true]);
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 5,
      skippedFromPage: null,
    });
    expect(await savedPages(a)).toEqual([1, 4]);
  });

  it('ripresa dopo un riavvio con prodotti già salvati: il volantino non si salta più', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 4);
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    const a = await insertFlyer('A', {
      status: 'downloading',
      pagesRead: 1,
      queuedAt: new Date(T0),
    });
    await db()
      .insert(volantiniFlyerProducts)
      .values(expectedProducts('A', [1]).map((p) => ({ flyerId: a, ...p })));
    queue.start();
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 4,
      skippedFromPage: null,
    });
  });

  it('ripresa dopo un riavvio senza prodotti salvati: due pagine altro di fila saltano ancora', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 5);
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    const a = await insertFlyer('A', {
      status: 'downloading',
      pagesRead: 1,
      queuedAt: new Date(T0),
    });
    queue.start();
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 3,
      skippedFromPage: 2,
    });
  });

  it('una pagina nessuno in mezzo non interrompe la serie: altro, nessuno, altro → saltato dalla prima', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 5);
    fake.contexts.set('A/1', 'other');
    fake.contexts.set('A/2', 'none');
    fake.contexts.set('A/3', 'other');
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 3,
      skippedFromPage: 1,
    });
  });

  it('le ultime due pagine altro: nessun resto da saltare, finisce scaricato normale', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 3);
    fake.contexts.set('A/1', 'none');
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 3,
      skippedFromPage: null,
    });
    expect(await savedPages(a)).toEqual([]);
  });

  it('spunta spenta: le pagine altro si leggono tutte, stopOnOther false', async () => {
    await store.setOnlyGroceries(false);
    const { fake, queue } = setup();
    fake.pages.set('A', 3);
    for (const page of [1, 2, 3]) fake.contexts.set(`A/${page}`, 'other');
    const a = await insertFlyer('A');
    await queue.enqueue([a]);
    await queue.settled();
    expect(fake.stopOnOther).toEqual([false, false, false]);
    expect(await flyerRow(a)).toMatchObject({ status: 'downloaded', skippedFromPage: null });
    expect(await savedPages(a)).toEqual([1, 2, 3]);
  });

  it('spunta spenta a metà: dalla pagina dopo si legge tutto e la serie si azzera', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 4);
    for (const page of [1, 2, 3]) fake.contexts.set(`A/${page}`, 'other');
    const a = await insertFlyer('A');
    const first = fake.hold('A', 1);
    const second = fake.hold('A', 2);

    await queue.enqueue([a]);
    await first.reached;
    await queue.setOnlyGroceries(false);
    first.release();
    await second.reached;
    await queue.setOnlyGroceries(true);
    second.release();
    await queue.settled();

    // Pag. 1 altro (serie 1), pag. 2 letta tutta (serie azzerata), pag. 3 altro (serie 1), pag. 4 spesa.
    expect(fake.stopOnOther).toEqual([true, false, true, true]);
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 4,
      skippedFromPage: null,
    });
    expect(await savedPages(a)).toEqual([2, 4]);
  });

  it('Leggi comunque: si rilegge dalla pagina 1 senza controllo e finisce scaricato normale', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 4);
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    const a = await insertSkipped('A');
    await queue.readAll(a);
    await queue.settled();
    expect(fake.images).toEqual([1, 2, 3, 4].map((page) => pageUrl('A', page)));
    expect(fake.stopOnOther).toEqual([false, false, false, false]);
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 4,
      skippedFromPage: null,
      readAll: false,
    });
    expect(await savedPages(a)).toEqual([1, 2, 3, 4]);
  });

  it('Annulla durante Leggi comunque: torna saltato, non da scaricare', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 4);
    const a = await insertSkipped('A');
    const held = fake.hold('A', 2);
    await queue.readAll(a);
    await held.reached;
    await queue.cancel(a);
    held.release();
    await queue.settled();
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      skippedFromPage: 2,
      readAll: false,
    });
    expect(await savedPages(a)).toEqual([1]);
  });

  it('riavvio durante Leggi comunque: riparte senza controllo', async () => {
    const { fake, queue } = setup();
    fake.pages.set('A', 4);
    fake.contexts.set('A/2', 'other');
    fake.contexts.set('A/3', 'other');
    const a = await insertSkipped('A', {
      status: 'downloading',
      readAll: true,
      pagesRead: 1,
      queuedAt: new Date(T0),
    });
    queue.start();
    await queue.settled();
    expect(fake.stopOnOther).toEqual([false, false, false]);
    expect(await flyerRow(a)).toMatchObject({
      status: 'downloaded',
      pagesRead: 4,
      skippedFromPage: null,
      readAll: false,
    });
  });
});

describeWithTestDb('volantini: livello della coda', () => {
  const db = () => testDb();

  beforeEach(async () => {
    await resetCommonTables(db());
  });

  it('livello salvato: senza riga è medio; setLevel lo cambia', async () => {
    const store = createDownloadStore(db());
    expect(await store.level()).toBe('medium');
    await store.setLevel('low');
    expect(await store.level()).toBe('low');
    await store.setLevel('high');
    expect(await store.level()).toBe('high');
    expect(await db().select().from(volantiniDownloadSettings)).toHaveLength(1);
  });
});

describe('volantini: attesa e memoria', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('wait finisce dopo ms, o subito col motivo se il segnale si annulla', async () => {
    vi.useFakeTimers();
    let done = false;
    const finished = wait(1000, new AbortController().signal).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await finished;
    expect(done).toBe(true);

    const controller = new AbortController();
    const reason = new Error('annullato');
    const waiting = wait(60_000, controller.signal);
    controller.abort(reason);
    await expect(waiting).rejects.toBe(reason);
    expect(vi.getTimerCount()).toBe(0);

    await expect(wait(1000, controller.signal)).rejects.toBe(reason);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('availableMemory legge MemAvailable da /proc/meminfo, altrimenti la memoria libera', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'rc-meminfo-'));
    try {
      const meminfo = join(dir, 'meminfo');
      await writeFile(
        meminfo,
        'MemTotal:       32000000 kB\nMemFree:          100000 kB\nMemAvailable:    5242880 kB\n',
      );
      expect(await availableMemory(meminfo)).toBe(5 * GB);

      const free = await availableMemory(join(dir, 'manca'));
      expect(free).toBeGreaterThan(0);
      expect(free).toBeLessThanOrEqual(totalmem());
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
