// I prezzi col carattere dei volantini, stretto e grassetto.

import { cn } from '@rc/ui/lib/utils';
import { euro, unitPrice } from '../lib/price.ts';

/** Il carattere dei titoli e dei prezzi: Barlow Condensed (volantini.css). */
export const DISPLAY = 'vl-display';

/** "9,90 €". Con lowest, il cartellino giallo: il prezzo più basso fra le insegne. */
export function Price({
  value,
  lowest = false,
  size = 'lg',
}: {
  value: number | null;
  lowest?: boolean;
  size?: 'lg' | 'md' | 'sm';
}) {
  if (value === null) return <span className="text-muted-foreground text-sm">senza prezzo</span>;
  return (
    <span
      className={cn(
        DISPLAY,
        'leading-none whitespace-nowrap tabular-nums',
        size === 'lg' && 'rounded-[0.3rem] px-1.5 py-0.5 text-[1.7rem] font-bold',
        size === 'md' && 'rounded-[0.25rem] px-1 py-0.5 text-[1.35rem] font-bold',
        size === 'sm' && 'text-lg font-semibold',
        lowest && 'bg-(--vl-yellow) text-(--vl-yellow-text)',
      )}
    >
      {euro(value)}
      {lowest && <span className="sr-only">, il più basso</span>}
    </span>
  );
}

/** "1,82 €/kg", se il nome dice il formato. */
export function UnitPriceText({ name, price }: { name: string; price: number | null }) {
  const u = unitPrice(name, price);
  if (!u) return null;
  return (
    <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
      {euro(u.value)}/{u.per}
    </span>
  );
}
