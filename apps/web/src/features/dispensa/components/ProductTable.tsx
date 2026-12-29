// La dispensa in una colonna: una scheda per categoria, nell'ordine scelto e col suo colore;
// dentro una riga per prodotto (foto, nome, quanto ce n'è) e, a richiesta, le sue marche
// coi prezzi. La ricerca e «Ti servono» lasciano i prodotti che passano; le categorie
// restano, e dicono se non ne hanno.
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@rc/ui/components/alert-dialog';
import { Button, buttonVariants } from '@rc/ui/components/button';
import { Card } from '@rc/ui/components/card';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronDown, Plus } from 'lucide-react';
import { type ReactNode, type RefObject, useRef, useState } from 'react';

import { CATEGORY_ICON } from '../../../components/category/categoryIcons.ts';
import { categoryStyle } from '../../../components/category/categoryStyle.ts';
import { TiServe } from '../../../components/TiServe.tsx';
import { productPhotoSrc } from '../lib/photo.ts';
import {
  brandText,
  cheapestPackIds,
  type DispensaGroup,
  type DispensaPack,
  type DispensaProduct,
  euro,
  type GroupRow,
  type GroupSection,
  groupSections,
  groupSummary,
  marcheText,
  matchesSearch,
  neededGroupIds,
  packDetails,
  packName,
  productLabel,
  productTitle,
  sizeText,
} from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { FROM_DISPENSA } from '../lib/useLeavePage.ts';
import type { DispensaShow } from './DispensaFilters.tsx';
import { type GroupAction, GroupActions } from './GroupActions.tsx';
import { ProductPhoto } from './ProductPhoto.tsx';
import { type RowAction, RowActions } from './RowActions.tsx';
import { LevelPill, LevelSelect, PiecesStock } from './StockCell.tsx';
import { StockMovementDialog } from './StockMovementDialog.tsx';

/** ⭐ o 💸, a parole per i lettori di schermo. */
function QualityMark({ choice }: { choice: DispensaProduct['choice'] }) {
  if (choice === 'quality')
    return (
      <span role="img" aria-label="Qualità">
        ⭐
      </span>
    );
  if (choice === 'saving')
    return (
      <span role="img" aria-label="Risparmio">
        💸
      </span>
    );
  return null;
}

const LINK =
  'focus-visible:ring-ring/50 rounded-md underline-offset-4 outline-none hover:underline focus-visible:ring-3';

/**
 * La marca col suo nome (o, senza, il nome del prodotto) col link alla sua pagina: il nome del prodotto sta già nella
 * riga sopra. A parole il nome intero con la confezione.
 */
function VariantTitle({ product }: { product: DispensaProduct }) {
  return (
    <Link
      to="/dispensa/marca/$id"
      params={{ id: product.id }}
      state={FROM_DISPENSA}
      data-product-link={product.id}
      aria-label={productLabel(product)}
      className={`${brandText(product) ? 'font-semibold' : ''} ${LINK}`}
    >
      {brandText(product) || product.name}
    </Link>
  );
}

function Cheapest() {
  return (
    <span className="bg-primary text-primary-foreground inline-block rounded-full px-2 py-1 text-xs leading-none whitespace-nowrap">
      più conveniente
    </span>
  );
}

/** La griglia di una riga: foto, testo, azioni; da `sm` la scorta ha una colonna sua. */
const ROW_GRID = 'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 py-3';

/**
 * Una confezione della marca: «Pacco da 6 2,10 €», poi prezzo al pezzo, per unità e
 * negozio, e «più conveniente» se è quella che costa meno tra tutte quelle del prodotto.
 */
function PackLine({
  product,
  pack,
  store,
  cheapest,
}: {
  product: DispensaProduct;
  pack: DispensaPack;
  store: string | null;
  cheapest: boolean;
}) {
  const details = packDetails(product, pack, store);
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm break-words">
      <span>
        <span className="text-muted-foreground">{packName(pack)}</span>
        {pack.price !== null && (
          <span className="font-medium tabular-nums"> {euro(pack.price)}</span>
        )}
        {details.length > 0 && (
          <span className="text-muted-foreground"> · {details.join(' · ')}</span>
        )}
      </span>
      {cheapest && <Cheapest />}
    </li>
  );
}

