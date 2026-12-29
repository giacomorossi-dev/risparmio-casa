// La lista della spesa: uno scontrino per insegna, con tutti i prodotti
// scelti dai suoi volantini attivi e quanto resta da spendere.

import {
  groupByCategory,
  isExpired,
  itemKey,
  lineCents,
  type ProductCategory,
  type ShoppingItem,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import { cn } from '@rc/ui/lib/utils';
import { ShoppingCart, X } from 'lucide-react';
import { useId, useState } from 'react';
import { StockInDialog } from '../../dispensa/components/StockInDialog.tsx';
import type { Bought } from '../../dispensa/lib/stockIn.ts';
import type { StoreRef } from '../../dispensa/lib/stores.ts';
import { CategoryBadge, NO_CATEGORY } from '../components/CategoryBadge.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { PageLink } from '../components/PageLink.tsx';
import { DISPLAY, Price } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { dayMonth } from '../lib/dates.ts';
import { comma, euro } from '../lib/price.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { CloseShopDialog } from './CloseShopDialog.tsx';

/** Arrotondato riga per riga come gli acquisti. */
const toSpend = (items: ShoppingItem[]) =>
  items.reduce((sum, i) => sum + (i.purchased ? 0 : lineCents(i.quantity, i.price ?? 0)), 0) / 100;

const byShop = (items: ShoppingItem[]): [string, ShoppingItem[]][] => {
  const groups = new Map<string, ShoppingItem[]>();
  for (const i of items) groups.set(i.flyerName, [...(groups.get(i.flyerName) ?? []), i]);
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'it'));
};

function Item({ item }: { item: ShoppingItem }) {
  const { shopping } = useVolantini();
  const key = itemKey(item);
  const until = dayMonth(item.validUntil);
  const expired = isExpired(item.validUntil);
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-2">
      <Checkbox
        className="mt-0.5"
        checked={item.purchased}
        aria-label={`Preso: ${item.productName}`}
        onCheckedChange={(checked) => shopping.setPurchased(key, checked)}
      />
      <div className="grid min-w-0 gap-1">
        <div
          className={cn(
            'flex items-baseline gap-2',
            item.purchased && 'text-muted-foreground line-through',
          )}
        >
          <span className="min-w-0 text-sm leading-snug">{item.productName}</span>
          <span aria-hidden className="vl-dots" />
          {item.quantity !== 1 && (
            <span className="shrink-0 text-sm tabular-nums">{comma(item.quantity)} ×</span>
          )}
          <Price value={item.price} size="sm" />
        </div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs">
          <PageLink
            flyerUrl={item.flyerUrl}
            page={item.page}
            shop={item.flyerName}
            title={item.flyerTitle && calmTitle(item.flyerTitle)}
          />
          {until &&
            (expired ? (
              <span className="text-destructive">scaduto il {until}</span>
            ) : (
              <span>fino al {until}</span>
            ))}
          <button
            type="button"
            onClick={() => shopping.remove(key)}
            className="hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm outline-none focus-visible:ring-2"
          >
            <X className="size-3" /> Togli
            <span className="sr-only"> {item.productName}</span>
          </button>
        </div>
      </div>
    </li>
  );
}

/** Le voci di una categoria nello scontrino, sotto un'intestazione piccola. */
function CategoryGroup({
  category,
  items,
}: {
  category: ProductCategory | null;
  items: ShoppingItem[];
}) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset è per i moduli; qui è un gruppo di voci col suo titolo
    <div role="group" aria-labelledby={id} className="grid gap-3">
      <h4 id={id} className="text-muted-foreground flex items-center gap-1 text-xs font-semibold">
        <CategoryBadge category={category} className="[&>span]:size-5" />
        {category?.name ?? NO_CATEGORY}
      </h4>
      <ul className="grid gap-4">
        {items.map((i) => (
          <Item key={itemKey(i)} item={i} />
        ))}
      </ul>
    </div>
  );
}

