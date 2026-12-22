// La pagina delle categorie. Sul computer: a sinistra il pannello delle
// categorie (filtra), a destra i prodotti dei preset; i due riquadri hanno la
// stessa altezza e scorrono al loro interno. Sul telefono il filtro è un menu e
// il pannello sta in un drawer.

import { type ProductCategory, removeCategory } from '@rc/dc/model';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@rc/ui/components/alert-dialog';
import { Button } from '@rc/ui/components/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@rc/ui/components/drawer';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Tags } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { DISPLAY } from '../components/Price.tsx';
import { ALL_PRODUCTS, presetProducts } from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { CategoryEditor } from './CategoryEditor.tsx';
import { CategoryFilter } from './CategoryFilter.tsx';
import { CategoryPanel } from './CategoryPanel.tsx';
import { ProductAssigner } from './ProductAssigner.tsx';

/** Il primo elemento ancora nella pagina e visibile: dove rimettere il focus. */
const firstVisible = (...els: (HTMLElement | null)[]) =>
  els.find((el) => el?.isConnected && el.checkVisibility()) ?? null;

export function CategoriesPage() {
  const { changeCategories, presets } = useVolantini();
  const products = useMemo(() => presetProducts(presets), [presets]);
  const [filter, setFilter] = useState(ALL_PRODUCTS);
  // Finestrella e avviso tengono il loro contenuto anche chiudendo, finché
  // l'animazione non è finita: niente lampi di un altro titolo.
  const [editing, setEditing] = useState<ProductCategory | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deleting, setDeleting] = useState<ProductCategory | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Dal drawer: l'azione parte a drawer chiuso, così il focus non si contende.
  const afterDrawer = useRef<(() => void) | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const drawerButton = useRef<HTMLButtonElement>(null);
  const finalFocus = () => firstVisible(opener.current, newButton.current, drawerButton.current);

  const edit = (c: ProductCategory | null, from: HTMLElement | null) => {
    opener.current = from;
    setEditing(c);
    setEditorOpen(true);
  };
  const askDelete = (c: ProductCategory, from: HTMLElement | null) => {
    opener.current = from;
    setDeleting(c);
    setDeleteOpen(true);
  };
  const fromDrawer = (action: () => void) => {
    afterDrawer.current = action;
    setDrawerOpen(false);
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="grid justify-items-start gap-2">
        <Link
          to="/volantini"
          className="text-muted-foreground text-sm underline underline-offset-4"
        >
          Torna a Volantini
        </Link>
        <h2 className={cn(DISPLAY, 'text-4xl leading-none font-bold')}>Categorie</h2>
        <p className="text-muted-foreground">
          Raggruppano i prodotti nelle Offerte e negli scontrini della Lista della spesa. Spunta i
          prodotti e scegli in fondo la categoria da dare a tutti.
        </p>
      </div>
      <div className="flex min-w-0 items-center gap-2 lg:hidden">
        <CategoryFilter value={filter} onChange={setFilter} />
        <Button ref={drawerButton} variant="outline" onClick={() => setDrawerOpen(true)}>
          <Tags /> Categorie
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:h-[min(72dvh,46rem)] lg:grid-cols-[16rem_minmax(0,1fr)]">
        <CategoryPanel
          className="bg-card hidden rounded-xl border lg:flex"
          products={products}
          filter={filter}
          onFilter={setFilter}
          onEdit={edit}
          onDelete={askDelete}
          newButtonRef={newButton}
        />
        <section aria-label="Prodotti dei preset" className="min-h-0 min-w-0 lg:overflow-auto">
          <ProductAssigner products={products} filter={filter} />
        </section>
      </div>
      <Drawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        onOpenChangeComplete={(open) => {
          if (open) return;
          afterDrawer.current?.();
          afterDrawer.current = null;
        }}
      >
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Categorie</DrawerTitle>
          </DrawerHeader>
          <CategoryPanel
            className="min-h-0 flex-1"
            products={products}
            filter={filter}
            onFilter={(f) => fromDrawer(() => setFilter(f))}
            onEdit={(c) => fromDrawer(() => edit(c, drawerButton.current))}
            onDelete={(c) => fromDrawer(() => askDelete(c, drawerButton.current))}
          />
        </DrawerContent>
      </Drawer>
      <CategoryEditor
        category={editing}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        finalFocus={finalFocus}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent finalFocus={finalFocus}>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancellare «{deleting?.name}»?</AlertDialogTitle>
            <AlertDialogDescription>
              I suoi prodotti restano senza categoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                const id = deleting?.id;
                if (id) changeCategories((c) => removeCategory(c, id));
                setDeleteOpen(false);
              }}
            >
              Sì, cancella
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
