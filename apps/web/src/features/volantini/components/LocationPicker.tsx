// dc-style location picker: "Sei qui: Rimini - 47921" in the topbar opens a
// panel under it with town / postal code suggestions and "Trovami".

import type { Place, PlaceSuggestion } from '@rc/dc/model';
import { placeLabel } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { ChevronDown, LocateFixed, MapPin, X } from 'lucide-react';
import { type KeyboardEvent, type RefObject, useEffect, useId, useState } from 'react';
import { makeApiClient } from '../../../lib/api.ts';

interface Props {
  place: Place;
  onChange: (place: Place) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The "Sei qui" button: focus goes back to it when the panel closes. */
  triggerRef: RefObject<HTMLButtonElement | null>;
}

const MIN_QUERY = 2;

// The typed client: places and Trovami go through the local API.
const client = makeApiClient();

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** The label with the typed text in bold and the rest muted, like dc. */
function Highlighted({ text, query }: { text: string; query: string }) {
  // Fold char by char, remembering where each folded char came from, so
  // "forli" highlights "Forlì".
  let folded = '';
  const from: number[] = [];
  for (let i = 0; i < text.length; i++)
    for (const c of fold(text.charAt(i))) {
      folded += c;
      from.push(i);
    }
  const q = fold(query);
  const at = q ? folded.indexOf(q) : -1;
  if (at < 0) return <span className="text-muted-foreground">{text}</span>;
  const start = from[at] ?? 0;
  const end = (from[at + q.length - 1] ?? start) + 1;
  return (
    <span className="text-muted-foreground">
      {text.slice(0, start)}
      <strong className="text-foreground font-semibold">{text.slice(start, end)}</strong>
      {text.slice(end)}
    </span>
  );
}

export const LocationPicker = ({ place, onChange, open, onOpenChange, triggerRef }: Props) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  /** The query `results` answer: older ones aren't shown while typing on. */
  const [resultsFor, setResultsFor] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const panelId = useId();
  const listId = useId();

  const q = query.trim();
  const suggestions = q.length >= MIN_QUERY && resultsFor === q ? results : [];

  useEffect(() => {
    if (q.length < MIN_QUERY) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      client
        .GET('/api/volantini/places', {
          params: { query: { q } },
          signal: ctrl.signal,
        })
        .then(({ data }) => {
          setResults(data ?? []);
          setResultsFor(q);
          setHighlighted(0);
        })
        .catch(() => {});
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onOpenChange, triggerRef]);

  const toggle = () => {
    if (!open) {
      setQuery('');
      setGeoError(null);
    }
    onOpenChange(!open);
  };

  const choose = ({ name, zip, lat, lng }: PlaceSuggestion | Place) => {
    onChange({ name, zip, lat, lng });
    onOpenChange(false);
    triggerRef.current?.focus();
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setGeoError('Il browser non supporta la geolocalizzazione.');
      return;
    }
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const { data } = await client.GET('/api/volantini/places/reverse', {
            params: {
              query: {
                lat: String(coords.latitude),
                lng: String(coords.longitude),
              },
            },
          });
          if (!data) throw new Error('no place');
          choose(data);
        } catch {
          setGeoError('Non riesco a capire dove ti trovi.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setGeoError('Posizione non disponibile: controlla i permessi.');
      },
      { timeout: 10_000, maximumAge: 300_000 },
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setHighlighted((i) => (i + step + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = suggestions[highlighted] ?? suggestions[0];
      if (chosen) choose(chosen);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="focus-visible:ring-ring/50 flex min-w-0 items-center gap-2 rounded-md text-sm outline-none focus-visible:ring-3"
      >
        {/* Come Preset e Categorie accanto, anche la località ha la sua icona. */}
        <MapPin aria-hidden className="text-muted-foreground size-4 shrink-0" />
        <span className="text-muted-foreground shrink-0">Sei qui:</span>
        {/* Keeps "Sei qui: Rimini" readable as one phrase for screen readers. */}{' '}
        <span className="truncate font-semibold">{placeLabel(place)}</span>
        <ChevronDown
          className={cn('text-primary size-4 shrink-0 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        // Sotto l'intestazione: sul telefono largo quanto la pagina, sul computer una
        // finestrella sotto «Sei qui» (una striscia larga tutta la pagina per un campo solo).
        <div
          id={panelId}
          role="dialog"
          aria-label="Dove fai la spesa?"
          className="bg-background absolute inset-x-0 top-full z-50 rounded-b-lg border shadow-md md:right-auto md:mt-2 md:w-md md:rounded-lg"
        >
          <div className="flex flex-col items-center gap-3 px-4 py-6 md:items-start md:py-4">
            <h2 className="font-semibold">Dove fai la spesa?</h2>
            <div className="relative w-full max-w-md">
              <Input
                autoFocus
                role="combobox"
                aria-label="Città o CAP"
                aria-autocomplete="list"
                aria-expanded={suggestions.length > 0}
                aria-controls={listId}
                aria-activedescendant={
                  suggestions.length > 0 ? `${listId}-${highlighted}` : undefined
                }
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlighted(0);
                }}
                onKeyDown={onKeyDown}
                placeholder={placeLabel(place)}
                autoComplete="off"
                className="pr-9"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Cancella"
                  onClick={() => setQuery('')}
                  className="bg-muted-foreground/60 text-background hover:bg-muted-foreground absolute top-1/2 right-2 grid size-5 -translate-y-1/2 place-items-center rounded-full"
                >
                  <X className="size-3" strokeWidth={3} />
                </button>
              )}
              {suggestions.length > 0 && (
                <div
                  id={listId}
                  role="listbox"
                  className="bg-popover text-popover-foreground absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-md border py-1 shadow-md"
                >
                  {suggestions.map((s, i) => (
                    <div
                      key={s.label}
                      tabIndex={-1}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === highlighted}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        choose(s);
                      }}
                      onMouseEnter={() => setHighlighted(i)}
                      className={cn(
                        'flex cursor-pointer items-start gap-2 px-3 py-2 text-sm',
                        i === highlighted && 'bg-accent',
                      )}
                    >
                      <MapPin className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                      <Highlighted text={s.label} query={q} />
                    </div>
                  ))}
                </div>
              )}
            </div>
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              oppure
              <Button
                variant="link"
                size="sm"
                onClick={locate}
                disabled={locating}
                className="h-auto gap-1 p-0"
              >
                {locating ? <Spinner /> : <LocateFixed />}
                Trovami
              </Button>
            </p>
            {geoError && (
              <p role="alert" className="text-destructive text-sm">
                {geoError}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
};
