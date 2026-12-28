// Quando è stata fatta una voce dello storico: «oggi 15:42», «ieri 9:10», «3 dic», «3 dic 2025».

const time = new Intl.DateTimeFormat('it-IT', { hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
const dayYear = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export function whenText(at: number, now: number): string {
  const date = new Date(at);
  const today = new Date(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (sameDay(date, today)) return `oggi ${time.format(date)}`;
  if (sameDay(date, yesterday)) return `ieri ${time.format(date)}`;
  return (date.getFullYear() === today.getFullYear() ? day : dayYear).format(date);
}
