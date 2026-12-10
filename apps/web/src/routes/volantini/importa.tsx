import { createFileRoute } from '@tanstack/react-router';

import { ImportView } from '../../features/volantini/components/ImportView.tsx';

export const Route = createFileRoute('/volantini/importa')({
  head: () => ({
    meta: [
      { title: 'Importa da dove-conviene · Volantini · Risparmio Casa' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ImportView,
});
