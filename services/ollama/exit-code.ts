/** Codice d'uscita di serve.ts: un'uscita per segnale che non abbiamo chiesto noi è un errore. */
export function exitCodeOf(
  code: number | null,
  signal: NodeJS.Signals | null,
  stopping: boolean,
): number {
  return code ?? (signal && !stopping ? 1 : 0);
}
