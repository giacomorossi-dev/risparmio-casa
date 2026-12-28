import { createFileRoute } from '@tanstack/react-router';

import { ProductForm } from '../../features/dispensa/components/ProductForm.tsx';
import { useLeaveProductPage } from '../../features/dispensa/lib/useLeavePage.ts';

export const Route = createFileRoute('/dispensa/nuovo')({
  // La voce di cui è una variante, se si arriva da «Aggiungi una variante».
  validateSearch: (search: Record<string, unknown>): { voce?: string } =>
    typeof search.voce === 'string' ? { voce: search.voce } : {},
  head: () => ({
    meta: [{ title: 'Nuova variante · Dispensa · Risparmio Casa' }],
  }),
  component: NewProductPage,
});

function NewProductPage() {
  const { voce } = Route.useSearch();
  const leave = useLeaveProductPage(undefined, voce);
  return <ProductForm groupId={voce} onDone={leave} />;
}
