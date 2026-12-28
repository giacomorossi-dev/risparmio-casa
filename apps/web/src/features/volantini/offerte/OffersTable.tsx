// Le offerte in due riquadri (`GroupPanes`): a sinistra l'elenco dei gruppi
// (prodotti del preset, insegne o categorie) col numero di offerte, a destra
// quelle del gruppo scelto. Sotto `lg` uno alla volta: l'elenco, poi il gruppo,
// con il ritorno all'elenco. Il gruppo scelto sta nell'indirizzo (`?gruppo=`).

import type { Preset, RowData } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ArrowUp, Package } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { TiServe } from '../../../components/TiServe.tsx';
import { linkedGroup, type Pantry, pantryText } from '../../dispensa/lib/pantry.ts';
import { needsBuyingAll } from '../../dispensa/lib/stock.ts';
import { usePantry } from '../../dispensa/lib/usePantry.ts';
import { CategoryBadge } from '../components/CategoryBadge.tsx';
import {
  type DetailPane,
  type GroupNavigation,
  GroupPanes,
  PaneHeader,
  type PaneItem,
} from '../components/GroupPanes.tsx';
import { PageLink } from '../components/PageLink.tsx';
import { Price } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { lastPurchaseLike } from '../lib/lastPurchase.ts';
import {
  type Grouping,
  type OfferLine,
  offerCount,
  type ProductBlock,
  type Section,
  type SortKey,
} from '../lib/offerTable.ts';
import { presetsOfProduct, presetsOfShop, presetsText } from '../lib/presetScope.ts';
import { euro } from '../lib/price.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { useWide } from '../lib/useWide.ts';
import { AddToList, Change, canAdd, LastPaid, Until } from './OfferBits.tsx';
import { SortMenu } from './OfferFilters.tsx';

const FIRST_PRODUCTS = 10;
const FOCUS = 'focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2';

interface Props {
  sections: readonly Section[];
  grouping: Grouping;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  /** Ci sono filtri attivi: un gruppo vuoto lo dice. */
  filtering: boolean;
  /** Il gruppo nell'indirizzo, se c'è. */
  group: string | undefined;
  onGroup: (key: string, how: GroupNavigation) => void;
  /** Dal gruppo all'elenco (sotto `lg`). */
  onBack: () => void;
}

const LIST_LABEL: Record<Grouping, string> = {
  ricerca: 'Prodotti',
  negozio: 'Negozi',
  categoria: 'Categorie',
};
const BACK_LABEL: Record<Grouping, string> = {
  ricerca: 'Torna ai prodotti',
  negozio: 'Torna ai negozi',
  categoria: 'Torna alle categorie',
};

const offersText = (n: number) => `${n} offert${n === 1 ? 'a' : 'e'}`;

const emptyText = (filtering: boolean) =>
  filtering
    ? 'Nessuna offerta con questi filtri.'
    : 'Nessuna offerta nei volantini letti di questi negozi.';

/** Il logo dell'insegna o il segno della categoria, quando il gruppo ne ha uno. */
function GroupMark({ section, size }: { section: Section; size: string }) {
  const { catalog } = useVolantini();
  const retailer = section.retailerSlug ? catalog.bySlug.get(section.retailerSlug) : undefined;
  if (retailer) return <RetailerLogo r={retailer} className={size} />;
  if (section.category !== undefined) return <CategoryBadge category={section.category} />;
  return null;
}

/** Una voce dell'elenco a sinistra. */
/** I preset del prodotto o dell'insegna; per categoria nessuno (ne raccoglie molti). */
function noteOf(s: Section, grouping: Grouping, presets: readonly Preset[]): string | undefined {
  if (grouping === 'categoria') return undefined;
  const of =
    grouping === 'negozio'
      ? presetsOfShop(presets, s.retailerSlug)
      : presetsOfProduct(presets, s.title);
  return presetsText(of) || undefined;
}

/** La dispensa letta da Volantini: `pantry` null finché non risponde. */
interface PantryState {
  pantry: Pantry | null;
  error: string | null;
}

/**
 * Il prodotto del gruppo è finito o quasi in dispensa, contando le alternative della voce
 * collegata (stesso nome, stessa sezione). Solo raggruppando per prodotto.
 */
const needed = (s: Section, grouping: Grouping, { pantry }: PantryState) => {
  const linked = grouping === 'ricerca' && pantry ? linkedGroup(pantry, s.title) : undefined;
  return linked !== undefined && needsBuyingAll(linked);
};

const NEEDED = <TiServe />;

