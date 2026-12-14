// La coda di scaricamento: legge i volantini in coda uno alla volta, pagina per
// pagina, col modello locale. Lo stato dei volantini sta nel DB (DownloadStore):
// qui restano lo stato della coda (attiva, in pausa, ferma) e il volantino in lettura.
import { readFile } from 'node:fs/promises';
import { freemem } from 'node:os';
import { DOWNLOAD_LEVELS, type DownloadLevel, isPastExpiry, type QueueState } from '@rc/dc/model';
import { type FlyerMeta, HttpError, type PageImage } from '@rc/dc/server';
import { OllamaUnavailable, type ReadProduct } from '@rc/reader';

import type { DownloadStore, QueuedFlyer } from './download-store.ts';

/** In pausa per la memoria, ogni quanto si ricontrolla (ms). */
export const MEMORY_RECHECK = 15_000;
/** Il GB delle soglie di memoria: 2^30 byte. */
export const GB = 1024 ** 3;
/** All'avvio Ollama parte insieme all'API: lo si richiama ogni READY_RETRY ms, per al massimo READY_TIMEOUT. */
export const READY_RETRY = 2_000;
export const READY_TIMEOUT = 30_000;
/** Le attese che niente interrompe. */
const NEVER_ABORTED = new AbortController().signal;

export interface ReaderDeps {
  meta(url: string, signal: AbortSignal): Promise<FlyerMeta>;
  pages(publicationId: string, signal: AbortSignal): Promise<PageImage[]>;
  image(url: string, signal: AbortSignal): Promise<Uint8Array>;
  fit(image: Uint8Array): Promise<Uint8Array>;
  read(jpeg: Uint8Array, signal: AbortSignal): Promise<ReadProduct[]>;
  /** null se Ollama risponde, altrimenti il motivo per cui la coda si ferma. */
  ready(): Promise<string | null>;
  availableMemory(): Promise<number>; // byte
  /** Byte del nostro modello se Ollama l'ha già caricato: MemAvailable non li conta. */
  loadedModelBytes(): Promise<number>;
  wait(ms: number, signal: AbortSignal): Promise<void>;
  /** Toglie il modello dalla memoria (livello Basso, a coda vuota). */
  unload(): Promise<void>;
  now(): number; // ms: quanto dura una pagina, e se un volantino è scaduto
}

export interface DownloadQueue {
  /** Mette in coda, toglie lo stop e fa girare la coda. */
  enqueue(ids: string[]): Promise<void>;
  /** Annulla; se è il volantino in lettura, interrompe la richiesta. */
  cancel(id: string): Promise<void>;
  /** ferma → attiva, e fa girare la coda. */
  resume(): void;
  /** Fa girare la coda: è il lavoro all'avvio. */
  start(): void;
  /**
   * Al posto di start() quando i lavori all'avvio sono spenti: il volantino
   * rimasto in scaricamento torna in coda e, se c'è qualcosa in coda, la coda è
   * ferma col motivo finché non arriva Riprendi o Scarica.
   */
  hold(reason: string): Promise<void>;
  state(): QueueState;
  level(): Promise<DownloadLevel>;
  /** Vale dalla pagina successiva. */
  setLevel(level: DownloadLevel): Promise<void>;
  /** Si risolve quando la coda non ha più niente da fare (per i test). */
  settled(): Promise<void>;
}

const GONE_FROM_DC = 'Il volantino non è più su dc';
const NO_PUBLICATION = 'Codice della pubblicazione non trovato nella pagina di dc';
const NO_PAGES = 'Il visualizzatore non ha pagine per questo volantino';

