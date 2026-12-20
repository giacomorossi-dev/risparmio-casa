// Prototipo: i prezzi e il carattere "da volantino", stretto e grassetto.

import { cn } from '@rc/ui/lib/utils';
import { euro, unitPrice } from '../lib/price.ts';

/** Il carattere dei titoli e dei prezzi: Barlow Condensed, come nei volantini. */
export const DISPLAY = 'prova-display';

/** Il tema del prototipo: anche su finestre e menu, che vanno in fondo alla pagina. */
export const TEMA = 'theme-volantini prova-tema';

/** "9,90 €". Con lowest, il cartellino giallo: il prezzo più basso fra i negozi. */
export function Price({
  value,
  lowest = false,
  size = 'lg',
}: {
  value: number | null;
  lowest?: boolean;
  size?: 'lg' | 'sm';
}) {
  if (value === null) return <span className="text-muted-foreground text-sm">senza prezzo</span>;
  return (
    <span
      className={cn(
        DISPLAY,
        'leading-none whitespace-nowrap tabular-nums',
        size === 'lg'
          ? 'rounded-[0.3rem] px-1.5 py-0.5 text-[1.7rem] font-bold'
          : 'text-lg font-semibold',
        lowest && 'bg-(--prova-giallo) text-(--prova-giallo-testo)',
      )}
    >
      {euro(value)}
      {lowest && <span className="sr-only">, il più basso</span>}
    </span>
  );
}

/** "1,82 €/kg", se il nome dice il formato. */
export function UnitPriceText({ name, price }: { name: string; price: number | null }) {
  if (price === null) return null;
  const u = unitPrice(name, price);
  if (!u) return null;
  return (
    <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
      {euro(u.value)}/{u.per}
    </span>
  );
}
