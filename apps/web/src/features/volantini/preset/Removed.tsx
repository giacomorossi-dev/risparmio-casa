// Al posto di un prodotto o di un negozio appena tolto: «Tolto «latte». Rimettilo», nella
// stessa riga o pillola, così non si perde. Il fuoco ci va da solo (il pulsante tolto non
// c'è più): chi usa la tastiera resta lì. Va montato con una `key` per elemento tolto.

import { cn } from '@rc/ui/lib/utils';
import { useEffect, useId, useRef } from 'react';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

const SHAPE = {
  // Alta come la riga di un prodotto (pulsanti da 32 px).
  row: { item: 'rounded-lg py-1 pr-1 pl-3', button: 'h-8 rounded-md px-2' },
  // Alta come la pillola di un negozio.
  pill: { item: 'rounded-full py-1 pr-1 pl-3', button: 'rounded-full px-2 py-1 leading-none' },
};

export function Removed({
  name,
  shape,
  onRestore,
}: {
  name: string;
  shape: keyof typeof SHAPE;
  onRestore: () => void;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <li className={cn('flex items-center gap-2 border border-dashed text-sm', SHAPE[shape].item)}>
      <span id={id} className="text-muted-foreground min-w-0 flex-1 leading-none">
        Tolto «{name}».
      </span>
      <button
        ref={button}
        type="button"
        aria-describedby={id}
        onClick={onRestore}
        className={cn(
          'hover:bg-muted shrink-0 font-medium underline underline-offset-4',
          SHAPE[shape].button,
          FOCUS,
        )}
      >
        Rimettilo
      </button>
    </li>
  );
}
