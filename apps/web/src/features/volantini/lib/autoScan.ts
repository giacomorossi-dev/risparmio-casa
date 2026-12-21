// La riga della scheda Volantini sulla ricerca automatica dei volantini nuovi:
// quando ha girato l'ultima volta (giorno e ora di Roma) e quanti ne ha messi in coda.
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

export function autoScanText(
  s: { enabled: boolean; ranAt: string | null; queued: number },
  now: Date,
): string {
  if (!s.enabled) return 'Ricerca automatica spenta (VOLANTINI_JOBS=off).';
  if (!s.ranAt) return 'Ogni notte a mezzanotte cerco da solo i volantini nuovi.';
  const at = new Date(s.ranAt);
  const day = romeDay(at);
  const today = romeDay(now);
  const when =
    day === today
      ? 'oggi'
      : day === dayBefore(today)
        ? 'ieri'
        : `il ${day.slice(8, 10)}/${day.slice(5, 7)}`;
  return `Ultima ricerca automatica: ${when} alle ${romeTime.format(at)}, ${found(s.queued)}.`;
}
