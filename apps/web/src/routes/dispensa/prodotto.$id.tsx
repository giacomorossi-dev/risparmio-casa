import { createFileRoute } from '@tanstack/react-router';
import { useRef } from 'react';

import { BackLink } from '../../components/BackLink.tsx';
import { ProductForm } from '../../features/dispensa/components/ProductForm.tsx';
import type { DispensaProduct } from '../../features/dispensa/lib/stock.ts';
import { useDispensa } from '../../features/dispensa/lib/useDispensa.tsx';
import { useLeaveProductPage } from '../../features/dispensa/lib/useLeaveProductPage.ts';

export const Route = createFileRoute('/dispensa/prodotto/$id')({
  head: () => ({
    meta: [{ title: 'Modifica prodotto · Dispensa · Risparmio Casa' }],
  }),
  component: ProductPage,
});

function ProductPage() {
  const { id } = Route.useParams();
  const { products, loading, loaded } = useDispensa();
  const current = products.find((p) => p.id === id);
  // Il prodotto visto la prima volta: se una rilettura lo perde (eliminato altrove), il
  // modulo resta coi dati scritti e «Salva» dirà che non si è salvato.
  const seen = useRef<DispensaProduct | undefined>(undefined);
  if (current || seen.current?.id !== id) seen.current = current;
  const product = current ?? seen.current;
  const leave = useLeaveProductPage(product);

  if (product) return <ProductForm key={id} product={product} onDone={leave} />;
  if (loading) return <p className="text-muted-foreground">Caricamento…</p>;
  return (
    <div className="grid justify-items-start gap-4">
      <BackLink to="/dispensa">Torna alla Dispensa</BackLink>
      <p className="text-muted-foreground">
        {loaded
          ? 'Questo prodotto non c’è più.'
          : 'I prodotti non si sono letti: ricarica la pagina per riprovare.'}
      </p>
    </div>
  );
}