interface MarcaProps {
  product: DispensaProduct;
  /** Il nome di un negozio dal suo id. */
  storeName: (id: string | null) => string | null;
  /** Le confezioni più convenienti, di tutta la dispensa. */
  cheapest: ReadonlySet<string>;
  /** −1 e +1 qui solo con più marche: con una sola stanno nella riga del prodotto. */
  stock: boolean;
  onAction: (action: RowAction, product: DispensaProduct, from: HTMLElement | null) => void;
}

/**
 * Una marca, aperta sotto il suo prodotto: foto, ⭐/💸, il titolo che porta alla sua pagina,
 * quanto c'è in un pezzo, una riga per confezione ed Extra. Sul telefono −1/+1 vanno sotto,
 * per lasciare posto al nome.
 */
function MarcaRow({ product, storeName, cheapest, stock, onAction }: MarcaProps) {
  const size = sizeText(product);
  return (
    <li
      data-testid="product-row"
      data-product-name={productTitle(product)}
      // La colonna della scorta solo se c'è: vuota, il suo spazio spingerebbe il ⋯ a sinistra.
      className={`${ROW_GRID} ${stock ? 'sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]' : ''}`}
    >
      <div className={stock ? 'row-span-2 self-start sm:row-span-1 sm:self-center' : ''}>
        <ProductPhoto src={productPhotoSrc(product.imageUrl)} small />
      </div>
      <div className="grid min-w-0 gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <QualityMark choice={product.choice} />
          <VariantTitle product={product} />
          {size && <span className="text-muted-foreground text-sm">{size}</span>}
        </span>
        <ul aria-label={`Confezioni di ${productTitle(product)}`} className="grid gap-1">
          {product.packs.map((pack) => (
            <PackLine
              key={pack.id}
              product={product}
              pack={pack}
              store={storeName(pack.storeId)}
              cheapest={cheapest.has(pack.id)}
            />
          ))}
        </ul>
        {product.note && <p className="text-muted-foreground text-xs">{product.note}</p>}
      </div>
      {stock && (
        <div className="col-start-2 row-start-2 sm:col-start-auto sm:row-start-auto">
          <PiecesStock product={product} />
        </div>
      )}
      {/* Il posto della freccia del prodotto: i ⋯ (e −1/+1) stanno in colonna con quelli sopra. */}
      <div className="col-start-3 row-start-1 flex items-center gap-1 sm:col-start-auto sm:row-start-auto">
        <RowActions product={product} onAction={onAction} />
        <span aria-hidden className="size-8 shrink-0" />
      </div>
    </li>
  );
}

interface ProductRowProps {
  row: GroupRow;
  needed: boolean;
  open: boolean;
  onToggle: () => void;
  /** I negozi e le confezioni più convenienti: si calcolano sull'elenco intero. */
  marca: Pick<MarcaProps, 'storeName' | 'cheapest'>;
  onAction: MarcaProps['onAction'];
  onGroupAction: (action: GroupAction, group: DispensaGroup, from: HTMLElement | null) => void;
}

/**
 * Un prodotto: foto (della prima marca che ne ha una), nome col link alla sua pagina,
 * «ti serve!», sotto le marche; a destra il livello e il totale (a occhio il menu del
 * livello), −1/+1 con una marca sola, il menu ⋯ e la freccia che apre marche e prezzi.
 * Sul telefono livello e scorta vanno sotto il nome.
 */
