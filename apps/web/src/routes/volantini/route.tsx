import { createFileRoute, Outlet } from '@tanstack/react-router';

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
  const { ready, loadError, save, shopping } = useVolantini();
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <h1 className="font-semibold text-2xl tracking-tight">Volantini</h1>
        <VolantiniNav toBuy={shopping.toBuy} />
      </header>
      {loadError && <p className={ERROR_BOX}>{loadError}</p>}
      {save.error && <p className={ERROR_BOX}>{save.error}</p>}
      {/* Sul server e finché lo stato non arriva dall'API. */}
      {ready ? <Outlet /> : !loadError && <p className="text-muted-foreground">Caricamento…</p>}
    </div>
  );
}
