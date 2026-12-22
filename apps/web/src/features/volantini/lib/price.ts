// I prezzi come nei volantini (euro e centesimi separati) e il
// prezzo al chilo o al litro ricavato dal formato scritto nel nome.

/** 2.99 → { units: '2', cents: '99' }. */
export function priceParts(n: number): { units: string; cents: string } {
  const [units = '0', cents = '00'] = n.toFixed(2).split('.');
  return { units, cents };
}

/** Una quantità come si scrive: 1.5 → "1,5". */
export const comma = (n: number): string => String(n).replace('.', ',');

/** "2,99 €". */
export const euro = (n: number): string => `${n.toFixed(2).replace('.', ',')} €`;

// "320 g", "1,5 l", "4 x 125 g", "2x150gr".
const QUANTITY = /(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|gr|g|lt|l|ml|cl)\b/gi;

const UNITS: Record<string, { factor: number; per: 'kg' | 'l' }> = {
  kg: { factor: 1, per: 'kg' },
  g: { factor: 0.001, per: 'kg' },
  gr: { factor: 0.001, per: 'kg' },
  l: { factor: 1, per: 'l' },
  lt: { factor: 1, per: 'l' },
  ml: { factor: 0.001, per: 'l' },
  cl: { factor: 0.01, per: 'l' },
};

export interface UnitPrice {
  value: number;
  per: 'kg' | 'l';
}

/**
 * Il prezzo al chilo o al litro, solo se il nome ha un formato e uno solo:
 * con due formati ("320 g, 200 g") non si sa a quale si riferisce il prezzo.
 */
export function unitPrice(name: string, price: number | null): UnitPrice | null {
  if (price === null) return null;
  const found = [...name.matchAll(QUANTITY)];
  const [match] = found;
  if (found.length !== 1 || !match) return null;
  const [, count, amount = '', unit = ''] = match;
  const conversion = UNITS[unit.toLowerCase()];
  if (!conversion) return null;
  const quantity =
    Number(amount.replace(',', '.')) * (count ? Number(count) : 1) * conversion.factor;
  return quantity > 0 ? { value: price / quantity, per: conversion.per } : null;
}
