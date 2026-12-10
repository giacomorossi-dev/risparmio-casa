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
): { push(value: T): void } {
  // Ogni salvataggio manda tutto il valore: quelli superati non servono più.
  let next: { value: T } | null = null;
  let running = false;
  let error: string | null = null;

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
  };

  return {
    push(value) {
      next = { value };
      if (!running) void drain();
    },
  };
}
