// I volantini di un'insegna nella scheda Volantini (`ShopFlyers`, il riquadro
// destro o, sotto `lg`, al posto dell'elenco delle insegne): in tabella sul
// computer, in righe compatte sul telefono e sul tablet (nel DOM c'è solo una
// delle due). Ogni volantino ha il titolo con la miniatura, la scadenza, quanti
// prodotti ha trovato, lo stato (solo se c'è qualcosa da dire) e l'azione che
// serve. Ordinati per scadenza, gli scaduti in fondo.

import { flyerLabel, type SavedFlyer } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@rc/ui/components/table';
import { cn } from '@rc/ui/lib/utils';
import { useId, useMemo, useState } from 'react';

import { type DetailPane, PaneHeader } from '../components/GroupPanes.tsx';
import { FlyerLink } from '../components/PageLink.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { ServerText } from '../components/ServerText.tsx';
import { ariaSort, type SortDirection, SortHeader } from '../components/SortHeader.tsx';
import { dayMonth } from '../lib/dates.ts';
import {
  actionFor,
  type FlyerSort,
  flyerStatus,
  flyersText,
  hasProductCount,
  isSkipped,
  productsText,
  type ShopGroup,
  sortFlyers,
} from '../lib/flyers.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import type { FlyersState } from '../lib/useFlyers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { useWide } from '../lib/useWide.ts';

const ACTION_LABEL = {
  download: 'Leggi',
  cancel: 'Annulla',
  retry: 'Riprova',
  readAll: 'Leggi comunque',
  reread: 'Rileggi',
} as const;

interface Props {
  /** Quelli di un'insegna, già filtrati per stato: l'ordine lo decide l'elenco. */
  flyers: readonly SavedFlyer[];
  actions: FlyersState;
}

const PILL = 'rounded-sm px-2 py-1 leading-none font-semibold';

/** Giallo i saltati, rosso la coda, in rosso il testo degli errori, spenti scaduti e da leggere. */
function statusTone(f: SavedFlyer): string {
  if (f.status === 'downloading' || f.status === 'queued')
    return cn(PILL, 'bg-primary text-primary-foreground');
  if (f.expired) return 'text-muted-foreground';
  if (isSkipped(f)) return cn(PILL, 'bg-(--vl-yellow) text-(--vl-yellow-text)');
  if (f.status === 'error') return 'text-destructive font-medium';
  if (f.status === 'downloaded') return 'text-foreground';
  return 'text-muted-foreground';
}

