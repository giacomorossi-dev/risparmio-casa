// La scelta dei negozi di un preset: quelli scelti in alto, sotto le catene più diffuse
// o quelli che cerchi, e in fondo l'elenco delle insegne con Aggiorna.

import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { Plus, RefreshCw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { findRetailers, popularRetailers } from '../lib/retailers.ts';
import type { CatalogState } from '../lib/useCatalog.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RetailerLogo as Logo } from './RetailerLogo.tsx';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
/** Quanti negozi trovati si mostrano: per gli altri si scrive di più. */
const FOUND = 12;

/** I negozi scelti in alto; sotto, le catene più diffuse o quelli che cerchi. */
export function RetailerPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (slugs: string[]) => void;
}) {
  const { catalog } = useVolantini();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  /**
   * Il pulsante cliccato sparisce (il negozio cambia elenco): senza, il fuoco
   * finirebbe sulla finestra e chi usa la tastiera perderebbe il punto. La
   * ricerca resta (si aggiunge anche Conad City dopo Conad) ma selezionata:
   * scrivendo se ne comincia un'altra.
   */
  const pick = (next: string[]) => {
    searchRef.current?.focus();
    searchRef.current?.select();
    onChange(next);
  };
  const chosen = new Set(value);
  const selected = value.flatMap((s) => catalog.bySlug.get(s) ?? []);
  const searching = query.trim().length >= 2;
  // Solo negozi: i marchi (Barilla, Mulino Bianco…) non hanno una lista della spesa.
  const candidates = catalog.retailers.filter((r) => !chosen.has(r.slug) && r.kind !== 'brand');
  const found = searching ? findRetailers(candidates, query) : [];
  const shown = searching ? found.slice(0, FOUND) : popularRetailers(candidates);
  // Le catene più diffuse ci sono nell'elenco ma sono già tutte scelte: lo si dice.
  const allPopularChosen =
    !searching && shown.length === 0 && popularRetailers(catalog.retailers).length > 0;
  return (
    <div className="grid gap-3">
      <ul aria-label="Negozi scelti" className="flex flex-wrap gap-2">
        {selected.map((r) => (
          <li
            key={r.slug}
            className="bg-secondary inline-flex items-center gap-2 rounded-full py-1 pr-1 pl-1 text-sm"
          >
            <Logo r={r} />
            {r.name}
            <button
              type="button"
              aria-label={`Togli ${r.name}`}
              onClick={() => pick(value.filter((s) => s !== r.slug))}
              className={cn('hover:bg-background rounded-full p-1', FOCUS)}
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        {selected.length === 0 && (
          <li className="text-muted-foreground text-sm">Nessun negozio: aggiungili qui sotto.</li>
        )}
      </ul>
      <Input
        ref={searchRef}
        aria-label="Cerca un negozio da aggiungere"
        placeholder="Cerca un negozio da aggiungere, per esempio Esselunga"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // Invio aggiunge il primo trovato, invece di salvare il preset.
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const first = searching ? shown[0] : undefined;
          if (!first) return;
          onChange([...value, first.slug]);
          setQuery('');
        }}
      />
      <div className="grid gap-2">
        <p className="text-muted-foreground text-xs">
          {searching
            ? `Trovati: ${found.length}${found.length > FOUND ? `, ecco i primi ${FOUND}` : ''}`
            : 'Le più diffuse'}
        </p>
        {allPopularChosen && (
          <p className="text-muted-foreground text-sm">
            Le hai già scelte tutte: cerca le altre per nome.
          </p>
        )}
        <ul className="flex flex-wrap gap-2">
          {shown.map((r) => (
            <li key={r.slug}>
              <button
                type="button"
                onClick={() => pick([...value, r.slug])}
                className={cn(
                  'hover:bg-accent inline-flex items-center gap-2 rounded-full border border-dashed py-1 pr-3 pl-1 text-sm',
                  FOCUS,
                )}
              >
                <Logo r={r} />
                <Plus className="size-3.5" />
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <CatalogInfo catalog={catalog} />
    </div>
  );
}

/** "937 insegne, aggiornate il 14/12/2026" e Aggiorna; o l'aggiornamento in corso; o l'errore. */
export function CatalogInfo({ catalog }: { catalog: CatalogState }) {
  const { status, error } = catalog;
  if (error)
    return (
      <p className="text-destructive flex flex-wrap items-center gap-2 text-xs">
        {error}
        <Button type="button" variant="ghost" size="xs" onClick={catalog.retry}>
          Riprova
        </Button>
      </p>
    );
  if (!status) return null;
  if (status.building)
    return (
      <p className="text-muted-foreground flex items-center gap-1 text-xs">
        <Spinner /> Aggiornamento dell'elenco delle insegne
        {status.progress && ` ${status.progress.done}/${status.progress.total}`}
      </p>
    );
  return (
    <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
      {status.updatedAt &&
        `${status.count} insegne, aggiornate il ${new Date(status.updatedAt).toLocaleDateString('it-IT')}`}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label="Aggiorna l'elenco delle insegne"
        onClick={catalog.update}
      >
        <RefreshCw /> Aggiorna
      </Button>
    </p>
  );
}
