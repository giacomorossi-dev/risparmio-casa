// Al posto di un prodotto o di un negozio appena tolto: «Tolto «latte». Rimettilo», nello
// stesso posto dell'elenco, così non si perde. Il fuoco ci va da solo (il pulsante tolto
// non c'è più): chi usa la tastiera resta lì. Va montato con una `key` per voce tolta.

import { Button } from '@rc/ui/components/button';
import { Item, ItemActions, ItemContent, ItemDescription } from '@rc/ui/components/item';
import { useEffect, useId, useRef } from 'react';

export function Removed({ name, onRestore }: { name: string; onRestore: () => void }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <Item role="listitem" variant="outline" size="sm" className="border-dashed">
      <ItemContent className="min-w-0">
        <ItemDescription id={id}>Tolto «{name}».</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button ref={button} variant="ghost" size="sm" aria-describedby={id} onClick={onRestore}>
          Rimettilo
        </Button>
      </ItemActions>
    </Item>
  );
}
