import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/volantini/lista')({
  head: () => ({
    meta: [
      { title: 'Lista della spesa · Volantini · Risparmio Casa' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: () => null,
});
