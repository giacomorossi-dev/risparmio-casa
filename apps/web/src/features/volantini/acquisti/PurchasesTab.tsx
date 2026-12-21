// Gli acquisti registrati con «Ho fatto la spesa»: uno scontrino per spesa
// (stesso giorno, stessa insegna), con il totale. Ogni riga si può correggere
// (data, quantità, prezzo pagato) o cancellare.

import {
  lineCents,
  localDay,
  type Purchase,
  type PurchasePatch,
  parsePaidPrice,
  parseQuantity,
  shoppingTrips,
  type Trip,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { useId, useState } from 'react';
import { PageLink } from '../components/PageLink.tsx';
import { DISPLAY } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

const LONG_DAY = new Intl.DateTimeFormat('it-IT', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const LONG_DAY_YEAR = new Intl.DateTimeFormat('it-IT', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** "sabato 19 dicembre", con l'anno se non è quello in corso. */
function longDay(iso: string): string {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return (y === new Date().getFullYear() ? LONG_DAY : LONG_DAY_YEAR).format(date);
}

const comma = (n: number) => String(n).replace('.', ',');

/** "1,50", ma "1,235" se ha più decimali: correggendo altro, il prezzo non si arrotonda. */
const priceText = (n: number) =>
  Number(n.toFixed(2)) === n ? n.toFixed(2).replace('.', ',') : comma(n);

/** Il modulo di correzione: manda solo i campi cambiati. */
function EditForm({ purchase, onClose }: { purchase: Purchase; onClose: () => void }) {
  const { purchases } = useVolantini();
  const id = useId();
  const [day, setDay] = useState(purchase.day);
  const [quantity, setQuantity] = useState(comma(purchase.quantity));
  const [price, setPrice] = useState(priceText(purchase.paidPrice));
  const [busy, setBusy] = useState(false);

  const q = parseQuantity(quantity);
  const p = parsePaidPrice(price);
  const today = localDay(new Date());
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(day);
  // Una spesa non si fa domani: il giorno è quello in cui si è comprato.
  const future = isDay && day > today;
  const valid = isDay && !future && q !== null && p !== null;

  const save = async () => {
    if (!valid) return;
    const patch: PurchasePatch = {};
    if (day !== purchase.day) patch.day = day;
    if (q !== purchase.quantity) patch.quantity = q;
    if (p !== purchase.paidPrice) patch.paidPrice = p;
    if (Object.keys(patch).length === 0) return onClose();
    setBusy(true);
    const done = await purchases.update(purchase.id, patch);
    setBusy(false);
    if (done) onClose();
  };

  return (
    <form
      className="bg-muted/50 grid gap-3 rounded-md p-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex flex-wrap gap-3">
        <div className="grid gap-1">
          <Label htmlFor={`${id}-day`}>Data</Label>
          <Input
            id={`${id}-day`}
            type="date"
            className="w-40"
            value={day}
            max={today}
            aria-invalid={!isDay || future}
            aria-describedby={future ? `${id}-future` : undefined}
            onChange={(e) => setDay(e.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-qty`}>Quantità</Label>
          <Input
            id={`${id}-qty`}
            inputMode="decimal"
            className="w-20 tabular-nums"
            value={quantity}
            aria-invalid={q === null}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor={`${id}-price`}>Prezzo a pezzo</Label>
          <Input
            id={`${id}-price`}
            inputMode="decimal"
            className="w-24 tabular-nums"
            value={price}
            aria-invalid={p === null}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
      </div>
      {future && (
        <p id={`${id}-future`} className="text-destructive text-sm">
          La data non può essere dopo oggi.
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!valid || busy}>
          {busy && <Spinner />}
          Salva
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={busy}>
          Annulla
        </Button>
      </div>
    </form>
  );
}

const ACTION =
  'hover:text-foreground focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2';

function Line({
  purchase,
  editing,
  onEdit,
  onClose,
}: {
  purchase: Purchase;
  editing: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { purchases } = useVolantini();
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const name = purchase.productName;
  const remove = async () => {
    // Un doppio clic manderebbe la seconda cancellazione di un acquisto che non c'è più.
    if (removing) return;
    setRemoving(true);
    const done = await purchases.remove(purchase.id);
    setRemoving(false);
    if (done) setConfirming(false);
  };
  const paid = lineCents(purchase.quantity, purchase.paidPrice) / 100;
  const flyerPrice =
    purchase.flyerPrice !== null && purchase.flyerPrice !== purchase.paidPrice
      ? purchase.flyerPrice
      : null;
  return (
    <li className="grid gap-1.5">
      <div className="flex items-baseline gap-1.5">
        <span className="min-w-0 text-sm leading-snug">{name}</span>
        <span aria-hidden className="vl-dots" />
        <span className="text-sm font-semibold tabular-nums">{euro(paid)}</span>
      </div>
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-2.5 text-xs">
        <span className="tabular-nums">
          {comma(purchase.quantity)} × {priceText(purchase.paidPrice)} €
        </span>
        {flyerPrice !== null && <span>volantino {euro(flyerPrice)}</span>}
        <PageLink
          flyerUrl={purchase.flyerUrl}
          page={purchase.page ?? undefined}
          shop={purchase.retailerName}
        />
        {!editing && !confirming && (
          <>
            <button type="button" className={ACTION} onClick={onEdit}>
              Correggi<span className="sr-only"> {name}</span>
            </button>
            <button type="button" className={ACTION} onClick={() => setConfirming(true)}>
              Cancella<span className="sr-only"> {name}</span>
            </button>
          </>
        )}
        {confirming && (
          <span className="text-foreground flex items-center gap-2">
            Cancellarlo?
            <Button
              variant="destructive"
              size="xs"
              disabled={removing}
              onClick={() => void remove()}
            >
              Sì, cancella
            </Button>
            <Button variant="outline" size="xs" onClick={() => setConfirming(false)}>
              No
            </Button>
          </span>
        )}
      </div>
      {editing && <EditForm purchase={purchase} onClose={onClose} />}
    </li>
  );
}

function TripReceipt({
  trip,
  editing,
  setEditing,
}: {
  trip: Trip;
  editing: string | null;
  setEditing: (id: string | null) => void;
}) {
  const { catalog } = useVolantini();
  const retailer = trip.retailerSlug ? catalog.bySlug.get(trip.retailerSlug) : undefined;
  const day = longDay(trip.day);
  return (
    <div className="vl-receipt-shadow">
      <section
        aria-label={`Spesa da ${trip.retailerName}, ${day}`}
        className="vl-receipt grid gap-4 px-5 pt-5 pb-5"
      >
        <header className="grid justify-items-center gap-1.5 border-b-2 border-dashed pb-4 text-center">
          {retailer && <RetailerLogo r={retailer} className="size-9" />}
          <h3 className={cn(DISPLAY, 'text-3xl leading-none font-bold')}>{trip.retailerName}</h3>
          <p className="text-muted-foreground text-xs first-letter:uppercase">{day}</p>
        </header>
        <ul className="grid gap-3.5">
          {trip.purchases.map((p) => (
            <Line
              key={p.id}
              purchase={p}
              editing={editing === p.id}
              onEdit={() => setEditing(p.id)}
              onClose={() => setEditing(null)}
            />
          ))}
        </ul>
        <footer className="flex items-baseline gap-1.5 border-t-2 border-dashed pt-3">
          <span className={cn(DISPLAY, 'text-xl font-semibold')}>Totale</span>
          <span aria-hidden className="vl-dots" />
          <span className={cn(DISPLAY, 'text-2xl font-bold tabular-nums')}>{euro(trip.total)}</span>
        </footer>
      </section>
    </div>
  );
}

export function PurchasesTab() {
  const { purchases } = useVolantini();
  const [editing, setEditing] = useState<string | null>(null);
  if (purchases.list === null)
    return purchases.error ? (
      <p role="alert" className="text-destructive">
        {purchases.error}
      </p>
    ) : (
      <p className="text-muted-foreground">Caricamento…</p>
    );
  if (purchases.list.length === 0)
    return (
      <p className="max-w-prose">
        Nessun acquisto ancora. Chiudendo una lista con «Ho fatto la spesa», quello che hai preso
        finisce qui.
      </p>
    );
  return (
    <div className="grid gap-8">
      {purchases.error && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
          {purchases.error}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))] items-start gap-8">
        {shoppingTrips(purchases.list).map((t) => (
          <TripReceipt key={t.key} trip={t} editing={editing} setEditing={setEditing} />
        ))}
      </div>
    </div>
  );
}
