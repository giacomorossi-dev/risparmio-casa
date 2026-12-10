// One line per searched product: its lowest price and where. Tapping a line
// goes to that product's offers.

import type { Retailer } from '@rc/dc/model';
import { flyerLabel, formatPrice, type RowData } from '@rc/dc/model';
import { Avatar, AvatarFallback, AvatarImage } from '@rc/ui/components/avatar';
import { useId } from 'react';
import { cheapestFlyers, type ProductGroup } from '../lib/results.ts';
import { retailerInitials } from '../lib/retailers.ts';

interface Props {
  groups: ProductGroup[];
  bySlug: ReadonlyMap<string, Retailer>;
  /** While the search runs, a product without offers may still get some. */
  running: boolean;
  onJump: (index: number) => void;
}

/** Flyers named on a line; the others at the same price become "+N". */
const NAMED = 2;

const FlyerName = ({ r, bySlug }: { r: RowData; bySlug: ReadonlyMap<string, Retailer> }) => {
  const logo = r.retailerSlug ? bySlug.get(r.retailerSlug)?.imageUrl : null;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Avatar size="sm">
        {logo && <AvatarImage src={logo} alt="" />}
        <AvatarFallback>{retailerInitials(r.flyerName)}</AvatarFallback>
      </Avatar>
      <span className="truncate">{flyerLabel(r.flyerName, r.flyerTitle)}</span>
    </span>
  );
};

export const ResultsSummary = ({ groups, bySlug, running, onJump }: Props) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h3 id={id} className="font-medium text-sm">
        Riepilogo
      </h3>
      <ul className="divide-y rounded-lg border">
        {groups.map((g, i) => {
          const flyers = cheapestFlyers(g);
          return (
            <li key={g.query}>
              <button
                type="button"
                onClick={() => onJump(i)}
                className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-2 text-left text-sm transition-colors hover:bg-muted sm:grid-cols-[minmax(0,12rem)_5rem_minmax(0,1fr)]"
              >
                <span className="truncate font-medium">{g.query || 'Altri prodotti'}</span>
                {g.best === null ? (
                  <span className="text-right text-muted-foreground sm:col-span-2 sm:text-left">
                    {g.rows.length > 0
                      ? 'senza prezzo'
                      : running
                        ? 'nessuna offerta per ora'
                        : 'nessuna offerta'}
                  </span>
                ) : (
                  <>
                    <span className="whitespace-nowrap text-right font-medium sm:text-left">
                      {formatPrice(g.best)}
                    </span>
                    <span className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground sm:col-span-1">
                      {flyers.slice(0, NAMED).map((r) => (
                        <FlyerName key={r.flyerUrl} r={r} bySlug={bySlug} />
                      ))}
                      {flyers.length > NAMED && <span>+{flyers.length - NAMED}</span>}
                    </span>
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