function ProductRow({
  row,
  needed,
  open,
  onToggle,
  marca,
  onAction,
  onGroupAction,
}: ProductRowProps) {
  const { group, variants } = row;
  const listId = `dispensa-marche-${group.id}`;
  const summary = groupSummary(group, variants);
  const photo = variants.find((v) => v.imageUrl)?.imageUrl ?? null;
  const single = variants.length === 1 ? variants[0] : undefined;
  return (
    <li>
      <div
        data-testid="group-row"
        data-group-name={group.name}
        className={`${ROW_GRID} sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]`}
      >
        <div className="row-span-2 self-start sm:row-span-1 sm:self-center">
          <ProductPhoto src={productPhotoSrc(photo)} small />
        </div>
        <div className="grid min-w-0 gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <Link
              to="/dispensa/prodotto/$id"
              params={{ id: group.id }}
              state={FROM_DISPENSA}
              data-group-link={group.id}
              className={`font-semibold ${LINK}`}
            >
              {group.name}
            </Link>
            {needed && <TiServe />}
          </span>
          <p className="text-muted-foreground text-xs break-words">{marcheText(variants)}</p>
        </div>
        <div className="col-span-2 col-start-2 row-start-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-auto sm:row-start-auto sm:justify-end">
          {group.tracking === 'level' ? (
            <LevelSelect group={group} />
          ) : (
            <>
              {summary.level !== null && <LevelPill level={summary.level} />}
              <span className="text-muted-foreground text-sm tabular-nums">{summary.total}</span>
              {single && <PiecesStock product={single} />}
            </>
          )}
        </div>
        <div className="col-start-3 row-start-1 flex items-center gap-1 sm:col-start-auto sm:row-start-auto">
          <GroupActions group={group} onAction={onGroupAction} />
          <Button
            variant="ghost"
            size="icon-sm"
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-label={`Mostra marche e prezzi di ${group.name}`}
            onClick={onToggle}
          >
            <ChevronDown className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </Button>
        </div>
      </div>
      {open && (
        <div id={listId} className="mb-3 ml-3 grid gap-2 border-l pl-3 sm:ml-15">
          {variants.length > 0 && (
            <ul className="divide-y">
              {variants.map((p) => (
                <MarcaRow
                  key={p.id}
                  product={p}
                  stock={p.tracking === 'pieces' && variants.length > 1}
                  onAction={onAction}
                  {...marca}
                />
              ))}
            </ul>
          )}
          <Link
            to="/dispensa/marca/nuova"
            search={{ prodotto: group.id }}
            state={FROM_DISPENSA}
            aria-label={`Aggiungi una marca a ${group.name}`}
            className={`${buttonVariants({ variant: 'ghost', size: 'sm' })} justify-self-start`}
          >
            <Plus /> Aggiungi una marca
          </Link>
        </div>
      )}
    </li>
  );
}

/** Le categorie senza: il pacco e il grigio. */
const NO_CATEGORY = { icon: 'package', color: 'grigio' } as const;

const countText = (n: number) => (n === 1 ? '1 prodotto' : `${n} prodotti`);
const neededText = (n: number) => (n === 1 ? '1 ti serve' : `${n} ti servono`);

/**
 * Una categoria: la testata nel suo colore con l'icona, il nome e quanti prodotti (e quanti
 * ti servono) ha in tutto; sotto i prodotti che passano ricerca e filtro. Senza, lo dice.
 */
function CategoryCard({
  section,
  rows,
  neededCount,
  emptyText,
  children,
}: {
  section: GroupSection;
  rows: number;
  neededCount: number;
  emptyText: string;
  children: ReactNode;
}) {
  const headingId = `dispensa-section-${section.key}`;
  const look = section.section ?? NO_CATEGORY;
  const { Icon } = CATEGORY_ICON[look.icon];
  const total = section.rows.length;
  return (
    <Card
      data-testid="dispensa-section"
      role="region"
      aria-labelledby={headingId}
      className="gap-0 py-0"
    >
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3"
        style={categoryStyle(look.color)}
      >
        <Icon className="size-5 shrink-0" aria-hidden />
        <h2 id={headingId} className="text-lg leading-tight font-semibold">
          {section.title}
        </h2>
        <p className="ml-auto text-sm font-medium">
          {countText(total)}
          {neededCount > 0 && ` · ${neededText(neededCount)}`}
        </p>
      </div>
      {rows === 0 ? (
        <p className="text-muted-foreground px-4 py-4 text-sm">
          {total === 0 ? 'Nessun prodotto in questa categoria.' : emptyText}
        </p>
      ) : (
        <ul className="divide-y px-4">{children}</ul>
      )}
    </Card>
  );
}

/** Cosa si sta eliminando: una marca o un prodotto (con quante marche ha). */
type Deleting =
  | { kind: 'product'; product: DispensaProduct }
  | { kind: 'group'; group: DispensaGroup; variants: number };

const deleteTitle = (d: Deleting | null) => {
  if (!d) return '';
  return d.kind === 'product'
    ? `Eliminare «${productLabel(d.product)}»?`
    : `Eliminare il prodotto «${d.group.name}»?`;
};

const deleteText = (d: Deleting | null) => {
  if (d?.kind !== 'group') return 'Spariscono anche la scorta e la foto.';
  if (d.variants === 0) return 'Non ha marche.';
  const what = d.variants === 1 ? 'la sua marca' : `le sue ${d.variants} marche`;
  return `Spariscono anche ${what}, con la scorta e le foto.`;
};

