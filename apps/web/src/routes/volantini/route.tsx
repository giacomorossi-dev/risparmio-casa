import { createFileRoute, Outlet } from '@tanstack/react-router';
import { useRef, useState } from 'react';

import { LocationPicker } from '../../features/volantini/components/LocationPicker.tsx';
import { VolantiniNav } from '../../features/volantini/components/VolantiniNav.tsx';
import { useVolantini, VolantiniProvider } from '../../features/volantini/lib/useVolantini.tsx';

export const Route = createFileRoute('/volantini')({
  component: VolantiniLayout,
});

// Volantini è per-utente: l'API usa sempre l'utente locale unico. Lo stato vive
// qui, sopra le pagine: la ricerca in corso sopravvive al cambio di scheda.
function VolantiniLayout() {
  return (
    <VolantiniProvider>
      <VolantiniFrame />
    </VolantiniProvider>
  );
}

const ERROR_BOX = 'rounded-md bg-destructive/10 px-3 py-2 text-destructive text-sm';

function VolantiniFrame() {
  const { ready, loadError, save, shopping, place, setPlace } = useVolantini();
  const [locationOpen, setLocationOpen] = useState(false);
  const locationTrigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="space-y-6">
      {/* Relative: il pannello della località si apre sotto l'intestazione. */}
      <header className="relative space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h1 className="font-semibold text-2xl tracking-tight">Volantini</h1>
          <div className="flex h-8 items-center">
            <LocationPicker
              place={place}
              onChange={setPlace}
              open={locationOpen}
              onOpenChange={setLocationOpen}
              triggerRef={locationTrigger}
            />
          </div>
        </div>
        <VolantiniNav toBuy={shopping.toBuy} />
      </header>
      {/* Oscura la pagina ma non l'intestazione, come dc. */}
      {locationOpen && (
        <div
          aria-hidden
          onClick={() => {
            setLocationOpen(false);
            locationTrigger.current?.focus();
          }}
          className="fixed inset-0 z-40 bg-black/40"
        />
      )}
      {loadError && <p className={ERROR_BOX}>{loadError}</p>}
      {save.error && <p className={ERROR_BOX}>{save.error}</p>}
      {/* Sul server e finché lo stato non arriva dall'API. */}
      {ready ? <Outlet /> : !loadError && <p className="text-muted-foreground">Caricamento…</p>}
    </div>
  );
}