export function createDownloadQueue(store: DownloadStore, deps: ReaderDeps): DownloadQueue {
  let current: QueueState = { state: 'active' };
  /** È arrivato uno Scarica (o l'avvio) da quando il giro ha guardato la coda l'ultima volta. */
  let pending = false;
  /** Il giro in corso, se c'è: uno solo alla volta. */
  let loop: Promise<void> | null = null;
  /** I volantini rimasti in lettura dal processo precedente sono già tornati in coda. */
  let requeued = false;
  /** Il primo giro del processo non c'è ancora stato: Ollama può essere in avvio. */
  let startup = true;
  /** La prossima domanda a Ollama gli lascia READY_TIMEOUT per partire (solo la prima del primo giro). */
  let patient = false;
  /** Quanto è durata l'ultima pagina, anche di un altro volantino; 0 a coda vuota. */
  let lastPageMs = 0;
  /** Il volantino in lettura, col controller che lo interrompe. */
  let reading: { id: string; controller: AbortController } | null = null;

  const stopped = () => current.state === 'stopped';

  const expired = (expiresOn: string | null) => isPastExpiry(expiresOn, new Date(deps.now()));

  /**
   * Il codice della pubblicazione: dal DB o, se manca, dalla pagina di dc (che
   * dà anche la scadenza). null se il volantino è scaduto.
   */
  async function publicationOf(f: QueuedFlyer, signal: AbortSignal): Promise<string | null> {
    if (expired(f.expiresOn)) return null;
    if (f.publicationId) return f.publicationId;
    const meta = await deps.meta(f.url, signal).catch((error: unknown) => {
      throw error instanceof HttpError && error.status === 404 ? new Error(GONE_FROM_DC) : error;
    });
    await store.saveMeta(f.id, meta);
    if (expired(meta.expiresOn)) return null;
    if (!meta.publicationId) throw new Error(NO_PUBLICATION);
    return meta.publicationId;
  }

  /**
   * La memoria per la pagina: quella libera più quella del modello se è già
   * caricato (sulla iGPU i suoi buffer non tornano liberi, ma la pagina li riusa).
   */
  async function memoryForPage(): Promise<number> {
    const [free, loaded] = await Promise.all([deps.availableMemory(), deps.loadedModelBytes()]);
    return free + loaded;
  }

  /**
   * Prima di una pagina: la pausa dopo la precedente, poi, finché la memoria
   * non basta, la coda è in pausa. Il livello si rilegge qui a ogni
   * pagina (un livello cambiato vale dalla pagina successiva) e a ogni controllo
   * della memoria: passare a un livello più leggero sblocca la pausa.
   */
  async function beforePage(signal: AbortSignal): Promise<void> {
    let level = DOWNLOAD_LEVELS[await store.level()];
    if (lastPageMs > 0 && level.rest > 0) await deps.wait(level.rest * lastPageMs, signal);
    let bytes = await memoryForPage();
    while (bytes < level.minFreeGb * GB) {
      current = { state: 'paused', availableGb: Math.floor(bytes / GB), neededGb: level.minFreeGb };
      await deps.wait(MEMORY_RECHECK, signal);
      level = DOWNLOAD_LEVELS[await store.level()];
      bytes = await memoryForPage();
    }
    current = { state: 'active' };
  }

  /** Legge le pagine non ancora lette, ognuna salvata coi suoi prodotti; poi il volantino è scaricato. */
  async function readFlyer(f: QueuedFlyer, signal: AbortSignal): Promise<void> {
    const publicationId = await publicationOf(f, signal);
    // Scaduto: torna da scaricare, come un Annulla, senza errore.
    if (publicationId === null) {
      await store.cancel(f.id);
      return;
    }
    const pages = await deps.pages(publicationId, signal);
    if (pages.length === 0) throw new Error(NO_PAGES);
    await store.setPagesTotal(f.id, pages.length);

    for (const [i, page] of pages.slice(f.pagesRead).entries()) {
      if (signal.aborted) return;
      await beforePage(signal);
      const start = deps.now();
      const image = await deps.fit(await deps.image(page.imageUrl, signal));
      const products = await deps.read(image, signal);
      lastPageMs = deps.now() - start;
      // Annullato durante la lettura: la pagina si scarta.
      if (signal.aborted) return;
      // false: annullato o cancellato mentre si salvava.
      if (!(await store.savePage(f.id, page.page, f.pagesRead + i + 1, products))) return;
    }
    await store.finish(f.id);
  }

  /** Un volantino, con un AbortController suo. Gli errori finiscono sul volantino. */
  async function download(f: QueuedFlyer): Promise<void> {
    const controller = new AbortController();
    reading = { id: f.id, controller };
    try {
      await readFlyer(f, controller.signal);
    } catch (error) {
      // Annullato: lo stato l'ha già scritto cancel.
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : String(error);
      await store.fail(f.id, message);
      // Ollama spento o chiuso: gli altri volantini fallirebbero allo stesso modo.
      if (error instanceof OllamaUnavailable) current = { state: 'stopped', reason: message };
    } finally {
      reading = null;
      // Una pausa per la memoria interrotta da Annulla o da un errore non resta.
      if (current.state === 'paused') current = { state: 'active' };
    }
  }

  /** null se Ollama risponde, altrimenti il motivo. */
  async function notReady(): Promise<string | null> {
    let reason = await deps.ready();
    for (let waited = 0; patient && reason !== null && waited < READY_TIMEOUT; ) {
      await deps.wait(READY_RETRY, NEVER_ABORTED);
      waited += READY_RETRY;
      reason = await deps.ready();
    }
    patient = false;
    return reason;
  }

  /**
   * I volantini in coda, uno alla volta, finché ce ne sono e la coda non si
   * ferma; true se ne ha preso almeno uno. Lo stop si guarda prima di next(),
   * che passa il volantino a "in scaricamento".
   */
  async function takeQueued(): Promise<boolean> {
    let took = false;
    while (!stopped() && (await store.hasQueued())) {
      // Ollama spento: ci si ferma senza prendere il volantino, che resta in coda.
      const reason = await notReady();
      if (reason !== null) {
        current = { state: 'stopped', reason };
        break;
      }
      const f = await store.next();
      if (!f) break;
      took = true;
      await download(f);
    }
    return took;
  }

  async function cycle(): Promise<void> {
    if (!requeued) {
      await store.requeueInterrupted();
      requeued = true;
    }
    patient = startup;
    startup = false;
    /** Il giro ha preso almeno un volantino: solo allora c'è un modello da liberare. */
    let took = false;
    while (pending && !stopped()) {
      pending = false;
      if (await takeQueued()) took = true;
    }
    lastPageMs = 0;
    if (took && !stopped() && DOWNLOAD_LEVELS[await store.level()].unloadWhenIdle) {
      await deps.unload();
    }
  }

  function run(): void {
    pending = true;
    if (loop) return;
    loop = cycle()
      .catch((error: unknown) => {
        // Errore fuori da un volantino (il DB): il giro si ferma, il prossimo Scarica
        // riparte e rimette in coda il volantino rimasto "in scaricamento".
        pending = false;
        requeued = false;
        console.error('Volantini: la coda di scaricamento si è interrotta', error);
      })
      .finally(() => {
        loop = null;
        // Uno Scarica arrivato mentre il giro finiva, dopo l'ultimo sguardo a pending.
        if (pending && !stopped()) run();
      });
  }

  return {
    async enqueue(ids) {
      await store.enqueue(ids);
      if (stopped()) current = { state: 'active' };
      run();
    },

    async cancel(id) {
      await store.cancel(id);
      const inProgress = reading;
      if (inProgress?.id === id) inProgress.controller.abort();
    },

    resume() {
      if (stopped()) current = { state: 'active' };
      run();
    },

    start() {
      run();
    },

    async hold(reason) {
      await store.requeueInterrupted();
      requeued = true;
      if (await store.hasQueued()) current = { state: 'stopped', reason };
    },

    state: () => current,
    level: () => store.level(),
    setLevel: (level) => store.setLevel(level),

    async settled() {
      while (loop) await loop;
    },
  };
}

/** MemAvailable da /proc/meminfo; se manca, os.freemem(). */
export async function availableMemory(meminfo = '/proc/meminfo'): Promise<number> {
  const text = await readFile(meminfo, 'utf8').catch(() => '');
  const kb = /^MemAvailable:\s+(\d+) kB$/m.exec(text)?.[1];
  return kb === undefined ? freemem() : Number(kb) * 1024;
}

/** Come setTimeout, ma finisce subito se il segnale si annulla. */
export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
