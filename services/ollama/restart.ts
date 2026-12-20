// Le decisioni di serve.ts quando Ollama si ferma da solo: fra quanto
// riavviarlo, quando smettere, quando fare a meno di systemd-run.

/** Attesa prima del riavvio dopo la 1ª, 2ª, 3ª morte di fila; poi sempre l'ultima. */
export const RESTART_DELAYS = [2_000, 10_000, 30_000];
/** Una morte entro QUICK_RUN ms dall'avvio è "rapida"; un avvio più lungo azzera il conteggio. */
export const QUICK_RUN = 120_000;
/** Alla MAX_QUICK_DEATHS-esima morte rapida di fila si smette. */
export const MAX_QUICK_DEATHS = 5;
/** systemd-run che esce con errore entro SYSTEMD_GRACE ms non funziona su questo computer. */
export const SYSTEMD_GRACE = 2_000;

/**
 * Dopo una morte di Ollama, durato `uptimeMs`: il nuovo conteggio delle morti
 * rapide di fila e fra quanti ms riavviarlo, o null se è ora di smettere.
 */
export function afterDeath(
  quickDeaths: number,
  uptimeMs: number,
): { quickDeaths: number; restartIn: number | null } {
  const deaths = uptimeMs > QUICK_RUN ? 0 : quickDeaths + 1;
  if (deaths >= MAX_QUICK_DEATHS) return { quickDeaths: deaths, restartIn: null };
  const step = Math.min(Math.max(deaths - 1, 0), RESTART_DELAYS.length - 1);
  return { quickDeaths: deaths, restartIn: RESTART_DELAYS[step] ?? null };
}

/**
 * systemd-run non funziona qui (non parte, o esce con un errore subito, senza
 * che Ollama abbia mai risposto): si riprova senza.
 */
export function systemdUnusable(exit: {
  spawnFailed: boolean;
  code: number | null;
  uptimeMs: number;
  answered: boolean;
}): boolean {
  if (exit.answered) return false;
  if (exit.spawnFailed) return true;
  return exit.code !== null && exit.code !== 0 && exit.uptimeMs <= SYSTEMD_GRACE;
}
