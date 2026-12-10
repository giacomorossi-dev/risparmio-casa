import { createFileRoute } from '@tanstack/react-router';

import { ImportView } from '../../features/volantini/components/ImportView.tsx';

export const Route = createFileRoute('/volantini/importa')({
  head: () => ({
    meta: [{ title: 'Importa da dove-conviene · Volantini · Risparmio Casa' }],
  }),
  component: ImportView,
});
