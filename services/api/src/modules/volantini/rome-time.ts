// I giorni di Volantini sono quelli di Roma: la ricerca automatica parte dopo
// la mezzanotte di Roma, qualunque sia il fuso del computer.

const ROME = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Rome',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** L'ora di Roma come numeri: anno, mese (1-12), giorno, ore, minuti, secondi. */
function romeParts(at: Date): number[] {
  const parts = Object.fromEntries(ROME.formatToParts(at).map((p) => [p.type, p.value]));
  return ['year', 'month', 'day', 'hour', 'minute', 'second'].map((k) => Number(parts[k]));
}

/** Di quanti ms Roma è avanti rispetto a UTC in quell'istante (+1 h d'inverno, +2 h d'estate). */
function romeOffset(at: Date): number {
  const [y = 0, mo = 1, d = 1, h = 0, mi = 0, s = 0] = romeParts(at);
  return Date.UTC(y, mo - 1, d, h, mi, s) - Math.floor(at.getTime() / 1000) * 1000;
}

/** L'ultima mezzanotte di Roma, uguale o prima di `now`. */
export function lastRomeMidnight(now: Date): Date {
  const [y = 0, mo = 1, d = 1] = romeParts(now);
  const wall = Date.UTC(y, mo - 1, d);
  // Prima stima con lo scarto di adesso; poi lo scarto vero a quella mezzanotte
  // (l'ora cambia alle 2 o alle 3, quindi fra mezzanotte e adesso può essere cambiato).
  const guess = wall - romeOffset(now);
  return new Date(wall - romeOffset(new Date(guess)));
}