/** Cosa dice una categoria con prodotti, ma nessuno che passa ricerca e filtro. */
const emptyText = (query: string, show: DispensaShow) => {
  const searching = query.trim() !== '';
  if (show === 'needed')
    return searching ? 'Niente che ti serve qui, con questa ricerca.' : 'Niente che ti serve qui.';
  return 'Nessun prodotto trovato qui.';
};

export function ProductTable({
  newButton,
  query,
  show,
}: {
  /** «Nuovo prodotto»: dopo un'eliminazione il fuoco va lì, la riga non c'è più. */
  newButton: RefObject<HTMLAnchorElement | null>;
  query: string;
  /** `all` o `needed`: «Da controllare» sta al posto della tabella. */
  show: DispensaShow;
}) {
  const { groups, products, sections, stores, deleteProduct, deleteGroup, returnFocus } =
    useDispensa();
  const marca = {
    storeName: (id: string | null) => stores.find((s) => s.id === id)?.name ?? null,
    cheapest: cheapestPackIds(products),
  };
  const needed = neededGroupIds(groups, products);
  const passes = (row: GroupRow) =>
    matchesSearch(row, query) && (show !== 'needed' || needed.has(row.group.id));

  // I prodotti con le marche aperte. Tornando dalla pagina di una marca, la sua riga è
  // aperta: il fuoco va sul suo link.
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(() => {
    const target = returnFocus.current;
    const back =
      target && target !== 'new' && 'productId' in target
        ? products.find((p) => p.id === target.productId)?.groupId
        : undefined;
    return new Set(back ? [back] : []);
  });
  const toggle = (id: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const [loading, setLoading] = useState<DispensaProduct | null>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Memoria di sessione: l'ultimo negozio usato precompila i carichi.
  const [lastStoreId, setLastStoreId] = useState<string | undefined>(undefined);
  const opener = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const deleted = useRef(false);

  const askDelete = (what: Deleting) => {
    deleted.current = false;
    setDeleting(what);
    setDeleteOpen(true);
  };

  const onAction = (action: RowAction, product: DispensaProduct, from: HTMLElement | null) => {
    opener.current = from;
    if (action === 'edit')
      void navigate({
        to: '/dispensa/marca/$id',
        params: { id: product.id },
        state: FROM_DISPENSA,
      });
    else if (action === 'load') setLoading(product);
    else askDelete({ kind: 'product', product });
  };

  const onGroupAction = (action: GroupAction, group: DispensaGroup, from: HTMLElement | null) => {
    opener.current = from;
    if (action === 'add')
      void navigate({
        to: '/dispensa/marca/nuova',
        search: { prodotto: group.id },
        state: FROM_DISPENSA,
      });
    else if (action === 'edit')
      void navigate({
        to: '/dispensa/prodotto/$id',
        params: { id: group.id },
        state: FROM_DISPENSA,
      });
    else
      askDelete({
        kind: 'group',
        group,
        variants: products.filter((p) => p.groupId === group.id).length,
      });
  };

  const confirmDelete = () => {
    deleted.current = true;
    setDeleteOpen(false);
    if (deleting?.kind === 'product') void deleteProduct(deleting.product.id);
    else if (deleting) void deleteGroup(deleting.group.id);
  };

  return (
    <div className="grid gap-6">
      {groupSections(groups, products, sections).map((section) => {
        const rows = section.rows.filter(passes);
        return (
          <CategoryCard
            key={section.key}
            section={section}
            rows={rows.length}
            neededCount={section.rows.filter((r) => needed.has(r.group.id)).length}
            emptyText={emptyText(query, show)}
          >
            {rows.map((row) => (
              <ProductRow
                key={row.group.id}
                row={row}
                needed={needed.has(row.group.id)}
                open={openIds.has(row.group.id)}
                onToggle={() => toggle(row.group.id)}
                marca={marca}
                onAction={onAction}
                onGroupAction={onGroupAction}
              />
            ))}
          </CategoryCard>
        );
      })}

      {loading && (
        <StockMovementDialog
          key={loading.id}
          product={loading}
          open
          onOpenChange={(o) => !o && setLoading(null)}
          lastStoreId={lastStoreId}
          onStoreUsed={setLastStoreId}
        />
      )}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent
          finalFocus={() => (deleted.current ? newButton.current : opener.current) ?? true}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTitle(deleting)}</AlertDialogTitle>
            <AlertDialogDescription>{deleteText(deleting)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <Button variant="destructive" onClick={confirmDelete}>
              Sì, elimina
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
