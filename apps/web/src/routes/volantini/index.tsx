import { createFileRoute } from '@tanstack/react-router';

import { ResultsView } from '../../features/volantini/components/ResultsView.tsx';

export const Route = createFileRoute('/volantini/')({
  head: () => ({
    meta: [
      { title: 'Risultati · Volantini · Risparmio Casa' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ResultsView,
});
