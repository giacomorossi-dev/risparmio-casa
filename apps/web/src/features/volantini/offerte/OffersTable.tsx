// Le offerte: in tabella sul computer, in righe compatte sul telefono. Stesse
// sezioni (per prodotto del preset o per insegna), stesso ordine, stesse azioni.
// Ogni sezione si chiude, e oltre le prime voci le altre si aprono a richiesta.

import type { RowData } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ArrowUp, ChevronDown } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { PageLink } from '../components/PageLink.tsx';
import { DISPLAY, Price } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { lastPurchaseLike } from '../lib/lastPurchase.ts';
import type { Grouping, OfferLine, ProductBlock, Section, SortKey } from '../lib/offerTable.ts';
import { euro } from '../lib/price.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { useWide } from '../lib/useWide.ts';
import { AddToList, Change, canAdd, LastPaid, Until } from './OfferBits.tsx';

const FIRST_PRODUCTS = 10;
const FOCUS = 'focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2';

interface Props {
  sections: readonly Section[];
  grouping: Grouping;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  /** Ci sono filtri attivi: una sezione vuota lo dice. */
  filtering: boolean;
}

type Flip = (key: string) => void;
interface Open {
  closed: ReadonlySet<string>;
  all: ReadonlySet<string>;
  toggleClosed: Flip;
  toggleAll: Flip;
}

function useOpen(): Open {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState<ReadonlySet<string>>(new Set());
  const flip = (set: ReadonlySet<string>, key: string) => {
    const next = new Set(set);
    if (!next.delete(key)) next.add(key);
    return next;
  };
  return {
    closed,
    all,
    toggleClosed: (key) => setClosed((s) => flip(s, key)),
    toggleAll: (key) => setAll((s) => flip(s, key)),
  };
}

const count = (section: Section, grouping: Grouping) => {
  const n = section.products.length;
  if (grouping === 'negozio') return `${n} offert${n === 1 ? 'a' : 'e'}`;
  return n === 0 ? 'nessuna offerta' : `${n} prodott${n === 1 ? 'o' : 'i'}`;
};

const emptyText = (filtering: boolean) =>
  filtering
    ? 'Nessuna offerta con questi filtri.'
    : 'Nessuna offerta nei volantini letti di questi negozi.';

/** Il titolo della sezione è anche il pulsante che la apre e la chiude. */
function SectionTitle({
  section,
  grouping,
  open,
}: {
  section: Section;
  grouping: Grouping;
  open: Open;
}) {
  const { catalog } = useVolantini();
  const retailer = section.retailerSlug ? catalog.bySlug.get(section.retailerSlug) : undefined;
  const closed = open.closed.has(section.key);
  return (
    <h3 className={cn(DISPLAY, 'text-[1.6rem] leading-none font-bold')}>
      <button
        type="button"
        aria-expanded={!closed}
        onClick={() => open.toggleClosed(section.key)}
        className={cn('flex w-full items-center gap-2 py-1 text-left', FOCUS)}
      >
        <ChevronDown
          aria-hidden
          className={cn('size-5 shrink-0 transition-transform', closed && '-rotate-90')}
        />
        {retailer && <RetailerLogo r={retailer} className="size-6" />}
        {section.category !== undefined && <CategoryBadge category={section.category} />}
        <span className="inline-block first-letter:uppercase">{section.title}</span>
        <span className="text-muted-foreground ml-auto font-sans text-sm font-normal">
          {count(section, grouping)}
        </span>
      </button>
    </h3>
  );
}

function ShowAll({ section, open }: { section: Section; open: Open }) {
  const all = open.all.has(section.key);
  const hidden = section.products.length - FIRST_PRODUCTS;
  return (
    <Button
      variant="link"
      size="sm"
      className="h-auto px-0"
      onClick={() => open.toggleAll(section.key)}
    >
      {all ? 'Mostra meno' : `Mostra altr${hidden === 1 ? 'o' : 'i'} ${hidden}`}
    </Button>
  );
}

const shownOf = (section: Section, open: Open) =>
  open.all.has(section.key) ? section.products : section.products.slice(0, FIRST_PRODUCTS);

