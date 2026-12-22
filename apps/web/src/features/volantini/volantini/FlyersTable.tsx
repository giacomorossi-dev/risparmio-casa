// L'elenco della scheda Volantini: in tabella sul computer (da `lg`: sotto, le
// colonne non ci stanno), in righe compatte sul telefono e sul tablet (nel DOM
// c'è solo una delle due). Ogni volantino ha prima il titolo con la miniatura,
// poi il negozio, la scadenza, quanti prodotti ha trovato, lo stato (solo se
// c'è qualcosa da dire) e l'azione che serve.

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
import { useMemo, useState } from 'react';

import { OpenLink } from '../components/PageLink.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { ServerText } from '../components/ServerText.tsx';
import { ariaSort, type SortDirection, SortHeader } from '../components/SortHeader.tsx';
import { dayMonth } from '../lib/dates.ts';
import {
  actionFor,
  type FlyerSort,
  flyerStatus,
  hasProductCount,
  isSkipped,
  productsText,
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
} as const;

interface Props {
  /** Già filtrati per negozio e stato: l'ordine lo decide l'elenco. */
  flyers: readonly SavedFlyer[];
  actions: FlyersState;
}

const PILL = 'rounded-sm px-1.5 py-0.5 font-semibold';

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
    <div className={cn(inline ? 'flex items-center gap-1.5' : 'grid justify-items-start gap-1')}>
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

/** La copertina in piccolo: apre il volantino, ma per tastiera e lettori di schermo il link è "Apri". */
function Thumb({ f, className }: { f: SavedFlyer; className?: string }) {
  return (
    <span className="block">
      {/* biome-ignore lint/a11y/useAnchorContent: doppione di "Apri" per chi clicca la copertina; tastiera e lettori di schermo hanno "Apri". */}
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

function Shop({ f, className }: { f: SavedFlyer; className?: string }) {
  const { catalog } = useVolantini();
  const retailer = f.retailerSlug ? catalog.bySlug.get(f.retailerSlug) : undefined;
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5', className)}>
      {retailer && <RetailerLogo r={retailer} className="size-4" />}
      <span className="truncate">{f.retailerName}</span>
    </span>
  );
}

/** Il titolo e, sotto, da che pagina è stato saltato (sul telefono lo dice lo stato) o perché la lettura non è riuscita. */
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
    <div className="grid min-w-0 gap-0.5">
      {/* wrap-anywhere: anche una parola lunghissima va a capo, e non allarga la tabella. */}
      <p className={cn('leading-snug font-medium wrap-anywhere', className)}>
        {calmTitle(f.title ?? f.retailerName)}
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

const Open = ({ f }: { f: SavedFlyer }) => (
  <OpenLink href={f.url} label={`Apri il volantino ${nameOf(f)}`} />
);

/** Leggi, Annulla, Riprova o Leggi comunque: quella che serve, se serve. */
function ActionButton({ f, actions }: { f: SavedFlyer; actions: FlyersState }) {
  const action = actionFor(f);
  if (!action) return null;
  const run = () => {
    if (action === 'cancel') actions.cancel(f.id);
    else if (action === 'readAll') actions.readAll(f.id);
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
  const [sort, setSort] = useState<FlyerSort>({ key: 'negozio', desc: false });
  const rows = useMemo(() => sortFlyers(flyers, sort), [flyers, sort]);
  const sorted = (key: FlyerSort['key']): SortDirection =>
    sort.key === key && (sort.desc ? 'desc' : 'asc');
  // La stessa colonna si inverte; un'altra parte dal crescente.
  const flip = (key: FlyerSort['key']) =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: false }));
  return (
    <Table aria-label="Volantini">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {/* Come le intestazioni che ordinano, che sono pulsanti piccoli. */}
          <TableHead className="text-[0.8rem]">Volantino</TableHead>
          <TableHead aria-sort={ariaSort(sorted('negozio'))}>
            <SortHeader label="Negozio" sorted={sorted('negozio')} onSort={() => flip('negozio')} />
          </TableHead>
          <TableHead aria-sort={ariaSort(sorted('scadenza'))}>
            <SortHeader
              label="Fino al"
              sorted={sorted('scadenza')}
              onSort={() => flip('scadenza')}
            />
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
            <TableCell className="min-w-48 py-1.5 whitespace-normal">
              <div className="flex items-center gap-3">
                <Thumb f={f} className="w-9" />
                <Title f={f} />
              </div>
            </TableCell>
            <TableCell>
              {/* max-w sul contenuto: su una cella di tabella non vale. */}
              <Shop f={f} className="max-w-48" />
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
                <Open f={f} />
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
  const rows = useMemo(() => sortFlyers(flyers, { key: 'negozio', desc: false }), [flyers]);
  return (
    <ul aria-label="Volantini" className="divide-y border-y">
      {rows.map((f) => {
        const until = dayMonth(f.expiresOn);
        return (
          <li key={f.id} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 py-2">
            <Thumb f={f} className="w-9" />
            <div className="grid min-w-0 gap-0.5">
              <div className="flex items-start justify-between gap-3">
                <Title f={f} className="text-sm" skipLine={false} />
                <span className="shrink-0 text-sm">
                  <Open f={f} />
                </span>
              </div>
              <p className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs">
                <Shop f={f} />
                {until && !f.expired && (
                  <span className="shrink-0 tabular-nums">· fino al {until}</span>
                )}
                {/* Zero no: lo dice lo stato («Nessun prodotto», «Non è spesa»…). */}
                {hasProductCount(f) && f.productCount > 0 && (
                  <span className="shrink-0 tabular-nums">· {productsText(f.productCount)}</span>
                )}
              </p>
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

export function FlyersTable(props: Props) {
  return useWide('lg') ? <Wide {...props} /> : <Narrow {...props} />;
}
