// La dispensa come il foglio «Prodotti casa»: una scheda per sezione e, dentro, le voci,
// ognuna con il suo totale e le sue varianti sotto. Da `lg` una tabella (un `tbody` per
// voce); più stretto, righe compatte con le stesse cose.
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
import { Card, CardContent, CardHeader } from '@rc/ui/components/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@rc/ui/components/table';
import { Link, useNavigate } from '@tanstack/react-router';
import { type RefObject, useRef, useState } from 'react';

import { TiServe } from '../../../components/TiServe.tsx';
import { useWide } from '../../volantini/lib/useWide.ts';
import { productPhotoSrc } from '../lib/photo.ts';
import {
  cheapestIds,
  type DispensaGroup,
  type DispensaProduct,
  euro,
  type GroupRow,
  type GroupSection,
  groupSections,
  groupSummary,
  neededGroupIds,
  productLabel,
  productTitle,
  sizeText,
  unitPriceText,
} from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { FROM_DISPENSA } from '../lib/useLeavePage.ts';
import { type GroupAction, GroupActions } from './GroupActions.tsx';
import { ProductPhoto } from './ProductPhoto.tsx';
import { type RowAction, RowActions } from './RowActions.tsx';
import { LevelSelect, PiecesStock } from './StockCell.tsx';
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
 * Il nome della voce, col link alla sua pagina; «ti serve!» quando è finita o ne resta poco;
 * a pezzi quanto ce n'è in tutto («5 pezzi · 4,5 litri · medio»).
 */
function GroupTitle({ row, needed }: { row: GroupRow; needed: boolean }) {
  const { group, variants } = row;
  return (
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
      {group.tracking === 'pieces' && (
        <span className="text-muted-foreground text-sm">{groupSummary(group, variants).text}</span>
      )}
    </span>
  );
}

/** Una voce ancora senza marche né confezioni. */
function NoVariants({ group }: { group: DispensaGroup }) {
  return (
    <p className="text-muted-foreground text-sm">
      Nessuna marca.{' '}
      <Link
        to="/dispensa/marca/nuova"
        search={{ prodotto: group.id }}
        state={FROM_DISPENSA}
        aria-label={`Aggiungi una marca a ${group.name}`}
        className={`text-foreground font-medium underline ${LINK}`}
      >
        Aggiungi una marca
      </Link>
    </p>
  );
}

/**
 * La marca (o, senza, il nome) col link alla pagina della variante: il nome della voce sta
 * già nella riga sopra. A parole il nome intero con la confezione.
 */
