import { createFileRoute, Outlet } from '@tanstack/react-router';

import { DispensaProvider } from '../../features/dispensa/lib/useDispensa.tsx';

export const Route = createFileRoute('/dispensa')({
  component: DispensaLayout,
});

// La Dispensa è per-utente: l'API usa sempre l'utente locale unico.
function DispensaLayout() {
  return (
    <DispensaProvider>
      <Outlet />
    </DispensaProvider>
  );
}
