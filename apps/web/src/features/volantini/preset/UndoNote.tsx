// «Tolto «latte». Rimettilo»: sotto i prodotti e i negozi del riquadro, dopo una ×.
// Sempre presente: un lettore di schermo annuncia quello che ci compare dentro.

import { cn } from '@rc/ui/lib/utils';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function UndoNote({ text, onRestore }: { text: string | null; onRestore: () => void }) {
  return (
    <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-xs empty:hidden">
      {text && (
        <>
          {text}
          <button
            type="button"
            onClick={onRestore}
            className={cn('font-medium underline underline-offset-4', FOCUS)}
          >
            Rimettilo
          </button>
        </>
      )}
    </p>
  );
}
