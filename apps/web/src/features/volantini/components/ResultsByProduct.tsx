// The results, one group per searched product: where it costs least first.

import {
  flyerLabel,
  formatDate,
  formatPrice,
  isExpired,
  itemKey,
  type RowData,
} from '@rc/dc/model';
import { Badge } from '@rc/ui/components/badge';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@rc/ui/components/item';
import { cn } from '@rc/ui/lib/utils';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import type { ProductGroup, ResultFilter } from '../lib/results.ts';
import { CartButton } from './CartButton.tsx';
import { PageLink } from './PageLink.tsx';

interface Props {
  groups: ProductGroup[];
  /** Offers in the chosen flyers, before the text filter. */
  total: number;
  filter: ResultFilter;
  onFilterChange: (filter: ResultFilter) => void;
  /** The id of each group's title, for the summary to jump to. */
  groupId: (index: number) => string;
  /** While the search runs, a product without offers may still get some. */
  running: boolean;
  isInCart: (row: RowData) => boolean;
  onToggleCart: (row: RowData) => void;
}

/** Offers shown in a group before "Mostra tutte". */
const SHOWN = 5;

const offers = (n: number) => `${n} offert${n === 1 ? 'a' : 'e'}`;

/** The flyer a product is in: its cover, "Conad · BIS", a link to it. */
const FlyerLink = ({ r }: { r: RowData }) => {
  const name = flyerLabel(r.flyerName, r.flyerTitle);
  const cover = r.flyerImage && (
    <img
      src={r.flyerImage}
      alt=""
      loading="lazy"
      className="bg-muted h-8 w-6 shrink-0 rounded-sm object-cover object-top"
    />
  );
  return r.flyerUrl ? (
    <a
      href={r.flyerUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 hover:underline"
    >
      {cover}
      {name}
      <ExternalLink className="h-3 w-3 shrink-0" />
    </a>
  ) : (
    <span className="inline-flex items-center gap-1.5">
      {cover}
      {name}
    </span>
  );
};

interface GroupProps extends Pick<Props, 'running' | 'isInCart' | 'onToggleCart'> {
  group: ProductGroup;
  id: string;
}

function Group({ group, id, running, isInCart, onToggleCart }: GroupProps) {
  const [all, setAll] = useState(false);
  const { rows, best } = group;
  const shown = all ? rows : rows.slice(0, SHOWN);
  // One priced offer has nothing to be cheaper than.
  const compared = rows.filter((r) => r.price !== null).length > 1;
  // Stable keys, so filtering moves rows instead of reloading their images.
  const seen = new Map<string, number>();
  const keyOf = (r: RowData) => {
    const key = itemKey(r);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return `${key}#${n}`;
  };
  return (
    <section aria-labelledby={id} className="grid gap-2">
      {/* The summary scrolls here and moves the focus, clear of the top bar. */}
      <h3 id={id} tabIndex={-1} className="scroll-mt-40 font-semibold outline-none sm:scroll-mt-20">
        {group.query || 'Altri prodotti'}{' '}
        <span className="text-muted-foreground font-normal">
          ·{' '}
          {rows.length > 0
            ? offers(rows.length)
            : running
              ? 'nessuna offerta per ora'
              : 'nessuna offerta'}
        </span>
      </h3>
      {rows.length > 0 && (
        <ul className="grid gap-2">
          {shown.map((r) => (
            <li key={keyOf(r)}>
              <Item
                size="sm"
                variant="outline"
                className={cn(isExpired(r.validUntil) && 'opacity-50')}
              >
                {r.productImage && (
                  <ItemMedia variant="image">
                    <img src={r.productImage} alt="" loading="lazy" />
                  </ItemMedia>
                )}
                <ItemContent>
                  <ItemTitle>{r.productName}</ItemTitle>
                  <ItemDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {compared && r.price === best && (
                      <Badge className="bg-emerald-600 text-white">Prezzo più basso</Badge>
                    )}
                    <FlyerLink r={r} />
                    <PageLink flyerUrl={r.flyerUrl} page={r.page} />
                    <span>scade {r.validUntil ? formatDate(r.validUntil) : '—'}</span>
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  <span className="font-medium whitespace-nowrap">
                    {r.price === null ? '—' : formatPrice(r.price)}
                  </span>
                  <CartButton inList={isInCart(r)} onToggle={() => onToggleCart(r)} />
                </ItemActions>
              </Item>
            </li>
          ))}
        </ul>
      )}
      {rows.length > SHOWN && (
        <Button
          variant="ghost"
          size="sm"
          className="justify-self-start"
          onClick={() => setAll(!all)}
        >
          {all ? 'Mostra meno' : `Mostra tutte (${rows.length})`}
        </Button>
      )}
    </section>
  );
}

export const ResultsByProduct = ({
  groups,
  total,
  filter,
  onFilterChange,
  groupId,
  ...groupProps
}: Props) => {
  if (total === 0) return null;

  const shown = groups.reduce((n, g) => n + g.rows.length, 0);
  const count = `${shown} prodott${shown === 1 ? 'o' : 'i'}${
    shown !== total ? ` di ${total}` : ''
  }`;

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Cerca prodotto o volantino..."
          aria-label="Filtra i risultati"
          value={filter.text}
          onChange={(e) => onFilterChange({ ...filter, text: e.target.value })}
          className="max-w-xs"
        />
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={filter.hideExpired}
            onChange={(e) => onFilterChange({ ...filter, hideExpired: e.target.checked })}
            className="accent-foreground h-4 w-4"
          />
          Nascondi scaduti
        </label>
        <span className="text-muted-foreground ml-auto text-xs" aria-live="polite">
          {count}
        </span>
      </div>

      {groups.length === 0 ? (
        <div className="text-muted-foreground py-10 text-center text-sm">
          Nessun risultato per i filtri attivi
        </div>
      ) : (
        <div className="grid gap-5">
          {groups.map((g, i) => (
            <Group key={g.query} group={g} id={groupId(i)} {...groupProps} />
          ))}
        </div>
      )}
    </div>
  );
};