function Receipt({
  shop,
  items,
  onBought,
}: {
  shop: string;
  items: ShoppingItem[];
  onBought: (bought: Bought[], announce: () => void, store: StoreRef) => void;
}) {
  const { catalog, categories } = useVolantini();
  const slug = items.find((i) => i.retailerSlug)?.retailerSlug;
  const retailer = slug ? catalog.bySlug.get(slug) : undefined;
  const left = items.filter((i) => !i.purchased).length;
  const [closing, setClosing] = useState(false);
  // Senza nessuna voce con categoria lo scontrino è com'era, senza intestazioni.
  const groups = groupByCategory(items, (i) => i.query, categories);
  return (
    <div className="vl-receipt-shadow">
      <section aria-label={`Lista ${shop}`} className="vl-receipt grid gap-4 px-5 pt-5">
        <header className="grid justify-items-center gap-2 border-b-2 border-dashed pb-4 text-center">
          {retailer && <RetailerLogo r={retailer} className="size-9" />}
          <h3 className={cn(DISPLAY, 'text-3xl leading-none font-bold')}>{shop}</h3>
          <p className="text-muted-foreground text-xs">
            {left === 0 ? 'Tutto preso' : `${left} da prendere su ${items.length}`}
          </p>
        </header>
        {groups.length === 1 && groups[0]?.category === null ? (
          <ul className="grid gap-4">
            {items.map((i) => (
              <Item key={itemKey(i)} item={i} />
            ))}
          </ul>
        ) : (
          <div className="grid gap-5">
            {groups.map((g) => (
              <CategoryGroup key={g.category?.id ?? ''} category={g.category} items={g.items} />
            ))}
          </div>
        )}
        <footer className="flex items-baseline gap-2 border-t-2 border-dashed pt-3">
          <span className={cn(DISPLAY, 'text-xl font-semibold')}>Da spendere</span>
          <span aria-hidden className="vl-dots" />
          <span className={cn(DISPLAY, 'text-2xl font-bold tabular-nums')}>
            {euro(toSpend(items))}
          </span>
        </footer>
        <Button className="mb-5" onClick={() => setClosing(true)}>
          Ho fatto la spesa
        </Button>
      </section>
      {closing && (
        <CloseShopDialog
          shop={shop}
          items={items}
          forced={false}
          onDone={(bought, announce) => {
            setClosing(false);
            if (bought.length > 0)
              onBought(bought, announce, { name: shop, ...(slug && { retailerSlug: slug }) });
          }}
          onCancel={() => setClosing(false)}
        />
      )}
    </div>
  );
}

export function ShoppingTab({ onGoToOffers }: { onGoToOffers: () => void }) {
  const { shopping } = useVolantini();
  // Gli acquisti dell'ultima spesa, da mettere in dispensa. Sta qui e non nello scontrino:
  // chiusa la spesa lo scontrino può sparire (tutto preso), e la lista restare vuota. Fuori
  // dai due rami: passando da lista vuota a piena (o al contrario) la finestra non si
  // rimonta, e tiene scelte e id del carico. Una finestra per ogni spesa (`key`).
  // L'avviso della spesa aspetta che la finestra si chiuda: sotto di lei non si userebbe.
  const [stockIn, setStockIn] = useState<{
    key: number;
    bought: Bought[];
    announce: () => void;
    store: StoreRef;
  } | null>(null);
  const onBought = (bought: Bought[], announce: () => void, store: StoreRef) =>
    setStockIn((cur) => ({ key: (cur?.key ?? 0) + 1, bought, announce, store }));
  return (
    <>
      {stockIn && (
        <StockInDialog
          key={stockIn.key}
          bought={stockIn.bought}
          store={stockIn.store}
          onClose={() => {
            setStockIn(null);
            stockIn.announce();
          }}
        />
      )}
      {shopping.items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="La lista è vuota"
          actions={
            <Button variant="outline" onClick={onGoToOffers}>
              Vai alle offerte
            </Button>
          }
        >
          Nelle offerte, premi Aggiungi accanto al prezzo che ti interessa.
        </EmptyState>
      ) : (
        <Receipts onBought={onBought} />
      )}
    </>
  );
}

/** Gli scontrini, uno per negozio, col totale da spendere. */
function Receipts({
  onBought,
}: {
  onBought: (bought: Bought[], announce: () => void, store: StoreRef) => void;
}) {
  const { shopping } = useVolantini();
  const { items } = shopping;
  const purchased = items.some((i) => i.purchased);
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground text-sm">
          Uno scontrino per negozio, con i prodotti di tutti i suoi volantini. In tutto da spendere:{' '}
          <span className="text-foreground font-semibold">{euro(toSpend(items))}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {purchased && (
            <Button variant="outline" size="sm" onClick={() => shopping.removePurchased(null)}>
              Togli quelli presi
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] items-start gap-8">
        {byShop(items).map(([shop, list]) => (
          <Receipt key={shop} shop={shop} items={list} onBought={onBought} />
        ))}
      </div>
    </div>
  );
}
