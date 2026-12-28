import { createFileRoute } from '@tanstack/react-router';

import { ProductForm } from '../../features/dispensa/components/ProductForm.tsx';
import { useLeaveProductPage } from '../../features/dispensa/lib/useLeavePage.ts';

export const Route = createFileRoute('/dispensa/marca/nuova')({
  // Il prodotto di cui è una marca, se si arriva da «Aggiungi una marca».
  validateSearch: (search: Record<string, unknown>): { prodotto?: string } =>
    typeof search.prodotto === 'string' ? { prodotto: search.prodotto } : {},
  head: () => ({
    meta: [{ title: 'Nuova marca · Dispensa · Risparmio Casa' }],
  }),
  component: NewBrandPage,
});

function NewBrandPage() {
  const { prodotto } = Route.useSearch();
  const leave = useLeaveProductPage(undefined, prodotto);
  return <ProductForm groupId={prodotto} onDone={leave} />;
}
