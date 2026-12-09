import { Button } from '@rc/ui/components/button';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, Store, Tags } from 'lucide-react';
import { useState } from 'react';

import { Hero } from '../../components/Hero.tsx';
import { ProductCard } from '../../features/dispensa/components/ProductCard.tsx';
import { ProductDialog } from '../../features/dispensa/components/ProductDialog.tsx';
import { StoresDialog } from '../../features/dispensa/components/StoresDialog.tsx';
import { TagsDialog } from '../../features/dispensa/components/TagsDialog.tsx';
import { useDispensa } from '../../features/dispensa/lib/useDispensa.tsx';

export const Route = createFileRoute('/dispensa/')({
  head: () => ({
    meta: [
      { title: 'Dispensa · Risparmio Casa' },
      { name: 'description', content: 'Gestisci prodotti, negozi e scorte di casa.' },
      // Area riservata per-utente: fuori dall'indicizzazione.
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: DispensaIndex,
});

function DispensaIndex() {
  const { products, loading, error } = useDispensa();
  const [newProduct, setNewProduct] = useState(false);
  const [storesOpen, setStoresOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  // Memoria di sessione: l'ultimo negozio usato precompila i movimenti.
  const [lastStoreId, setLastStoreId] = useState<string | undefined>(undefined);

  return (
    <div className="space-y-8">
      <Hero
        eyebrow="Dispensa"
        title="La tua dispensa"
        subtitle="Prodotti, scorte e negozi: traccia carichi e consumi, scopri dove conviene."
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
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-destructive text-sm">{error}</p>
      )}

      {loading ? (
        <p className="text-muted-foreground">Caricamento…</p>
      ) : products.length === 0 ? (
        <p className="text-muted-foreground">
          Nessun prodotto ancora. Aggiungi il primo con “Nuovo prodotto”.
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
