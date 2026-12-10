import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/volantini/preset')({
  head: () => ({
    meta: [
      { title: 'Preset · Volantini · Risparmio Casa' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => null,
});
