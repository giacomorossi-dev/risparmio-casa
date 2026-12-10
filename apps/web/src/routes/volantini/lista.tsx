import { createFileRoute } from '@tanstack/react-router';

import { ShoppingListView } from '../../features/volantini/components/ShoppingListView.tsx';
import { useVolantini } from '../../features/volantini/lib/useVolantini.tsx';

export const Route = createFileRoute('/volantini/lista')({
  head: () => ({
    meta: [
      { title: 'Lista della spesa · Volantini · Risparmio Casa' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: ListaPage,
});

function ListaPage() {
  const { shopping, catalog } = useVolantini();
  return (
    <ShoppingListView
      items={shopping.items}
      bySlug={catalog.bySlug}
      onTogglePurchased={shopping.setPurchased}
      onRemove={shopping.remove}
      onRemovePurchased={shopping.removePurchased}
      onRemoveExpired={shopping.removeExpired}
    />
  );
}
