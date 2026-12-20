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

/** What a page is about, from the first line of the model's answer. */
export type PageContext = 'groceries' | 'other' | 'none';

export interface PageReading {
  context: PageContext;
  products: ReadProduct[];
}

const CONTEXT_WORDS: Record<string, PageContext> = {
  spesa: 'groceries',
  altro: 'other',
  nessuno: 'none',
};

// The context word at the start of a line, with the markdown and punctuation the model may add.
const CONTEXT_START = /^[\s*_#]*(spesa|altro|nessuno)\b[\s*_#:.,;!-]*/i;

/** The context the line opens with; null when the line does not start with one. */
export function parseContext(firstLine: string): PageContext | null {
  const word = CONTEXT_START.exec(firstLine)?.[1];
  return word ? (CONTEXT_WORDS[word.toLowerCase()] ?? null) : null;
}

const filled = (line: string) => line.trim() !== '';

/**
 * The context from the first non-empty line, the products from the "name | price"
 * lines. Without a readable context the page counts as groceries: a page read in
 * full only costs time, a page skipped by mistake loses offers. A context word
 * followed by NESSUNO, without products, is a page without products.
 */
export function parseReply(text: string): PageReading {
  const lines = text.split('\n');
  const first = lines.findIndex(filled);
  const context = first === -1 ? null : parseContext(lines[first] as string);
  if (context !== null) lines[first] = (lines[first] as string).replace(CONTEXT_START, '');
  const products = parseLines(lines.join('\n'));
  const second = context === null ? undefined : lines.slice(first + 1).find(filled);
  if (products.length === 0 && second !== undefined && parseContext(second) === 'none') {
    return { context: 'none', products };
  }
  return { context: context ?? 'groceries', products };
}
