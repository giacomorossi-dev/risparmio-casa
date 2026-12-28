// Il menu ⋯ di una riga: «Carico…» (solo a pezzi), «Modifica», «Elimina». Le finestre
// stanno nella tabella, non nella riga: eliminando, la riga sparisce e le porterebbe via.
import { Button } from '@rc/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@rc/ui/components/dropdown-menu';
import { Ellipsis, PackagePlus, Pencil, Trash2 } from 'lucide-react';
import { useRef } from 'react';

import { type DispensaProduct, productLabel } from '../lib/stock.ts';

export type RowAction = 'load' | 'edit' | 'delete';

export function RowActions({
  product,
  onAction,
}: {
  product: DispensaProduct;
  /** L'azione scelta e il pulsante ⋯, dove torna il fuoco. */
  onAction: (action: RowAction, product: DispensaProduct, from: HTMLElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const act = (action: RowAction) => onAction(action, product, trigger.current);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Azioni per ${productLabel(product)}`}
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {product.tracking === 'pieces' && (
          <DropdownMenuItem onClick={() => act('load')}>
            <PackagePlus /> Carico…
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => act('edit')}>
          <Pencil /> Modifica
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => act('delete')}>
          <Trash2 /> Elimina
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