const lineKey = (r: RowData) => `${r.flyerName}|${r.flyerUrl}|${r.page}`;

function Shop({ row }: { row: RowData }) {
  const { catalog } = useVolantini();
  const retailer = row.retailerSlug ? catalog.bySlug.get(row.retailerSlug) : undefined;
  return (
    <span className="flex min-w-0 items-center gap-2">
      {retailer && <RetailerLogo r={retailer} className="size-5" />}
      <span className="truncate">{row.flyerName}</span>
    </span>
  );
}

const unitText = (line: OfferLine) => line.unit && `${euro(line.unit.value)}/${line.unit.per}`;

function PriceCell({ line, paid }: { line: OfferLine; paid: number | null }) {
  return (
    <span className="inline-flex items-center gap-2">
      {paid !== null && line.row.price !== null && <Change price={line.row.price} paid={paid} />}
      <Price value={line.row.price} lowest={line.lowest} size="md" />
    </span>
  );
}

// ---- Computer: la tabella -------------------------------------------------

function SortHead({
  label,
  by,
  sort,
  onSort,
  className,
}: {
  label: string;
  by: SortKey;
  sort: SortKey;
  onSort: (s: SortKey) => void;
  className?: string;
}) {
  const active = sort === by;
  return (
    <th scope="col" aria-sort={active ? 'ascending' : 'none'} className={className}>
      <button
        type="button"
        onClick={() => onSort(by)}
        className={cn(
          'hover:text-foreground inline-flex items-center gap-1 font-normal',
          FOCUS,
          active && 'text-foreground font-medium',
        )}
      >
        {label}
        <ArrowUp aria-hidden className={cn('size-3.5', !active && 'invisible')} />
      </button>
    </th>
  );
}

const CELL = 'py-2 pr-4 align-middle';

function ProductRows({ product, grouping }: { product: ProductBlock; grouping: Grouping }) {
  const { purchases } = useVolantini();
  const last = lastPurchaseLike(product.name, purchases.list ?? []);
  const end = product.lines.length - 1;
  return product.lines.map((line, i) => (
    <tr key={lineKey(line.row)} className={cn(i === end && 'border-b')}>
      {i === 0 && (
        <td rowSpan={product.lines.length} className={cn(CELL, end > 0 && 'align-top')}>
          <span className="block leading-snug">{product.name}</span>
          {last && <LastPaid last={last} />}
        </td>
      )}
      {grouping !== 'negozio' && (
        <td className={cn(CELL, 'max-w-44')}>
          <Shop row={line.row} />
        </td>
      )}
      <td className={cn(CELL, 'text-muted-foreground')}>
        <span className="flex items-center gap-2.5">
          {line.row.flyerTitle && (
            <span className="max-w-36 truncate">{calmTitle(line.row.flyerTitle)}</span>
          )}
          <PageLink flyerUrl={line.row.flyerUrl} page={line.row.page} shop={line.row.flyerName} />
        </span>
      </td>
      <td className={cn(CELL, 'text-muted-foreground whitespace-nowrap')}>
        <Until row={line.row} short />
      </td>
      <td className={cn(CELL, 'text-muted-foreground text-right whitespace-nowrap tabular-nums')}>
        {unitText(line)}
      </td>
      <td className={cn(CELL, 'text-right')}>
        <PriceCell line={line} paid={last?.paidPrice ?? null} />
      </td>
      <td className="py-2 text-right">
        {canAdd(line.row) && <AddToList row={line.row} size="xs" />}
      </td>
    </tr>
  ));
}

