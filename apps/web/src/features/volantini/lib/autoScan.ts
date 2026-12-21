// La riga della scheda Volantini sulla ricerca automatica dei volantini nuovi:
// quando ha girato l'ultima volta (giorno e ora di Roma) e quanti ne ha messi in
// coda; poi, se è più recente, la ricerca dei negozi appena aggiunti a un preset.
import { romeDay } from '@rc/dc/model';

const romeTime = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Il giorno prima di "2026-12-20" (date di calendario, senza ore né fusi). */
const dayBefore = (day: string): string => {
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
};

/** Quanti ne ha messi in coda: i nuovi, ma anche quelli riprovati dopo un errore. */
const found = (n: number): string =>
  n === 0
    ? 'nessun volantino messo in coda'
    : n === 1
      ? '1 volantino messo in coda'
      : `${n} volantini messi in coda`;

/** "oggi alle 00:03", "ieri alle 00:03", "il 11/12 alle 00:03", all'ora di Roma. */
function when(iso: string, now: Date): string {
  const at = new Date(iso);
  const day = romeDay(at);
  const today = romeDay(now);
  const date =
    day === today
      ? 'oggi'
      : day === dayBefore(today)
        ? 'ieri'
        : `il ${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return `${date} alle ${romeTime.format(at)}`;
}

export function autoScanText(
  s: {
    enabled: boolean;
    ranAt: string | null;
    queued: number;
    /** La ricerca dei negozi appena aggiunti a un preset: si dice se è dopo quella della notte. */
    added?: { ranAt: string; queued: number } | null | undefined;
  },
  now: Date,
): string {
  if (!s.enabled) return 'Ricerca automatica spenta (VOLANTINI_JOBS=off).';
  const nightly = s.ranAt
    ? `Ultima ricerca automatica: ${when(s.ranAt, now)}, ${found(s.queued)}.`
    : 'Ogni notte a mezzanotte cerco da solo i volantini nuovi.';
  const added =
    s.added && (s.ranAt === null || new Date(s.added.ranAt) > new Date(s.ranAt))
      ? ` Negozi appena aggiunti cercati ${when(s.added.ranAt, now)}, ${found(s.added.queued)}.`
      : '';
  return nightly + added;
}
