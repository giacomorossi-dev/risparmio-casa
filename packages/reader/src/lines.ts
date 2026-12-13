export interface ReadProduct {
  name: string;
  price: number | null;
}

// Leading list markers ("- ", "* ", "• ", "1. ", "2) "), never the digits of the name itself.
const LIST_MARKER = /^(?:[-*•]\s*|\d+[.)]\s+)+/;

function parsePrice(text: string): number | null {
  const decimal = text.match(/(\d+)\s*[,.]\s*(\d{1,2})/);
  if (decimal) return Number(`${decimal[1]}.${(decimal[2] as string).padEnd(2, '0')}`);
  const whole = text.match(/(\d+)/);
  return whole ? Number(whole[1]) : null;
}

/** Turns the model's "name | price" lines into products; anything else is ignored. */
export function parseLines(text: string): ReadProduct[] {
  const products: ReadProduct[] = [];
  for (const line of text.split('\n')) {
    if (!line.includes('|')) continue;
    const [rawName = '', rawPrice = ''] = line.split('|').map((part) => part.trim());
    const name = rawName.replace(LIST_MARKER, '').trim();
    if (!name) continue;
    products.push({ name, price: parsePrice(rawPrice) });
  }
  return products;
}
