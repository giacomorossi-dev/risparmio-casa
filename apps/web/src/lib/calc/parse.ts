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

/** Solo punti delle migliaia, senza zero davanti: «1.500», «1.234.567». */
const DOTTED_THOUSANDS = /^[1-9]\d{0,2}(?:\.\d{3})+$/;

/** In una quantità «1.500» (g, ml) sono millecinquecento: nei prezzi resta 1,5. */
function quantityNumber(input: string): number {
  const s = input.replace(/\s/g, '');
  return DOTTED_THOUSANDS.test(s) ? Number(s.replaceAll('.', '')) : parseNumber(input);
}

/** Una quantità, anche a confezioni: «4x125» → 500, «6 × 1,5» → 9. NaN se incompleta. */
export function parseQuantity(input: string): number {
  const parts = input.split(/[x×*]/i);
  if (parts.length === 1) return quantityNumber(input);
  if (parts.length !== 2) return Number.NaN;
  const [count = '', size = ''] = parts;
  return quantityNumber(count) * quantityNumber(size);
}
