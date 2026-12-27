import { Button } from '@rc/ui/components/button';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Store, Tags } from 'lucide-react';
import { useState } from 'react';

import { appBySlug } from '../../apps.ts';
import { Hero } from '../../components/Hero.tsx';
import { ProductCard } from '../../features/dispensa/components/ProductCard.tsx';
import { ProductDialog } from '../../features/dispensa/components/ProductDialog.tsx';
import { StoresDialog } from '../../features/dispensa/components/StoresDialog.tsx';
import { TagsDialog } from '../../features/dispensa/components/TagsDialog.tsx';
import { ToCheck } from '../../features/dispensa/components/ToCheck.tsx';
import { useDispensa } from '../../features/dispensa/lib/useDispensa.tsx';

export const Route = createFileRoute('/dispensa/')({
  head: () => ({
    meta: [{ title: 'Dispensa · Risparmio Casa' }],
  }),
  component: DispensaIndex,
});

function DispensaIndex() {
  const { products, loading, loaded, error } = useDispensa();
  const [newProduct, setNewProduct] = useState(false);
  const [storesOpen, setStoresOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  // Memoria di sessione: l'ultimo negozio usato precompila i movimenti.
  const [lastStoreId, setLastStoreId] = useState<string | undefined>(undefined);

  return (
    <div className="space-y-8">
      <Hero
        icon={appBySlug('dispensa').mascot}
        title="La tua dispensa"
        subtitle="Cosa c’è in casa, a pezzi o a occhio: quello che sta finendo lo vedi subito."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setNewProduct(true)}>
          <Plus className="size-4" /> Nuovo prodotto
        </Button>
        <Button variant="outline" onClick={() => setStoresOpen(true)}>
          <Store className="size-4" /> Negozi
        </Button>
        <Button variant="outline" onClick={() => setTagsOpen(true)}>
          <Tags className="size-4" /> Tag
        </Button>
      </div>

      {error && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {!loading && <ToCheck products={products} unread={!loaded} />}

      {loading ? (
        <p className="text-muted-foreground">Caricamento…</p>
      ) : products.length === 0 ? (
        <p className="text-muted-foreground">
          {loaded
            ? 'Nessun prodotto ancora. Aggiungi il primo con “Nuovo prodotto”.'
            : 'I prodotti non si sono letti: ricarica la pagina per riprovare.'}
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              lastStoreId={lastStoreId}
              onStoreUsed={setLastStoreId}
            />
          ))}
        </div>
      )}

      {newProduct && <ProductDialog open onOpenChange={(o) => !o && setNewProduct(false)} />}
      {storesOpen && <StoresDialog open onOpenChange={(o) => !o && setStoresOpen(false)} />}
      {tagsOpen && <TagsDialog open onOpenChange={(o) => !o && setTagsOpen(false)} />}
    </div>
  );
}
