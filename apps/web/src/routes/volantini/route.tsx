import { createFileRoute, Outlet } from '@tanstack/react-router';

import { VolantiniNav } from '../../features/volantini/components/VolantiniNav.tsx';

export const Route = createFileRoute('/volantini')({
  component: VolantiniLayout,
});

function VolantiniLayout() {
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <h1 className="font-semibold text-2xl tracking-tight">Volantini</h1>
        {/* Lista della spesa: il conteggio arriva con le prossime attività. */}
        <VolantiniNav toBuy={0} />
      </header>
      <Outlet />
    </div>
  );
}
