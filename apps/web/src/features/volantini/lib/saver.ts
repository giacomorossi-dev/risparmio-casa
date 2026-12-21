// Salvataggi verso l'API: dove-conviene scriveva il localStorage a ogni
// cambiamento; qui ogni cambiamento diventa un PUT, uno alla volta e in ordine.

export interface SaveState {
  saving: boolean;
  /** "Non salvato: …" finché un salvataggio successivo non riesce. */
  error: string | null;
}

const reason = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** Salvataggi in ordine: uno alla volta; mentre uno è in corso tiene solo l'ultimo valore. */
export function createSaver<T>(
  save: (value: T) => Promise<void>,
  onState: (s: SaveState) => void,
): { push(value: T): void; idle(): Promise<void>; saved(): void } {
  // Ogni salvataggio manda tutto il valore: quelli superati non servono più.
  let next: { value: T } | null = null;
  let running = false;
  let error: string | null = null;
  /** Chi aspetta che non ci sia più niente da salvare. */
  let waiting: (() => void)[] = [];

  const drain = async () => {
    running = true;
    while (next) {
      const { value } = next;
      next = null;
      onState({ saving: true, error });
      try {
        await save(value);
        error = null;
      } catch (err) {
        error = `Non salvato: ${reason(err)}`;
      }
    }
    running = false;
    onState({ saving: false, error });
    const done = waiting;
    waiting = [];
    for (const resolve of done) resolve();
  };

  return {
    push(value) {
      next = { value };
      if (!running) void drain();
    },
    /** Il server ha già l'ultimo valore, arrivato per un'altra strada: l'errore non vale più. */
    saved() {
      error = null;
      onState({ saving: running, error });
    },
    /** Si risolve quando non c'è niente in corso né in attesa (subito, se è già così). */
    idle() {
      if (!running && !next) return Promise.resolve();
      return new Promise<void>((resolve) => waiting.push(resolve));
    },
  };
}