const paneItem = (s: Section, note: string | undefined, need: boolean): PaneItem => {
  const n = offerCount(s);
  return {
    key: s.key,
    title: s.title,
    note,
    mark: <GroupMark section={s} size="size-5" />,
    count: n,
    unit: n === 1 ? ' offerta' : ' offerte',
    after: need && NEEDED,
  };
};

/** Sotto il titolo del gruppo di un prodotto: quanto ce n'è in dispensa, e se ti serve. */
function PantryLine({ name, state }: { name: string; state: PantryState }) {
  const linked = state.pantry ? linkedGroup(state.pantry, name) : undefined;
  const text = linked
    ? pantryText(linked)
    : state.pantry
      ? 'Non ancora in dispensa: si collega con «Metti in dispensa», dopo la spesa.'
      : (state.error ?? 'Leggo la dispensa…');
  return (
    <p
      className={cn(
        'flex flex-wrap items-center gap-2 text-sm',
        !linked && 'text-muted-foreground',
      )}
    >
      <Package aria-hidden className="text-muted-foreground size-4 shrink-0" />
      {text}
      {linked && needsBuyingAll(linked) && NEEDED}
    </p>
  );
}

// ---- Pezzi delle righe -----------------------------------------------------

const lineKey = (r: RowData) => `${r.flyerName}|${r.flyerUrl}|${r.page}`;

/** L'insegna e, sotto, più piccolo e più chiaro, il volantino con "Apri". */
function Shop({ row, grouping }: { row: RowData; grouping: Grouping }) {
  const { catalog } = useVolantini();
  const retailer = row.retailerSlug ? catalog.bySlug.get(row.retailerSlug) : undefined;
  const byShop = grouping === 'negozio';
  return (
    // Largo almeno quanto «Conad Superstore»: in tabella il nome lungo del prodotto lo schiaccerebbe.
    <span className="grid min-w-40 gap-1">
      {!byShop && (
        <span className="flex min-w-0 items-center gap-2">
          {retailer && <RetailerLogo r={retailer} className="size-5" />}
          <span className="truncate">{row.flyerName}</span>
        </span>
      )}
      <span
        className={cn(
          'text-muted-foreground flex min-w-0 items-center gap-2',
          !byShop && 'text-xs',
          !byShop && retailer && 'pl-7',
        )}
      >
        <PageLink
          flyerUrl={row.flyerUrl}
          page={row.page}
          shop={row.flyerName}
          title={row.flyerTitle && calmTitle(row.flyerTitle)}
        />
      </span>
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

// ---- Il gruppo in tabella (da md) --------------------------------------------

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
      <td className={cn(CELL, 'max-w-48')}>
        <Shop row={line.row} grouping={grouping} />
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
      <td className="py-2 text-right whitespace-nowrap">
        {canAdd(line.row) && <AddToList row={line.row} size="xs" />}
      </td>
    </tr>
  ));
}

