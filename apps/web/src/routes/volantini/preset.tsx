import { createFileRoute } from '@tanstack/react-router';

import { PresetsPage } from '../../features/volantini/preset/PresetsPage.tsx';

export const Route = createFileRoute('/volantini/preset')({
  head: () => ({
    meta: [{ title: 'Preset · Volantini · Risparmio Casa' }],
  }),
  component: PresetsPage,
});
