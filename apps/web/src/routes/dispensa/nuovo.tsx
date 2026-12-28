import { createFileRoute } from '@tanstack/react-router';

import { ProductForm } from '../../features/dispensa/components/ProductForm.tsx';
import { useLeaveProductPage } from '../../features/dispensa/lib/useLeaveProductPage.ts';

export const Route = createFileRoute('/dispensa/nuovo')({
  head: () => ({
    meta: [{ title: 'Nuovo prodotto · Dispensa · Risparmio Casa' }],
  }),
  component: NewProductPage,
});

function NewProductPage() {
  const leave = useLeaveProductPage();
  return <ProductForm onDone={leave} />;
}