/** Sul telefono la barra sta accanto alla parola, per non allungare la riga. */
function Status({ f, inline = false }: { f: SavedFlyer; inline?: boolean }) {
  const text = flyerStatus(f);
  if (text === null) return null;
  const total = f.pagesTotal;
  const pct = total ? Math.round((f.pagesRead / total) * 100) : 0;
  return (
    <div className={cn(inline ? 'flex items-center gap-2' : 'grid justify-items-start gap-1')}>
      <span className={cn('text-xs whitespace-nowrap', statusTone(f))}>{text}</span>
      {/* Sul telefono da che pagina è saltato sta qui, non in una riga sua: «Non è spesa da pag. 4». */}
      {inline && isSkipped(f) && (
        <span className="text-muted-foreground text-xs whitespace-nowrap">
          da pag. {f.skippedFromPage}
        </span>
      )}
      {f.status === 'downloading' && (
        <div
          role="progressbar"
          aria-label={`Pagine lette di ${f.retailerName}`}
          aria-valuemin={0}
          aria-valuemax={total ?? 0}
          aria-valuenow={f.pagesRead}
          className={cn('bg-muted h-1 overflow-hidden rounded-full', inline ? 'w-12' : 'w-24')}
        >
          <div className="bg-primary h-full" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

/** La copertina in piccolo: apre il volantino, ma per tastiera e lettori di schermo il link è il titolo. */
function Thumb({ f, className }: { f: SavedFlyer; className?: string }) {
  return (
    <span className="block">
      {/* biome-ignore lint/a11y/useAnchorContent: doppione del titolo per chi clicca la copertina; tastiera e lettori di schermo hanno il titolo. */}
      <a href={f.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden>
        <img
          src={f.imageUrl}
          alt=""
          loading="lazy"
          className={cn(
            // max-w-none: con il max-width: 100% di Tailwind la tabella stretta la schiaccerebbe.
            'bg-muted aspect-[3/4] max-w-none rounded-sm border object-cover object-top',
            (isSkipped(f) || f.expired) && 'opacity-45 grayscale',
            className,
          )}
        />
      </a>
    </span>
  );
}

/**
 * Il titolo, che apre il volantino (senza titolo, il nome del negozio), e sotto da che pagina è
 * stato saltato (sul telefono lo dice lo stato) o perché la lettura non è riuscita.
 */
function Title({
  f,
  className,
  skipLine = true,
}: {
  f: SavedFlyer;
  className?: string;
  skipLine?: boolean;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      {/* Va a capo anche una parola lunghissima (wrap-anywhere), e non allarga la tabella. */}
      <p className={cn('leading-snug font-medium', className)}>
        <FlyerLink
          href={f.url}
          title={calmTitle(f.title ?? f.retailerName)}
          where={f.title ? `volantino ${f.retailerName}` : 'volantino'}
        />
      </p>
      {skipLine && isSkipped(f) && (
        <p className="text-muted-foreground text-xs">saltato da pag. {f.skippedFromPage}</p>
      )}
      {f.status === 'error' && !f.expired && f.error && (
        <p className="text-destructive text-xs">
          <ServerText text={f.error} />
        </p>
      )}
    </div>
  );
}

const nameOf = (f: SavedFlyer) => flyerLabel(f.retailerName, f.title ?? undefined);

/** Leggi, Annulla, Riprova, Leggi comunque o Rileggi: quella che serve, se serve. */
function ActionButton({ f, actions }: { f: SavedFlyer; actions: FlyersState }) {
  const action = actionFor(f);
  if (!action) return null;
  const run = () => {
    if (action === 'cancel') actions.cancel(f.id);
    else if (action === 'readAll' || action === 'reread') actions.readAll(f.id);
    else actions.download([f.id]);
  };
  return (
    <Button
      size="xs"
      variant="outline"
      aria-label={`${ACTION_LABEL[action]} ${nameOf(f)}`}
      onClick={run}
    >
      {ACTION_LABEL[action]}
    </Button>
  );
}

function Wide({ flyers, actions }: Props) {
  // Un'insegna sola: si ordina per scadenza, nei due versi.
  const [sort, setSort] = useState<FlyerSort>({ key: 'scadenza', desc: false });
  const rows = useMemo(() => sortFlyers(flyers, sort), [flyers, sort]);
  const sorted: SortDirection = sort.desc ? 'desc' : 'asc';
  const flip = () => setSort((s) => ({ key: 'scadenza', desc: !s.desc }));
  return (
    <Table aria-label="Volantini">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {/* Come le intestazioni che ordinano, che sono pulsanti piccoli. */}
          <TableHead className="text-[0.8rem]">Volantino</TableHead>
          <TableHead aria-sort={ariaSort(sorted)}>
            <SortHeader label="Fino al" sorted={sorted} onSort={flip} />
          </TableHead>
          <TableHead className="text-right text-[0.8rem]">Prodotti</TableHead>
          <TableHead className="text-[0.8rem]">Stato</TableHead>
          <TableHead>
            <span className="sr-only">Azioni</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((f) => (
          <TableRow key={f.id}>
            {/* La copertina accanto al titolo: in una colonna sua, per i lettori di schermo sarebbe vuota. */}
            <TableCell className="min-w-48 py-2 whitespace-normal">
              <div className="flex items-center gap-3">
                <Thumb f={f} className="w-9" />
                <Title f={f} />
              </div>
            </TableCell>
            <TableCell className={cn('tabular-nums', f.expired && 'text-muted-foreground')}>
              {dayMonth(f.expiresOn) ?? '—'}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {hasProductCount(f) ? f.productCount : '—'}
            </TableCell>
            <TableCell>
              <Status f={f} />
            </TableCell>
            <TableCell>
              <div className="flex items-center justify-end gap-3 text-sm">
                <ActionButton f={f} actions={actions} />
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Narrow({ flyers, actions }: Props) {
  const rows = useMemo(() => sortFlyers(flyers, { key: 'scadenza', desc: false }), [flyers]);
  return (
    <ul aria-label="Volantini" className="divide-y border-y">
      {rows.map((f) => {
        const until = dayMonth(f.expiresOn);
        // Zero prodotti no: lo dice lo stato («Nessun prodotto», «Non è spesa»…).
        const about = [
          until && !f.expired && `fino al ${until}`,
          hasProductCount(f) && f.productCount > 0 && productsText(f.productCount),
        ].filter(Boolean);
        return (
          <li key={f.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 py-2">
            <Thumb f={f} className="w-9" />
            <div className="grid min-w-0 gap-1">
              <Title f={f} className="text-sm" skipLine={false} />
              {about.length > 0 && (
                <p className="text-muted-foreground text-xs tabular-nums">{about.join(' · ')}</p>
              )}
              {/* Lo stato e l'azione, solo se c'è qualcosa da dire o da fare: un letto sta in due
                  righe. Spazi stretti: a 360 px «Non è spesa da pag. 4» e «Leggi comunque» ci stanno. */}
              {(flyerStatus(f) !== null || actionFor(f) !== null) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Status f={f} inline />
                  <span className="ml-auto">
                    <ActionButton f={f} actions={actions} />
                  </span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function FlyersTable(props: Props) {
  return useWide('lg') ? <Wide {...props} /> : <Narrow {...props} />;
}

/** I volantini di un'insegna: il titolo (col ritorno all'elenco, quando sta al suo posto) e l'elenco. */
export function ShopFlyers({
  group,
  pane,
  actions,
}: {
  group: ShopGroup;
  pane: DetailPane;
  actions: FlyersState;
}) {
  const { catalog } = useVolantini();
  const id = useId();
  const retailer = group.retailerSlug ? catalog.bySlug.get(group.retailerSlug) : undefined;
  return (
    <section aria-labelledby={id} className="grid min-w-0 content-start gap-2">
      <PaneHeader
        id={id}
        title={group.name}
        mark={retailer && <RetailerLogo r={retailer} className="size-6" />}
        count={flyersText(group.flyers.length)}
        label="Negozi"
        backLabel="Torna ai negozi"
        onBack={pane.onBack}
        focusTitle={pane.focusTitle}
      />
      <FlyersTable flyers={group.flyers} actions={actions} />
    </section>
  );
}
