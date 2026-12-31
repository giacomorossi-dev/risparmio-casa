// «Scarica CSV»: i prodotti mostrati in quel momento, in un file per il foglio di calcolo.
// Senza prodotti è spento e lo dice; finché la dispensa non è letta è spento e basta.
import { Button } from '@rc/ui/components/button';
import { toast } from '@rc/ui/components/sonner';
import { Download } from 'lucide-react';
import { useId } from 'react';

import { csvFileName, dispensaCsv } from '../lib/csv.ts';
import type { GroupSection } from '../lib/stock.ts';

/** Quanto resta l'indirizzo del file dopo il clic: tolto subito, il download può fallire. */
const REVOKE_AFTER_MS = 10_000;

function downloadText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  }
}

export function DownloadCsv({
  sections,
  loaded,
}: {
  /** Le categorie coi soli prodotti che passano ricerca e «Mostra». */
  sections: readonly GroupSection[];
  /** La dispensa è stata letta: prima, nessun prodotto non vuol dire niente da scaricare. */
  loaded: boolean;
}) {
  const noteId = useId();
  const count = sections.reduce((n, s) => n + s.rows.length, 0);

  const download = () => {
    try {
      downloadText(dispensaCsv(sections), csvFileName(new Date()));
    } catch {
      toast.error('Il file non si è creato: riprova');
      return;
    }
    toast(count === 1 ? 'Scaricato 1 prodotto' : `Scaricati ${count} prodotti`);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        disabled={!loaded || count === 0}
        focusableWhenDisabled
        className="aria-disabled:opacity-50"
        aria-describedby={noteId}
        onClick={download}
      >
        <Download className="size-4" /> Scarica CSV
      </Button>
      {/* Cambia scrivendo nella ricerca, col fuoco altrove: lo si annuncia. */}
      <p id={noteId} aria-live="polite" className="text-muted-foreground text-sm">
        {loaded && count === 0 ? 'Niente da scaricare' : ''}
      </p>
    </div>
  );
}
