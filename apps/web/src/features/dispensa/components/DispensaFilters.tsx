// Sopra le categorie: la ricerca (nel nome del prodotto e nelle marche) e «Mostra», con
// quanti prodotti sono da comprare e quanti sono da controllare. Le tre scelte ci sono sempre,
// anche a zero.
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@rc/ui/components/input-group';
import { Search } from 'lucide-react';
import { useId } from 'react';

/** Cosa mostra la pagina: tutto, quello da comprare, o l'elenco da controllare. */
export type DispensaShow = 'all' | 'needed' | 'check';

export function DispensaFilters({
  query,
  onQuery,
  show,
  onShow,
  neededCount,
  checkCount,
}: {
  query: string;
  onQuery: (query: string) => void;
  show: DispensaShow;
  onShow: (show: DispensaShow) => void;
  neededCount: number;
  checkCount: number;
}) {
  const showId = useId();
  const choices: [DispensaShow, string, number | null][] = [
    ['all', 'Tutti', null],
    ['needed', 'Da comprare', neededCount],
    ['check', 'Da controllare', checkCount],
  ];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <InputGroup className="min-w-48 flex-1">
        <InputGroupInput
          type="search"
          aria-label="Cerca un prodotto"
          placeholder="Cerca un prodotto"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
      </InputGroup>
      <div className="flex items-center gap-2">
        <span id={showId} className="text-muted-foreground text-sm">
          Mostra
        </span>
        <ButtonGroup aria-labelledby={showId}>
          {choices.map(([value, label, count]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={show === value ? 'default' : 'outline'}
              aria-pressed={show === value}
              onClick={() => onShow(value)}
            >
              {label}
              {/* Lo spazio dentro: senza, a parole sarebbe «Da comprare1». */}
              {count !== null && <span className="tabular-nums"> {count}</span>}
            </Button>
          ))}
        </ButtonGroup>
      </div>
    </div>
  );
}
