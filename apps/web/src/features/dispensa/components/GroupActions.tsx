// Il menu ⋯ della riga di un prodotto: «Aggiungi una marca», «Modifica prodotto»,
// «Elimina prodotto».
// La conferma dell'eliminazione sta nella tabella: la riga sparisce e la porterebbe via.
import { Button } from '@rc/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@rc/ui/components/dropdown-menu';
import { Ellipsis, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef } from 'react';

import type { DispensaGroup } from '../lib/stock.ts';

export type GroupAction = 'add' | 'edit' | 'delete';

export function GroupActions({
  group,
  onAction,
}: {
  group: DispensaGroup;
  /** L'azione scelta e il pulsante ⋯, dove torna il fuoco. */
  onAction: (action: GroupAction, group: DispensaGroup, from: HTMLElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const act = (action: GroupAction) => onAction(action, group, trigger.current);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Azioni per il prodotto ${group.name}`}
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => act('add')}>
          <Plus /> Aggiungi una marca
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => act('edit')}>
          <Pencil /> Modifica prodotto
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => act('delete')}>
          <Trash2 /> Elimina prodotto
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
