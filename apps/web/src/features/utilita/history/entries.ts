// Le voci dello storico delle utilità: forma, lettura sicura di quello che c'è nel browser
// (un valore rovinato o di una versione vecchia non rompe niente) e scrittura.

export interface HistoryEntry {
  id: string;
  /** Quando è stata scritta l'ultima volta (ms). */
  at: number;
  /** I numeri dell'utilità, per rimetterli (chiave = nome dello stato). */
  values: Record<string, unknown>;
  /** I risultati, in grassetto. */
  result: string;
  /** I numeri scritti, piccoli sotto. */
  detail: string;
}

/** Al più 20 voci per utilità: le più vecchie escono. */
export const MAX_ENTRIES = 20;
/** Quante se ne vedono prima di «Mostra tutti». */
export const SHOWN_ENTRIES = 5;

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function isEntry(v: unknown): v is HistoryEntry {
  return (
    isPlainObject(v) &&
    typeof v.id === 'string' &&
    typeof v.at === 'number' &&
    isPlainObject(v.values) &&
    typeof v.result === 'string' &&
    typeof v.detail === 'string'
  );
}

/** Lo storico salvato, per utilità; quello che non ha la forma giusta si scarta. */
export function parseHistory(raw: string | null): Record<string, HistoryEntry[]> {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isPlainObject(parsed)) return {};
  const out: Record<string, HistoryEntry[]> = {};
  for (const [slug, list] of Object.entries(parsed)) {
    if (!Array.isArray(list)) continue;
    const good = list.filter(isEntry).slice(0, MAX_ENTRIES);
    if (good.length > 0) out[slug] = good;
  }
  return out;
}

/** La voce in cima: sostituisce quella con la stessa id; al più 20. */
export function upsertEntry(list: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...list.filter((e) => e.id !== entry.id)].slice(0, MAX_ENTRIES);
}

export function removeEntry(list: HistoryEntry[], id: string): HistoryEntry[] {
  return list.filter((e) => e.id !== id);
}

let counter = 0;

/** Un'id per voce, senza `crypto.randomUUID` (in http da un altro PC non c'è). */
export function newEntryId(): string {
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
