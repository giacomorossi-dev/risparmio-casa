// Parole italiane che dipendono dai numeri.

/** «i 10», ma «gli 11», «gli 8», «gli 80». */
export function theNumber(n: number): string {
  const digits = String(n);
  const head = Number(digits.slice(0, ((digits.length - 1) % 3) + 1));
  return `${digits.startsWith('8') || head === 11 ? 'gli' : 'i'} ${n}`;
}