function VariantTitle({ product }: { product: DispensaProduct }) {
  return (
    <Link
      to="/dispensa/marca/$id"
      params={{ id: product.id }}
      state={FROM_DISPENSA}
      data-product-link={product.id}
      aria-label={productLabel(product)}
      className={`${product.brand ? 'font-semibold' : ''} ${LINK}`}
    >
      {product.brand ?? product.name}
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

interface RowProps {
  product: DispensaProduct;
  store: string | null;
  cheapest: boolean;
  onAction: (action: RowAction, product: DispensaProduct, from: HTMLElement | null) => void;
}

/** −1 e +1 solo a pezzi: a occhio il livello sta nella riga della voce. */
const Stock = ({ product }: { product: DispensaProduct }) =>
  product.tracking === 'pieces' ? <PiecesStock product={product} /> : null;

function TableRowOf({ product, store, cheapest, onAction }: RowProps) {
  const unit = unitPriceText(product);
  return (
    <TableRow data-testid="product-row" data-product-name={productTitle(product)}>
      <TableCell>
        <ProductPhoto src={productPhotoSrc(product.imageUrl)} small />
      </TableCell>
      <TableCell className="break-words whitespace-normal">
        <div className="grid gap-1">
          <span>
            <VariantTitle product={product} />
          </span>
          {product.note && <p className="text-muted-foreground text-xs">{product.note}</p>}
        </div>
      </TableCell>
      <TableCell className="text-center">
        <QualityMark choice={product.choice} />
      </TableCell>
      <TableCell className="break-words whitespace-normal">{sizeText(product)}</TableCell>
      <TableCell className="text-right whitespace-normal">
        <div className="grid justify-items-end gap-1">
          <span className="tabular-nums">
            {product.packagePrice === null ? '—' : euro(product.packagePrice)}
          </span>
          {unit && <span className="text-muted-foreground text-xs tabular-nums">{unit}</span>}
          {cheapest && <Cheapest />}
        </div>
      </TableCell>
      <TableCell className="break-words whitespace-normal">{store}</TableCell>
      <TableCell>
        <Stock product={product} />
      </TableCell>
      <TableCell>
        <RowActions product={product} onAction={onAction} />
      </TableCell>
    </TableRow>
  );
}

function CompactRow({ product, store, cheapest, onAction }: RowProps) {
  const where = [sizeText(product), store].filter(Boolean).join(' · ');
  const price = [
    product.packagePrice === null ? null : euro(product.packagePrice),
    unitPriceText(product),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li
      data-testid="product-row"
      data-product-name={productTitle(product)}
      className="flex gap-3 py-3"
    >
      <ProductPhoto src={productPhotoSrc(product.imageUrl)} small />
      <div className="grid min-w-0 flex-1 content-start gap-1">
        <span className="flex items-start gap-2">
          <QualityMark choice={product.choice} />
          <VariantTitle product={product} />
        </span>
        {where && <p className="text-muted-foreground text-xs">{where}</p>}
        {(price || cheapest) && (
          <p className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
            {price}
            {cheapest && <Cheapest />}
          </p>
        )}
        {product.note && <p className="text-muted-foreground text-xs">{product.note}</p>}
        {product.tracking === 'pieces' && (
          <div className="pt-1">
            <PiecesStock product={product} />
          </div>
        )}
      </div>
      <div className="shrink-0">
        <RowActions product={product} onAction={onAction} />
      </div>
    </li>
  );
}

interface GroupProps {
  row: GroupRow;
  needed: boolean;
  /** Il negozio e se è la variante più conveniente: si calcolano sull'elenco intero. */
  variantRow: (product: DispensaProduct) => Omit<RowProps, 'product' | 'onAction'>;
  onAction: RowProps['onAction'];
  onGroupAction: (action: GroupAction, group: DispensaGroup, from: HTMLElement | null) => void;
}

/** Da `lg`: la riga della voce, poi le sue varianti, in un `tbody` per voce. */
function WideGroup({ row, needed, variantRow, onAction, onGroupAction }: GroupProps) {
  const { group, variants } = row;
  return (
    <TableBody className="border-b-2">
      <TableRow
        data-testid="group-row"
        data-group-name={group.name}
        className="bg-muted/50 hover:bg-muted/50"
      >
        <TableCell colSpan={6} className="whitespace-normal">
          <GroupTitle row={row} needed={needed} />
        </TableCell>
        <TableCell>{group.tracking === 'level' && <LevelSelect group={group} />}</TableCell>
        <TableCell>
          <GroupActions group={group} onAction={onGroupAction} />
        </TableCell>
      </TableRow>
      {variants.length === 0 ? (
        <TableRow>
          <TableCell colSpan={8} className="whitespace-normal">
            <NoVariants group={group} />
          </TableCell>
        </TableRow>
      ) : (
        variants.map((p) => (
          <TableRowOf key={p.id} product={p} onAction={onAction} {...variantRow(p)} />
        ))
      )}
    </TableBody>
  );
}

/** Sotto `lg`: la voce e, rientrate, le sue varianti. */
function CompactGroup({ row, needed, variantRow, onAction, onGroupAction }: GroupProps) {
  const { group, variants } = row;
  return (
    <li className="grid gap-2 py-3">
      <div data-testid="group-row" data-group-name={group.name} className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <GroupTitle row={row} needed={needed} />
        </div>
        {group.tracking === 'level' && <LevelSelect group={group} />}
        <GroupActions group={group} onAction={onGroupAction} />
      </div>
      {variants.length === 0 ? (
        <NoVariants group={group} />
      ) : (
        <ul className="divide-y border-l pl-3">
          {variants.map((p) => (
            <CompactRow key={p.id} product={p} onAction={onAction} {...variantRow(p)} />
          ))}
        </ul>
      )}
    </li>
  );
}

function SectionCard({
  section,
  wide,
  needed,
  ...rest
}: {
  section: GroupSection;
  wide: boolean;
  needed: Set<string>;
} & Omit<GroupProps, 'row' | 'needed'>) {
  const headingId = `dispensa-section-${section.key}`;
  const count = section.rows.length;
  return (
    <Card data-testid="dispensa-section" role="region" aria-labelledby={headingId}>
      <CardHeader className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg leading-tight font-semibold">
          {section.title}
        </h2>
        <p className="text-muted-foreground text-sm">
          {count === 1 ? '1 prodotto' : `${count} prodotti`}
        </p>
      </CardHeader>
      <CardContent>
        {count === 0 ? (
          <p className="text-muted-foreground text-sm">Nessun prodotto in questa categoria.</p>
        ) : wide ? (
          // Larghezze fisse: le colonne di tutte le sezioni stanno una sotto l'altra, come
          // in un foglio solo. Il prodotto prende quello che resta.
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Foto</TableHead>
                <TableHead>Prodotto</TableHead>
                <TableHead className="w-16 text-center">Qualità</TableHead>
                <TableHead className="w-28">Confezione</TableHead>
                <TableHead className="w-32 text-right">Prezzo</TableHead>
                <TableHead className="w-28">Negozio</TableHead>
                <TableHead className="w-32">Scorta</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Azioni</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            {section.rows.map((row) => (
              <WideGroup key={row.group.id} row={row} needed={needed.has(row.group.id)} {...rest} />
            ))}
          </Table>
        ) : (
          <ul className="divide-y">
            {section.rows.map((row) => (
              <CompactGroup
                key={row.group.id}
                row={row}
                needed={needed.has(row.group.id)}
                {...rest}
              />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Cosa si sta eliminando: una variante o una voce (con quante varianti ha). */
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

export function ProductTable({
  newButton,
}: {
  /** «Nuova voce»: dopo un'eliminazione il fuoco va lì, la riga non c'è più. */
  newButton: RefObject<HTMLAnchorElement | null>;
}) {
  const { groups, products, sections, stores, deleteProduct, deleteGroup } = useDispensa();
  const wide = useWide('lg');
  const cheapest = cheapestIds(products);
  const storeName = (id: string | null) => stores.find((s) => s.id === id)?.name ?? null;
  const variantRow = (p: DispensaProduct) => ({
    store: storeName(p.storeId),
    cheapest: cheapest.has(p.id),
  });
  const needed = neededGroupIds(groups, products);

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
      {groupSections(groups, products, sections).map((section) => (
        <SectionCard
          key={section.key}
          section={section}
          wide={wide}
          needed={needed}
          variantRow={variantRow}
          onAction={onAction}
          onGroupAction={onGroupAction}
        />
      ))}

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
