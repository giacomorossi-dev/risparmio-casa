// La pagina delle categorie: in alto l'elenco compatto (ognuna col numero dei
// suoi prodotti e la matita), sotto i prodotti dei preset da assegnare.

import {
  EXAMPLE_CATEGORIES,
  MAX_CATEGORIES,
  type ProductCategory,
  randomId,
  sortedCategories,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Pencil, Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { DISPLAY } from '../components/Price.tsx';
import { categoryCounts, presetProducts } from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { CategoryEditor } from './CategoryEditor.tsx';
import { ProductAssigner } from './ProductAssigner.tsx';

const countText = (n: number) =>
  n === 0 ? 'nessun prodotto' : `${n} prodott${n === 1 ? 'o' : 'i'}`;

export function CategoriesPage() {
  const { categories, changeCategories, presets } = useVolantini();
  // La categoria della finestrella (null: nuova) resta anche chiudendo, finché
  // l'animazione di chiusura non è finita: niente lampi di un altro titolo.
  const [editing, setEditing] = useState<ProductCategory | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  // Chi ha aperto la finestrella, per rimettergli il focus; se non c'è più
  // (la categoria è stata cancellata) va su "Nuova categoria".
  const opener = useRef<HTMLElement | null>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const edit = (c: ProductCategory | null, from: HTMLElement) => {
    opener.current = from;
    setEditing(c);
    setEditorOpen(true);
  };
  const products = useMemo(() => presetProducts(presets), [presets]);
  const counts = categoryCounts(products, categories);
  const list = sortedCategories(categories.list);

  const addExamples = () =>
    changeCategories((c) => ({
      ...c,
      list: [...c.list, ...EXAMPLE_CATEGORIES.map((e) => ({ ...e, id: randomId() }))],
    }));

  return (
    <div className="grid max-w-3xl gap-8">
      <div className="grid justify-items-start gap-2">
        <Link
          to="/volantini"
          className="text-muted-foreground text-sm underline underline-offset-4"
        >
          Torna a Volantini
        </Link>
        <h2 className={cn(DISPLAY, 'text-4xl leading-none font-bold')}>Categorie</h2>
        <p className="text-muted-foreground">
          Raggruppano i prodotti nelle Offerte e negli scontrini della Lista della spesa.
        </p>
      </div>
      <section aria-label="Le categorie" className="grid justify-items-start gap-3">
        {list.length === 0 ? (
          <div className="grid justify-items-start gap-2 rounded-lg border border-dashed p-4">
            <p className="text-muted-foreground">
              Ancora nessuna categoria. Puoi partire da quelle di esempio (Alimenti, Bevande,
              Surgelati, Pulizia casa, Igiene personale, Animali) e cambiarle dopo.
            </p>
            <Button size="sm" onClick={addExamples}>
              Aggiungi le categorie di esempio
            </Button>
          </div>
        ) : (
          <ul
            aria-label="Le tue categorie"
            className="grid w-full grid-cols-1 gap-1.5 sm:grid-cols-2"
          >
            {list.map((c) => (
              <li
                key={c.id}
                className="bg-card flex items-center gap-2 rounded-lg border py-1.5 pr-1.5 pl-2.5"
              >
                <CategoryBadge category={c} withName className="flex-1 font-medium" />
                <span className="text-muted-foreground text-xs whitespace-nowrap">
                  {countText(counts.get(c.id) ?? 0)}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Modifica ${c.name}`}
                  onClick={(e) => edit(c, e.currentTarget)}
                >
                  <Pencil />
                </Button>
              </li>
            ))}
          </ul>
        )}
        {categories.list.length < MAX_CATEGORIES && (
          <Button
            ref={newButton}
            variant="outline"
            size="sm"
            onClick={(e) => edit(null, e.currentTarget)}
          >
            <Plus /> Nuova categoria
          </Button>
        )}
      </section>
      <section aria-labelledby="vl-cat-products" className="grid gap-3">
        <div>
          <h3 id="vl-cat-products" className={cn(DISPLAY, 'text-2xl font-bold')}>
            Prodotti
          </h3>
          <p className="text-muted-foreground text-sm">
            Spunta i prodotti e scegli in basso la categoria da dare a tutti.
          </p>
        </div>
        <ProductAssigner products={products} />
      </section>
      <CategoryEditor
        category={editing}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        finalFocus={() => (opener.current?.isConnected ? opener.current : newButton.current)}
      />
    </div>
  );
}
