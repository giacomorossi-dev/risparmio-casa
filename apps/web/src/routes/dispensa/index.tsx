import { Button, buttonVariants } from '@rc/ui/components/button';
import { createFileRoute, Link } from '@tanstack/react-router';
import { Plus, Tags } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { appBySlug } from '../../apps.ts';
import { Hero } from '../../components/Hero.tsx';
import { CategoriesDialog } from '../../features/dispensa/components/CategoriesDialog.tsx';
import { DispensaFilters } from '../../features/dispensa/components/DispensaFilters.tsx';
import { DownloadCsv } from '../../features/dispensa/components/DownloadCsv.tsx';
import { ProductTable } from '../../features/dispensa/components/ProductTable.tsx';
import { ToCheck } from '../../features/dispensa/components/ToCheck.tsx';
import {
  type DispensaFilter,
  type DispensaShow,
  groupSections,
  neededGroupIds,
  needsCheck,
  passesFilter,
} from '../../features/dispensa/lib/stock.ts';
import { useDispensa } from '../../features/dispensa/lib/useDispensa.tsx';
import { FROM_DISPENSA } from '../../features/dispensa/lib/useLeavePage.ts';
import { useNow } from '../../features/dispensa/lib/useNow.ts';

export const Route = createFileRoute('/dispensa/')({
  head: () => ({
    meta: [{ title: 'Dispensa · Risparmio Casa' }],
  }),
  component: DispensaIndex,
});

function DispensaIndex() {
  const { groups, products, sections, loading, loaded, error, returnFocus } = useDispensa();
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [show, setShow] = useState<DispensaShow>('all');
  const newButton = useRef<HTMLAnchorElement>(null);
  const now = useNow();
  // I numeri di «Mostra» contano tutta la dispensa, non la ricerca.
  const neededCount = neededGroupIds(groups, products).size;
  const checkCount = groups.filter((g) => needsCheck(g, now)).length;
  // I prodotti mostrati, nell'ordine della pagina: quelli che vanno nel CSV.
  const filter: DispensaFilter = { query, show, now };
  const shown = groupSections(groups, products, sections).map((section) => ({
    ...section,
    rows: section.rows.filter((row) => passesFilter(row, filter)),
  }));

  // Tornando dalla pagina di una marca o di un prodotto, il fuoco va sulla sua riga (o su
  // «Nuovo prodotto»), portata in vista. Al frame dopo: prima il router sistema lo scorrimento.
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
    <div className="grid gap-8">
      <Hero
        icon={appBySlug('dispensa').mascot}
        title="La tua dispensa"
        subtitle="Cosa c’è in casa, a pezzi o a occhio: quello che sta finendo lo vedi subito."
      />

      <div className="grid gap-6">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            ref={newButton}
            to="/dispensa/prodotto/nuovo"
            state={FROM_DISPENSA}
            className={buttonVariants()}
          >
            <Plus className="size-4" /> Nuovo prodotto
          </Link>
          <Button variant="outline" onClick={() => setSectionsOpen(true)}>
            <Tags className="size-4" /> Categorie
          </Button>
          <DownloadCsv sections={shown} loaded={loaded} />
        </div>

        {error && (
          <p
            role="alert"
            className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm"
          >
            {error}
          </p>
        )}

        <DispensaFilters
          query={query}
          onQuery={setQuery}
          show={show}
          onShow={setShow}
          neededCount={neededCount}
          checkCount={checkCount}
        />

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
        ) : show === 'check' ? (
          <ToCheck
            groups={shown.flatMap((section) => section.rows.map((row) => row.group))}
            searching={query.trim() !== ''}
          />
        ) : (
          <ProductTable newButton={newButton} filter={filter} />
        )}
      </div>

      {sectionsOpen && <CategoriesDialog open onOpenChange={(o) => !o && setSectionsOpen(false)} />}
    </div>
  );
}
