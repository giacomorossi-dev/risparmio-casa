import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '../../features/volantini/volantini.css';

import { Button } from '@rc/ui/components/button';
import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router';

import { VolantiniHeader } from '../../features/volantini/components/VolantiniHeader.tsx';
import { useVolantini, VolantiniProvider } from '../../features/volantini/lib/useVolantini.tsx';
import { ForcedClosure } from '../../features/volantini/lista/ForcedClosure.tsx';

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
  const { ready, loadError, reload, save } = useVolantini();
  const navigate = useNavigate();
  return (
    <div className="grid gap-6">
      <VolantiniHeader
        onOpenFlyers={() => void navigate({ to: '/volantini', search: { scheda: 'volantini' } })}
      />
      {loadError && (
        <div className={`${ERROR_BOX} flex flex-wrap items-center gap-3`}>
          <p>{loadError}</p>
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            Riprova
          </Button>
        </div>
      )}
      {save.error && <p className={ERROR_BOX}>{save.error}</p>}
      {/* Sul server e finché lo stato non arriva dall'API. */}
      {ready ? <Outlet /> : !loadError && <p className="text-muted-foreground">Caricamento…</p>}
      <ForcedClosure />
    </div>
  );
}
