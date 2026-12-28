// Quando una voce dello storico si scrive, si aggiorna o ne comincia un'altra. Logica pura:
// la usa `ToolSession`, che le passa i numeri dell'utilità (in JSON) e l'ora.

/** Una voce si scrive dopo 1 s senza modifiche. */
export const SETTLE_MS = 1000;
/** Ferma da 10 s, una voce non si aggiorna più: la modifica dopo ne comincia un'altra. */
export const FREEZE_MS = 10_000;

export interface SessionState {
  /** I numeri di partenza (quelli vuoti, o quelli di una voce riaperta). */
  baseline: string | null;
  /** La voce che si sta aggiornando; null = la prossima è nuova. */
  entryId: string | null;
  /** L'ultima modifica dei numeri. */
  lastChangeAt: number | null;
}

export const START: SessionState = { baseline: null, entryId: null, lastChangeAt: null };

/** I numeri sono cambiati. La prima volta sono quelli di partenza. */
export function onChange(s: SessionState, values: string, now: number): SessionState {
  if (s.baseline === null) return { baseline: values, entryId: null, lastChangeAt: null };
  let entryId = s.entryId;
  if (values === s.baseline) entryId = null;
  else if (entryId !== null && s.lastChangeAt !== null && now - s.lastChangeAt >= FREEZE_MS) {
    entryId = null;
  }
  return { ...s, entryId, lastChangeAt: now };
}

/**
 * I numeri sono fermi da un secondo: con un risultato e numeri diversi da quelli di partenza
 * si scrive la voce (quella in corso, o una nuova). `write` è l'id da scrivere.
 */
export function onSettle(
  s: SessionState,
  values: string,
  hasResult: boolean,
  newId: () => string,
): { state: SessionState; write: string | null } {
  if (!hasResult || values === s.baseline) return { state: s, write: null };
  const id = s.entryId ?? newId();
  return { state: { ...s, entryId: id }, write: id };
}
