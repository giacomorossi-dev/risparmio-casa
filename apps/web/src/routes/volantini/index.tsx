import { createFileRoute } from '@tanstack/react-router';

import { ResultsView } from '../../features/volantini/components/ResultsView.tsx';

export const Route = createFileRoute('/volantini/')({
  head: () => ({
    meta: [{ title: 'Risultati · Volantini · Risparmio Casa' }],
  }),
  component: ResultsView,
});