function GroupTable({
  products,
  grouping,
  sort,
  onSort,
  after,
}: {
  products: readonly ProductBlock[];
  grouping: Grouping;
  sort: SortKey;
  onSort: (s: SortKey) => void;
  after: ReactNode;
}) {
  return (
    <table className="w-full text-sm">
      <thead className="text-muted-foreground border-b text-left text-xs">
        <tr>
          <SortHead label="Prodotto" by="nome" sort={sort} onSort={onSort} className="py-2" />
          <th scope="col" className="py-2 font-normal">
            {grouping === 'negozio' ? 'Volantino' : 'Negozio'}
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
      <tbody>
        {products.map((p) => (
          <ProductRows key={`${p.key}|${p.query}`} product={p} grouping={grouping} />
        ))}
        {after && (
          <tr>
            <td colSpan={6} className="py-2">
              {after}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

// ---- Il gruppo in righe compatte (telefono) ---------------------------------

/**
 * Una riga del telefono: negozio, prezzo, Aggiungi; sotto il titolo del volantino (il link),
 * la scadenza e il prezzo al kg o l. Raggruppando per negozio il titolo sta in alto, al suo posto.
 */
function CompactLine({
  line,
  grouping,
  paid,
}: {
  line: OfferLine;
  grouping: Grouping;
  paid: number | null;
}) {
  const { catalog } = useVolantini();
  const { row } = line;
  const retailer = row.retailerSlug ? catalog.bySlug.get(row.retailerSlug) : undefined;
  const title = row.flyerTitle ? calmTitle(row.flyerTitle) : undefined;
  const titleOnTop = grouping === 'negozio' && title !== undefined;
  const link = { flyerUrl: row.flyerUrl, page: row.page, shop: row.flyerName };
  return (
    <li className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-1">
      <span className="flex min-w-0 items-center gap-2 text-sm">
        {grouping !== 'negozio' ? (
          <>
            {retailer && <RetailerLogo r={retailer} className="size-5" />}
            <span className="truncate">{row.flyerName}</span>
          </>
        ) : titleOnTop ? (
          <PageLink {...link} title={title} className="text-muted-foreground" />
        ) : (
          <span className="text-muted-foreground truncate">{row.flyerName}</span>
        )}
      </span>
      <PriceCell line={line} paid={paid} />
      <span className="justify-self-end">{canAdd(row) && <AddToList row={row} size="xs" />}</span>
      <span className="text-muted-foreground col-span-full flex flex-wrap items-center gap-x-3 text-xs">
        {!titleOnTop && <PageLink {...link} title={title} />}
        <Until row={row} />
        {line.unit && <span className="tabular-nums">{unitText(line)}</span>}
      </span>
    </li>
  );
}

function CompactProduct({ product, grouping }: { product: ProductBlock; grouping: Grouping }) {
  const { purchases } = useVolantini();
  const last = lastPurchaseLike(product.name, purchases.list ?? []);
  return (
    <li className="grid gap-2 py-3">
      <p className="text-sm leading-snug font-medium">{product.name}</p>
      {last && <LastPaid last={last} />}
      <ul className="grid gap-3">
        {product.lines.map((line) => (
          <CompactLine
            key={lineKey(line.row)}
            line={line}
            grouping={grouping}
            paid={last?.paidPrice ?? null}
          />
        ))}
      </ul>
    </li>
  );
}

// ---- Il gruppo scelto ----------------------------------------------------------

function Group({
  section,
  grouping,
  sort,
  onSort,
  filtering,
  pane,
  pantry,
}: {
  section: Section;
  grouping: Grouping;
  sort: SortKey;
  onSort: (s: SortKey) => void;
  filtering: boolean;
  pane: DetailPane;
  pantry: PantryState;
}) {
  const table = useWide();
  const titleId = useId();
  const [all, setAll] = useState<ReadonlySet<string>>(new Set());
  const open = all.has(section.key);
  const shown = open ? section.products : section.products.slice(0, FIRST_PRODUCTS);
  const hidden = section.products.length - FIRST_PRODUCTS;
  const showAll = hidden > 0 && (
    <Button
      variant="link"
      size="sm"
      className="h-auto px-0"
      onClick={() =>
        setAll((s) => {
          const next = new Set(s);
          if (!next.delete(section.key)) next.add(section.key);
          return next;
        })
      }
    >
      {open ? 'Mostra meno' : `Mostra altr${hidden === 1 ? 'o' : 'i'} ${hidden}`}
    </Button>
  );

  return (
    <section aria-labelledby={titleId} className="grid min-w-0 content-start gap-2">
      <PaneHeader
        id={titleId}
        title={section.title}
        mark={<GroupMark section={section} size="size-6" />}
        count={offersText(offerCount(section))}
        label={LIST_LABEL[grouping]}
        backLabel={BACK_LABEL[grouping]}
        onBack={pane.onBack}
        focusTitle={pane.focusTitle}
        tools={!table && <SortMenu sort={sort} onSort={onSort} />}
      />
      {grouping === 'ricerca' && <PantryLine name={section.title} state={pantry} />}
      {section.products.length === 0 ? (
        <p className="text-muted-foreground py-3 text-sm">{emptyText(filtering)}</p>
      ) : table ? (
        <GroupTable
          products={shown}
          grouping={grouping}
          sort={sort}
          onSort={onSort}
          after={showAll}
        />
      ) : (
        <>
          <ul className="divide-y">
            {shown.map((p) => (
              <CompactProduct key={`${p.key}|${p.query}`} product={p} grouping={grouping} />
            ))}
          </ul>
          {showAll && <div className="py-1">{showAll}</div>}
        </>
      )}
    </section>
  );
}

export function OffersTable({ sections, grouping, group, onGroup, onBack, ...rest }: Props) {
  const { presets } = useVolantini();
  const { pantry, error } = usePantry();
  const state = { pantry, error };
  return (
    <GroupPanes
      items={sections.map((s) =>
        paneItem(s, noteOf(s, grouping, presets), needed(s, grouping, state)),
      )}
      label={LIST_LABEL[grouping]}
      group={group}
      onGroup={onGroup}
      onBack={onBack}
      detail={(key, pane) => {
        const section = sections.find((s) => s.key === key);
        return (
          section && (
            <Group section={section} grouping={grouping} {...rest} pane={pane} pantry={state} />
          )
        );
      }}
    />
  );
}
