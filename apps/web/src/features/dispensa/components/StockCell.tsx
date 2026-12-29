// La scorta nella pagina: −1, il numero e +1 per una marca a pezzi; nella riga di un prodotto
// a occhio un menu col livello (Terminato, Poco, Medio, Tanto), che sta più stretto dei pulsanti;
// a pezzi la pillola del livello.
import { Button } from '@rc/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { Minus, Plus } from 'lucide-react';
import { useRef } from 'react';

import {
  type DispensaGroup,
  type DispensaProduct,
  LEVELS,
  type Level,
  levelOf,
  productLabel,
} from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';

/** Il pallino del livello, col colore del suo significato (come i pulsanti di «Da controllare»). */
const LEVEL_DOT = ['bg-level-0', 'bg-level-1', 'bg-level-2', 'bg-level-3'] as const;

const LEVEL_ITEMS = Object.fromEntries(LEVELS.map((label, i) => [String(i), label]));

/** Il livello di un prodotto a pezzi, nella sua riga: il pallino colorato e la parola. */
export function LevelPill({ level }: { level: Level }) {
  return (
    <span className="bg-muted inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs leading-none font-medium">
      <span className={`size-2 rounded-full ${LEVEL_DOT[level]}`} aria-hidden />
      {LEVELS[level]}
    </span>
  );
}

/** Il livello di una voce a occhio: lo si sceglie, e segna la data del controllo. */
export function LevelSelect({ group }: { group: DispensaGroup }) {
  const { updateGroup } = useDispensa();
  const level = levelOf(group.level);
  return (
    <Select
      items={LEVEL_ITEMS}
      value={level === null ? null : String(level)}
      onValueChange={(v) => {
        if (v !== null) void updateGroup(group.id, { level: Number(v) });
      }}
    >
      <SelectTrigger size="sm" className="w-28" aria-label={`Quanto ${group.name} c’è`}>
        <SelectValue placeholder="Scegli" />
      </SelectTrigger>
      <SelectContent>
        {LEVELS.map((label, i) => (
          <SelectItem key={label} value={String(i)}>
            <span className={`size-2 self-center rounded-full ${LEVEL_DOT[i]}`} aria-hidden />
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** I pezzi di una variante: −1, il numero, +1. */
export function PiecesStock({ product }: { product: DispensaProduct }) {
  const { addMovement } = useDispensa();
  // Con la confezione: latte da 1 l e da 0,5 l sono due prodotti, anche a parole.
  const title = productLabel(product);

  // −1 e +1 uno alla volta: finché la scorta non è riletta, un secondo clic (o Invio
  // tenuto premuto) partirebbe dal numero vecchio.
  const moving = useRef(false);
  const move = async (type: 'add' | 'remove') => {
    if (moving.current) return;
    moving.current = true;
    await addMovement(product.id, { type, quantity: 1 });
    moving.current = false;
  };

  const pieces = Math.max(0, product.currentStock);
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label={`Togli un pezzo di ${title}`}
        disabled={pieces <= 0}
        focusableWhenDisabled
        className="aria-disabled:opacity-50"
        onClick={() => void move('remove')}
      >
        <Minus />
      </Button>
      {/* Cambia con −1 e +1 senza spostare il fuoco: lo si annuncia. */}
      <p aria-live="polite" className="min-w-8 text-center">
        <span className="font-semibold tabular-nums" data-testid="current-stock">
          {pieces}
        </span>
        <span className="sr-only">{pieces === 1 ? ' pezzo' : ' pezzi'}</span>
      </p>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label={`Aggiungi un pezzo di ${title}`}
        onClick={() => void move('add')}
      >
        <Plus />
      </Button>
    </div>
  );
}
