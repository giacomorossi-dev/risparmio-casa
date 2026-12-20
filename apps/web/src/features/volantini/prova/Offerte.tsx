// Prototipo, pagina Offerte. In alto "Cosa cerco": il preset (un menu), i suoi
// negozi e i suoi prodotti, modificabili qui. Sotto, per ogni prodotto cercato,
// i prodotti trovati; lo stesso prodotto in più negozi è una voce sola, coi
// prezzi negozio per negozio. Nessun "migliore": si confronta lo stesso prodotto.

import {
  type Flyer,
  formatPrice,
  type ProductQuery,
  placeKey,
  type Retailer,
  type RowData,
} from '@rc/dc/model';
import { Avatar, AvatarFallback, AvatarImage } from '@rc/ui/components/avatar';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { Check, Pencil, Plus, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { PageLink } from '../components/PageLink.tsx';
import { parseProduct } from '../lib/products.ts';
import { resultGroups } from '../lib/results.ts';
import { knownRetailers, retailerInitials } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { DISPLAY, Price, TEMA, UnitPriceText } from './Prezzo.tsx';
import { calmTitle, type SameProduct, sameProducts, startsAWord } from './sameProduct.ts';

const NO_FILTER = { text: '', hideExpired: false };
const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
const FIRST_PRODUCTS = 5;
const FIRST_SHOPS = 3;

/** "24/12" di "2026-12-24". */
export const dayMonth = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : null;

const rowsOf = (flyers: Flyer[]): RowData[] =>
  flyers.flatMap((flyer) =>
    (flyer.products ?? []).map((p) => ({
      productName: p.name,
      productImage: p.imageUrl,
      price: p.price,
      flyerName: flyer.name,
      flyerUrl: flyer.url ?? '',
      validUntil: flyer.validUntil ?? null,
      ...(flyer.slug && { retailerSlug: flyer.slug }),
      ...(flyer.title && { flyerTitle: flyer.title }),
      ...(flyer.imageUrl && { flyerImage: flyer.imageUrl }),
      ...(p.query !== undefined && { query: p.query }),
      ...(p.page !== undefined && { page: p.page }),
    })),
  );

export function RetailerLogo({ r, className }: { r: Retailer; className?: string }) {
  return (
    <Avatar className={cn('size-5', className)}>
      <AvatarImage src={r.imageUrl} alt="" />
      <AvatarFallback className="text-[0.6rem]">{retailerInitials(r.name)}</AvatarFallback>
    </Avatar>
  );
}

const productKey = (p: ProductQuery) => `${p.name.toLocaleLowerCase('it')}|${p.maxPrice ?? ''}`;

/** I prodotti da cercare: si tolgono con la ×, si aggiungono scrivendo e premendo Invio. */
export function ProductBar({
  products,
  onChange,
  labelledBy,
}: {
  products: ProductQuery[];
  onChange: (next: ProductQuery[]) => void;
  labelledBy?: string;
}) {
  const [text, setText] = useState('');
  const hintId = useId();
  const add = () => {
    const p = parseProduct(text);
    if (!p) return;
    if (!products.some((q) => productKey(q) === productKey(p))) onChange([...products, p]);
    setText('');
  };
  return (
    <div className="grid gap-1.5">
      <ul aria-labelledby={labelledBy} className="flex flex-wrap items-center gap-2">
        {products.map((p) => (
          <li
            key={productKey(p)}
            className="bg-background inline-flex items-center gap-1.5 rounded-full border py-1 pr-1 pl-3 text-sm"
          >
            <span className="font-medium">{p.name}</span>
            {p.maxPrice !== undefined && (
              <span className="text-muted-foreground">fino a {formatPrice(p.maxPrice)}</span>
            )}
            <button
              type="button"
              aria-label={`Togli ${p.name}`}
              onClick={() => onChange(products.filter((q) => q !== p))}
              className={cn('hover:bg-muted rounded-full p-1', FOCUS)}
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        <li className="min-w-48 flex-1">
          <Input
            aria-label="Aggiungi un prodotto"
            aria-describedby={hintId}
            placeholder="Aggiungi un prodotto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              add();
            }}
            className="bg-background h-8 max-w-sm rounded-full"
          />
        </li>
      </ul>
      <p id={hintId} className="text-muted-foreground text-xs">
        Scrivi e premi Invio. Per un prezzo massimo aggiungi virgola e prezzo: burro,4
      </p>
    </div>
  );
}

/** Una riga etichettata del riquadro "Cosa cerco". */
function SetupRow({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[6rem_1fr] sm:items-start sm:gap-x-6">
      <span id={id} className={cn(DISPLAY, 'text-lg leading-tight font-semibold sm:pt-1')}>
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SearchSetup({
  onEditPreset,
  onNewPreset,
}: {
  onEditPreset: (id: string) => void;
  onNewPreset: () => void;
}) {
  const v = useVolantini();
  const active = v.active;
  const ids = { preset: useId(), shops: useId(), products: useId() };
  if (!active) return null;
  const retailers = knownRetailers(active.retailers, v.catalog.bySlug);
  const items = [...v.presets]
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
    .map((p) => ({ value: p.id, label: p.name }));
  return (
    <section aria-label="Cosa cerco" className="bg-muted/70 grid gap-5 rounded-2xl p-5 sm:p-6">
      <SetupRow label="Preset" id={ids.preset}>
        <div className="flex flex-wrap items-center gap-2">
          <Select items={items} value={active.id} onValueChange={(id) => id && v.selectPreset(id)}>
            <SelectTrigger aria-labelledby={ids.preset} className="bg-background min-w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={TEMA}>
              {items.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" onClick={() => onEditPreset(active.id)}>
            <Pencil /> Modifica
          </Button>
          <Button variant="ghost" size="sm" onClick={onNewPreset}>
            <Plus /> Nuovo preset
          </Button>
        </div>
      </SetupRow>
      <SetupRow label="Negozi" id={ids.shops}>
        {retailers.length === 0 ? (
          <Button variant="outline" size="sm" onClick={() => onEditPreset(active.id)}>
            Scegli i negozi
          </Button>
        ) : (
          <ul aria-labelledby={ids.shops} className="flex flex-wrap gap-x-5 gap-y-2 sm:pt-1">
            {retailers.map((r) => (
              <li key={r.slug} className="inline-flex items-center gap-2 text-sm">
                <RetailerLogo r={r} className="size-6" />
                <span className="sr-only sm:not-sr-only">{r.name}</span>
              </li>
            ))}
          </ul>
        )}
      </SetupRow>
      <SetupRow label="Prodotti" id={ids.products}>
        <ProductBar
          labelledBy={ids.products}
          products={active.products}
          onChange={(products) =>
            v.updatePreset(active.id, { name: active.name, retailers: active.retailers, products })
          }
        />
      </SetupRow>
    </section>
  );
}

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

/** Un negozio: dove sta l'offerta, fino a quando, il prezzo, il pulsante. */
function OfferRow({ row, lowest }: { row: RowData; lowest: boolean }) {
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
        <PageLink flyerUrl={row.flyerUrl} page={row.page} />
        {until && <span>fino al {until}</span>}
      </span>
      <span className="col-start-2 row-start-1 justify-self-end sm:col-start-3">
        <Price value={row.price} lowest={lowest} />
      </span>
      <span className="col-start-3 row-start-1 sm:col-start-4">
        <AddButton row={row} />
      </span>
    </li>
  );
}

function ProductItem({ product }: { product: SameProduct }) {
  const [open, setOpen] = useState(false);
  const { offers } = product;
  const shown = open ? offers : offers.slice(0, FIRST_SHOPS);
  const hidden = offers.length - shown.length;
  const prices = new Set(offers.map((o) => o.price));
  // Il giallo solo se lo stesso prodotto costa diverso in negozi diversi.
  const marks = prices.size > 1;
  return (
    <li className="grid gap-1.5 py-5">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[1.05rem] font-medium">{product.name}</span>
        <UnitPriceText name={product.name} price={product.low} />
      </p>
      <ul>
        {shown.map((o) => (
          <OfferRow
            key={`${o.flyerName}|${o.flyerUrl}|${o.page}`}
            row={o}
            lowest={marks && o.price === product.low}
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

function QueryResults({ query, rows }: { query: string; rows: RowData[] }) {
  const [open, setOpen] = useState(false);
  const products = useMemo(
    () => sameProducts(rows.filter((r) => startsAWord(r.productName, query))),
    [rows, query],
  );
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
          Nessuna offerta nei volantini letti di questi negozi.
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

/** I volantini della ricerca precedente restano a schermo finché arriva la nuova. */
function useShownFlyers(presetId: string | null): { flyers: Flyer[]; running: boolean } {
  const { search } = useVolantini();
  const [last, setLast] = useState<{ presetId: string | null; flyers: Flyer[] }>({
    presetId,
    flyers: [],
  });
  if (search.phase === 'done' && last.flyers !== search.flyers)
    setLast({ presetId, flyers: search.flyers });
  const flyers =
    search.phase === 'done' ? search.flyers : last.presetId === presetId ? last.flyers : [];
  return { flyers, running: search.phase === 'running' };
}

/** La ricerca riparte da sola, poco dopo l'ultima modifica. */
function useLiveSearch(key: string | null, blocked: boolean, start: () => void) {
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });
  useEffect(() => {
    if (key === null || blocked) return;
    const timer = setTimeout(() => startRef.current(), 250);
    return () => clearTimeout(timer);
  }, [key, blocked]);
}

/** In quanti volantini cerco, e quanti mancano. */
function SearchStatus({ running, onGoToFlyers }: { running: boolean; onGoToFlyers: () => void }) {
  const { flyers } = useVolantini();
  const list = flyers.data?.flyers ?? [];
  const read = list.filter((f) => f.status === 'downloaded' && f.skippedFromPage === null).length;
  const toRead = list.filter((f) => !f.expired && f.status !== 'downloaded').length;
  return (
    <p
      aria-live="polite"
      className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm"
    >
      {running && <Spinner />}
      Offerte di {read} volantin{read === 1 ? 'o' : 'i'} della spesa già letti.
      {toRead > 0 && (
        <Button variant="link" size="sm" className="h-auto p-0" onClick={onGoToFlyers}>
          {toRead} ancora da leggere
        </Button>
      )}
    </p>
  );
}

export function Offerte({
  onEditPreset,
  onNewPreset,
  onGoToFlyers,
}: {
  onEditPreset: (id: string) => void;
  onNewPreset: () => void;
  onGoToFlyers: () => void;
}) {
  const v = useVolantini();
  const { active, place, searchBlocker, downloaded } = v;
  const key = active
    ? JSON.stringify([active.id, active.retailers, active.products, placeKey(place), downloaded])
    : null;
  useLiveSearch(key, searchBlocker !== null, v.startSearch);
  const { flyers, running } = useShownFlyers(active?.id ?? null);
  const rows = useMemo(() => rowsOf(flyers), [flyers]);
  const queries = useMemo(() => active?.products.map((p) => p.name) ?? [], [active]);
  const groups = useMemo(() => resultGroups(rows, queries, NO_FILTER), [rows, queries]);

  if (!active)
    return (
      <div className="grid max-w-prose justify-items-start gap-3">
        <p>
          Un preset è un elenco di negozi e di prodotti da cercare nei loro volantini: per esempio
          «Spesa della settimana» o «Detersivi».
        </p>
        <Button onClick={onNewPreset}>
          <Plus /> Crea il primo preset
        </Button>
      </div>
    );

  return (
    <div className="grid max-w-4xl gap-8">
      <SearchSetup onEditPreset={onEditPreset} onNewPreset={onNewPreset} />
      {searchBlocker === null && active.products.length > 0 && (
        <div className="grid gap-10">
          <SearchStatus running={running} onGoToFlyers={onGoToFlyers} />
          {groups.map((g) => (
            <QueryResults key={g.query} query={g.query} rows={g.rows} />
          ))}
        </div>
      )}
      {active.products.length === 0 && (
        <p className="text-muted-foreground">
          Aggiungi un prodotto qui sopra per vedere le offerte nei volantini.
        </p>
      )}
    </div>
  );
}
