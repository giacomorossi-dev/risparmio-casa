// I risultati di una regola. Lo stesso prodotto in più insegne è una voce sola,
// con i prezzi insegna per insegna; nessun "migliore" fra prodotti diversi.

import { isExpired, type Purchase, priceChange, type RowData } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Check, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';

import { PageLink } from '../components/PageLink.tsx';
import { DISPLAY, Price, UnitPriceText } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { dayMonth } from '../lib/dates.ts';
import { lastPurchaseLike } from '../lib/lastPurchase.ts';
import { euro } from '../lib/price.ts';
import { differentPrices } from '../lib/results.ts';
import { calmTitle, type SameProduct, sameProducts } from '../lib/sameProduct.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

const FIRST_PRODUCTS = 5;
const FIRST_SHOPS = 3;

/** Aggiungi alla lista della spesa, o togli: il testo dice in che stato è. */
function AddButton({ row }: { row: RowData }) {
  const { shopping } = useVolantini();
  const inList = shopping.has(row);
  return (
    <Button
      size="sm"
      variant="outline"
      aria-pressed={inList}
      onClick={() => shopping.toggle(row)}
      className={cn(
        'min-w-26 justify-start',
        inList &&
          'bg-accent text-accent-foreground hover:bg-accent/70 hover:text-accent-foreground border-transparent',
      )}
    >
      {inList ? <Check /> : <Plus />}
      {inList ? 'In lista' : 'Aggiungi'}
      <span className="sr-only">
        {' '}
        {row.productName} da {row.flyerName}
      </span>
    </Button>
  );
}

/** Quanto costa l'offerta rispetto all'ultima volta che lo si è pagato. */
function Change({ price, paid }: { price: number; paid: number }) {
  const change = priceChange(price, paid);
  const tone = change.startsWith('+')
    ? 'text-destructive'
    : change.startsWith('−')
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-muted-foreground';
  return (
    <span className={cn('text-xs font-semibold tabular-nums', tone)}>
      {change}
      <span className="sr-only"> rispetto all'ultimo acquisto</span>
    </span>
  );
}

/** Un'insegna: dove sta l'offerta, fino a quando, il prezzo, il pulsante. */
function OfferRow({ row, lowest, last }: { row: RowData; lowest: boolean; last: Purchase | null }) {
  const { catalog } = useVolantini();
  const retailer = row.retailerSlug ? catalog.bySlug.get(row.retailerSlug) : undefined;
  const until = dayMonth(row.validUntil);
  return (
    <li className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[11rem_1fr_auto_auto]">
      <span className="flex min-w-0 items-center gap-2">
        {retailer && <RetailerLogo r={retailer} className="size-6" />}
        <span className="truncate text-sm font-medium">{row.flyerName}</span>
      </span>
      <span className="text-muted-foreground col-span-full row-start-2 flex min-w-0 flex-wrap gap-x-3 pl-8 text-xs sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:pl-0 sm:text-sm">
        {row.flyerTitle && <span className="max-w-56 truncate">{calmTitle(row.flyerTitle)}</span>}
        <PageLink flyerUrl={row.flyerUrl} page={row.page} shop={row.flyerName} />
        {until &&
          (isExpired(row.validUntil) ? (
            <span className="text-destructive">scaduta il {until}</span>
          ) : (
            <span>fino al {until}</span>
          ))}
      </span>
      <span className="col-start-2 row-start-1 flex items-center gap-2 justify-self-end sm:col-start-3">
        {last && row.price !== null && <Change price={row.price} paid={last.paidPrice} />}
        <Price value={row.price} lowest={lowest} />
      </span>
      <span className="col-start-3 row-start-1 sm:col-start-4">
        {/* Un'offerta scaduta non si compra più: in lista aprirebbe subito la chiusura d'obbligo. */}
        {!isExpired(row.validUntil) && <AddButton row={row} />}
      </span>
    </li>
  );
}

function ProductItem({ product }: { product: SameProduct }) {
  const { purchases } = useVolantini();
  const [open, setOpen] = useState(false);
  const last = lastPurchaseLike(product.name, purchases.list ?? []);
  const { offers } = product;
  const shown = open ? offers : offers.slice(0, FIRST_SHOPS);
  const hidden = offers.length - shown.length;
  // Il giallo solo se lo stesso prodotto costa diverso in insegne diverse.
  const marks = differentPrices(offers);
  return (
    <li className="grid gap-1.5 py-5">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[1.05rem] font-medium">{product.name}</span>
        <UnitPriceText name={product.name} price={product.low} />
      </p>
      {last && (
        <p className="text-muted-foreground text-xs">
          Pagato {euro(last.paidPrice)} il {dayMonth(last.day)} da {last.retailerName}
        </p>
      )}
      <ul>
        {shown.map((o) => (
          <OfferRow
            key={`${o.flyerName}|${o.flyerUrl}|${o.page}`}
            row={o}
            lowest={marks && o.price === product.low}
            last={last}
          />
        ))}
      </ul>
      {offers.length > FIRST_SHOPS && (
        <Button
          variant="link"
          size="sm"
          className="justify-self-start px-0"
          onClick={() => setOpen(!open)}
        >
          {open ? 'Meno negozi' : `Altri ${hidden} negoz${hidden === 1 ? 'io' : 'i'}`}
        </Button>
      )}
    </li>
  );
}

export function RuleResults({
  query,
  rows,
  filtering,
}: {
  /** Il nome della regola. */
  query: string;
  /** Le sue offerte, già filtrate. */
  rows: readonly RowData[];
  filtering: boolean;
}) {
  const [open, setOpen] = useState(false);
  const products = useMemo(() => sameProducts(rows), [rows]);
  const shown = open ? products : products.slice(0, FIRST_PRODUCTS);
  const hidden = products.length - shown.length;
  return (
    <section className="grid">
      <div className="border-foreground flex items-baseline justify-between gap-3 border-b-2 pb-1.5">
        <h3 className={cn(DISPLAY, 'text-4xl leading-none font-bold first-letter:uppercase')}>
          {query}
        </h3>
        <span className="text-muted-foreground text-sm">
          {products.length === 0
            ? 'nessuna offerta'
            : `${products.length} prodott${products.length === 1 ? 'o' : 'i'}`}
        </span>
      </div>
      {products.length === 0 ? (
        <p className="text-muted-foreground py-4 text-sm">
          {filtering
            ? 'Nessuna offerta con questi filtri.'
            : 'Nessuna offerta nei volantini letti di questi negozi.'}
        </p>
      ) : (
        <ul className="divide-y">
          {shown.map((p) => (
            <ProductItem key={p.key} product={p} />
          ))}
        </ul>
      )}
      {products.length > FIRST_PRODUCTS && (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          onClick={() => setOpen(!open)}
        >
          {open ? 'Mostra meno prodotti' : `Mostra altri ${hidden} prodotti`}
        </Button>
      )}
    </section>
  );
}
