import { createFileRoute, redirect } from '@tanstack/react-router';

// La lista della spesa ora è una scheda della pagina Volantini.
export const Route = createFileRoute('/volantini/lista')({
  beforeLoad: () => {
    throw redirect({ to: '/volantini', search: { scheda: 'lista' }, replace: true });
  },
});
