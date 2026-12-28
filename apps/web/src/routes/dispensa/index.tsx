import { Button, buttonVariants } from '@rc/ui/components/button';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Plus, Store, Tags } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { appBySlug } from '../../apps.ts';
import { Hero } from '../../components/Hero.tsx';
import { CategoriesDialog } from '../../features/dispensa/components/CategoriesDialog.tsx';
import { ProductTable } from '../../features/dispensa/components/ProductTable.tsx';
import { StoresDialog } from '../../features/dispensa/components/StoresDialog.tsx';
import { ToCheck } from '../../features/dispensa/components/ToCheck.tsx';
import { useDispensa } from '../../features/dispensa/lib/useDispensa.tsx';
import { FROM_DISPENSA } from '../../features/dispensa/lib/useLeavePage.ts';

export const Route = createFileRoute('/dispensa/')({
  head: () => ({
    meta: [{ title: 'Dispensa · Risparmio Casa' }],
  }),
  component: DispensaIndex,
});

function DispensaIndex() {
  const { groups, sections, loading, loaded, error, returnFocus } = useDispensa();
  const [storesOpen, setStoresOpen] = useState(false);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const newButton = useRef<HTMLAnchorElement>(null);

  // Tornando dalla pagina di una variante o di una voce, il fuoco va sulla sua riga (o su
  // «Nuova voce»), portata in vista. Al frame dopo: prima il router sistema lo scorrimento.
  useEffect(() => {
    if (loading || !loaded || !returnFocus.current) return;
    const frame = requestAnimationFrame(() => {
      const target = returnFocus.current;
      returnFocus.current = null;
      if (!target) return;
      const el =
        target === 'new'
          ? newButton.current
          : document.querySelector<HTMLElement>(
              'productId' in target
                ? `[data-product-link="${target.productId}"]`
                : `[data-group-link="${target.groupId}"]`,
            );
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, loaded, returnFocus]);

  return (
    <div className="space-y-8">
      <Hero
        icon={appBySlug('dispensa').mascot}
        title="La tua dispensa"
        subtitle="Cosa c’è in casa, a pezzi o a occhio: quello che sta finendo lo vedi subito."
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          ref={newButton}
          to="/dispensa/prodotto/nuovo"
          state={FROM_DISPENSA}
          className={buttonVariants()}
        >
          <Plus className="size-4" /> Nuovo prodotto
        </Link>
        <Button variant="outline" onClick={() => setStoresOpen(true)}>
          <Store className="size-4" /> Negozi
        </Button>
        <Button variant="outline" onClick={() => setSectionsOpen(true)}>
          <Tags className="size-4" /> Categorie
        </Button>
      </div>

      {error && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {!loading && <ToCheck groups={groups} unread={!loaded} />}

      {loading ? (
        <p className="text-muted-foreground">Caricamento…</p>
      ) : !loaded ? (
        <p className="text-muted-foreground">
          La dispensa non si è letta: ricarica la pagina per riprovare.
        </p>
      ) : groups.length === 0 && sections.length === 0 ? (
        <p className="text-muted-foreground">
          Nessun prodotto ancora. Aggiungi il primo con “Nuovo prodotto”.
        </p>
      ) : (
        <ProductTable newButton={newButton} />
      )}

      {storesOpen && <StoresDialog open onOpenChange={(o) => !o && setStoresOpen(false)} />}
      {sectionsOpen && <CategoriesDialog open onOpenChange={(o) => !o && setSectionsOpen(false)} />}
    </div>
  );
}
