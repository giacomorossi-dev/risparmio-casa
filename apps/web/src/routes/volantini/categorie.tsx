import { createFileRoute } from '@tanstack/react-router';

import { CategoriesPage } from '../../features/volantini/categorie/CategoriesPage.tsx';

export const Route = createFileRoute('/volantini/categorie')({
  head: () => ({
    meta: [{ title: 'Categorie · Volantini · Risparmio Casa' }],
  }),
  component: CategoriesPage,
});