function Wide({ sections, grouping, sort, onSort, filtering }: Props) {
  const open = useOpen();
  const cols = grouping !== 'negozio' ? 7 : 6;
  const wideRow = (children: ReactNode, className?: string) => (
    <tr>
      <td colSpan={cols} className={className}>
        {children}
      </td>
    </tr>
  );
  return (
    <table className="w-full text-sm">
      <thead className="text-muted-foreground border-b text-left text-xs">
        <tr>
          <SortHead label="Prodotto" by="nome" sort={sort} onSort={onSort} className="py-2" />
          {grouping !== 'negozio' && (
            <th scope="col" className="py-2 font-normal">
              Negozio
            </th>
          )}
          <th scope="col" className="py-2 font-normal">
            Volantino
          </th>
          <th scope="col" className="py-2 font-normal">
            Fino al
          </th>
          <SortHead
            label="Al kg o l"
            by="unitario"
            sort={sort}
            onSort={onSort}
            className="py-2 pr-4 text-right"
          />
          <SortHead
            label="Prezzo"
            by="prezzo"
            sort={sort}
            onSort={onSort}
            className="py-2 pr-4 text-right"
          />
          <th scope="col" className="py-2">
            <span className="sr-only">Lista della spesa</span>
          </th>
        </tr>
      </thead>
      {sections.map((section) => (
        <tbody key={section.key}>
          <tr>
            <th
              colSpan={cols}
              scope="rowgroup"
              className="border-foreground border-b-2 pt-6 text-left font-normal"
            >
              <SectionTitle section={section} grouping={grouping} open={open} />
            </th>
          </tr>
          {!open.closed.has(section.key) && (
            <>
              {section.products.length === 0 &&
                wideRow(emptyText(filtering), 'text-muted-foreground py-3')}
              {shownOf(section, open).map((p) => (
                <ProductRows key={`${p.key}|${p.query}`} product={p} grouping={grouping} />
              ))}
              {section.products.length > FIRST_PRODUCTS &&
                wideRow(<ShowAll section={section} open={open} />, 'py-2')}
            </>
          )}
        </tbody>
      ))}
    </table>
  );
}

// ---- Telefono: righe compatte ---------------------------------------------

function NarrowProduct({ product, grouping }: { product: ProductBlock; grouping: Grouping }) {
  const { purchases } = useVolantini();
  const last = lastPurchaseLike(product.name, purchases.list ?? []);
  return (
    <li className="grid gap-1.5 py-3">
      <p className="text-sm leading-snug font-medium">{product.name}</p>
      {last && <LastPaid last={last} />}
      <ul className="grid gap-2.5">
        {product.lines.map((line) => (
          <li
            key={lineKey(line.row)}
            className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-0.5"
          >
            <span className="min-w-0 text-sm">
              {grouping !== 'negozio' ? (
                <Shop row={line.row} />
              ) : (
                <span className="text-muted-foreground block truncate">
                  {calmTitle(line.row.flyerTitle ?? line.row.flyerName)}
                </span>
              )}
            </span>
            <PriceCell line={line} paid={last?.paidPrice ?? null} />
            <span className="justify-self-end">
              {canAdd(line.row) && <AddToList row={line.row} size="xs" />}
            </span>
            <span className="text-muted-foreground col-span-full flex flex-wrap items-center gap-x-3 text-xs">
              <PageLink
                flyerUrl={line.row.flyerUrl}
                page={line.row.page}
                shop={line.row.flyerName}
              />
              <Until row={line.row} />
              {line.unit && <span className="tabular-nums">{unitText(line)}</span>}
            </span>
          </li>
        ))}
      </ul>
    </li>
  );
}

function Narrow({ sections, grouping, filtering }: Props) {
  const open = useOpen();
  return (
    <div className="grid gap-6">
      {sections.map((section) => (
        <section key={section.key} className="grid">
          <div className="border-foreground border-b-2">
            <SectionTitle section={section} grouping={grouping} open={open} />
          </div>
          {!open.closed.has(section.key) && (
            <>
              {section.products.length === 0 && (
                <p className="text-muted-foreground py-3 text-sm">{emptyText(filtering)}</p>
              )}
              <ul className="divide-y">
                {shownOf(section, open).map((p) => (
                  <NarrowProduct key={`${p.key}|${p.query}`} product={p} grouping={grouping} />
                ))}
              </ul>
              {section.products.length > FIRST_PRODUCTS && (
                <div className="py-1">
                  <ShowAll section={section} open={open} />
                </div>
              )}
            </>
          )}
        </section>
      ))}
    </div>
  );
}

export function OffersTable(props: Props) {
  return useWide() ? <Wide {...props} /> : <Narrow {...props} />;
}
