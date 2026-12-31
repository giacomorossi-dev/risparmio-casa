// «Scarica CSV»: i prodotti mostrati in quel momento, in un file per il foglio di calcolo.
// Senza prodotti è spento e dice perché; prima che la dispensa sia letta è spento e basta.
import { Button } from '@rc/ui/components/button';
import { toast } from '@rc/ui/components/sonner';
import { Download } from 'lucide-react';
import { useId } from 'react';

import { csvFileName, dispensaCsv, downloadedText } from '../lib/csv.ts';
import type { GroupSection } from '../lib/stock.ts';

/** Fa scaricare il testo al browser. L'indirizzo si libera poco dopo: subito, il download può fallire. */
function saveFile(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function DownloadCsv({
  sections,
  loaded,
}: {
  /** Le categorie coi soli prodotti mostrati. */
  sections: readonly GroupSection[];
  /** La dispensa è stata letta: se no un elenco vuoto non vuol dire niente da scaricare. */
  loaded: boolean;
}) {
  const hintId = useId();
  const count = sections.reduce((n, s) => n + s.rows.length, 0);
  const nothing = loaded && count === 0;

  const download = () => {
    try {
      saveFile(dispensaCsv(sections), csvFileName(new Date()));
    } catch {
      toast.error('Il file non si è creato: riprova');
      return;
    }
    toast(downloadedText(count));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        disabled={!loaded || nothing}
        focusableWhenDisabled
        className="aria-disabled:opacity-50"
        aria-describedby={nothing ? hintId : undefined}
        onClick={download}
      >
        <Download className="size-4" /> Scarica CSV
      </Button>
      {/* Sempre nella pagina, anche vuoto: così il cambio si annuncia. */}
      <p id={hintId} aria-live="polite" className="text-muted-foreground text-sm">
        {nothing && 'Niente da scaricare'}
      </p>
    </div>
  );
}
