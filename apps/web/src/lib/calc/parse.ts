// Lettura dei numeri scritti a mano, all'italiana: virgola decimale, punto delle
// migliaia (solo insieme alla virgola), simboli di euro e percentuale, spazi.

const NUMBER = /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
const THOUSANDS = /^-?\d{1,3}(?:\.\d{3})+$/;

/** Il numero scritto, o NaN se vuoto o non è un numero. «1.234,56 €» → 1234.56. */
export function parseNumber(input: string): number {
  let s = input.replace(/[€%\s]/g, '');
  if (s.includes(',')) {
    const [int = '', decimals, ...rest] = s.split(',');
    if (rest.length > 0) return Number.NaN;
    if (int.includes('.') && !THOUSANDS.test(int)) return Number.NaN;
    s = `${int.replaceAll('.', '')}.${decimals}`;
  }
  return NUMBER.test(s) ? Number(s) : Number.NaN;
}

/** Una quantità, anche a confezioni: «4x125» → 500, «6 × 1,5» → 9. NaN se incompleta. */
export function parseQuantity(input: string): number {
  const parts = input.split(/[x×*]/i);
  if (parts.length === 1) return parseNumber(input);
  if (parts.length !== 2) return Number.NaN;
  const [count = '', size = ''] = parts;
  return parseNumber(count) * parseNumber(size);
}
