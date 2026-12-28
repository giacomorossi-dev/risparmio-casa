// La dispensa come il foglio «Prodotti casa»: una scheda per sezione e, dentro, un
// prodotto per riga. Da `lg` una tabella; più stretto, righe compatte con le stesse cose.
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
  type DispensaProduct,
  euro,
  neededIds,
  productLabel,
  productTitle,
  type SectionGroup,
  sectionGroups,
  sizeText,
  unitPriceText,
} from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { FROM_DISPENSA } from '../lib/useLeaveProductPage.ts';
import { ProductPhoto } from './ProductPhoto.tsx';
import { type RowAction, RowActions } from './RowActions.tsx';
import { StockCell } from './StockCell.tsx';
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

/**
 * Marca in grassetto e nome, come si dice al negozio, col link alla pagina del prodotto;
 * «ti serve!» quando stanno finendo lui e le sue alternative (stesso nome, stessa sezione).
 */
function Title({ product, needed }: { product: DispensaProduct; needed: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      {/* Niente precaricamento: la pagina non ha dati suoi da leggere (li ha la Dispensa), e
          col precaricamento il menu ⋯ appena chiuso di un'altra riga a volte restava aperto. */}
      <Link
        to="/dispensa/prodotto/$id"
        params={{ id: product.id }}
        state={FROM_DISPENSA}
        data-product-link={product.id}
        preload={false}
        className="focus-visible:ring-ring/50 rounded-md underline-offset-4 outline-none hover:underline focus-visible:ring-3"
      >
        {product.brand && <span className="font-semibold">{product.brand} </span>}
        {product.name}
      </Link>
      {needed && <TiServe />}
    </span>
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
  needed: boolean;
  onAction: (action: RowAction, product: DispensaProduct, from: HTMLElement | null) => void;
}

function TableRowOf({ product, store, cheapest, needed, onAction }: RowProps) {
  const unit = unitPriceText(product);
  return (
    <TableRow data-testid="product-row" data-product-name={productTitle(product)}>
      <TableCell>
        <ProductPhoto src={productPhotoSrc(product.imageUrl)} small />
      </TableCell>
      <TableCell className="break-words whitespace-normal">
        <div className="grid gap-1">
          <Title product={product} needed={needed} />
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
        <StockCell product={product} />
      </TableCell>
      <TableCell>
        <RowActions product={product} onAction={onAction} />
      </TableCell>
    </TableRow>
  );
}

function CompactRow({ product, store, cheapest, needed, onAction }: RowProps) {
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
          <Title product={product} needed={needed} />
        </span>
        {where && <p className="text-muted-foreground text-xs">{where}</p>}
        {(price || cheapest) && (
          <p className="flex flex-wrap items-center gap-2 text-sm tabular-nums">
            {price}
            {cheapest && <Cheapest />}
          </p>
        )}
        {product.note && <p className="text-muted-foreground text-xs">{product.note}</p>}
        <div className="pt-1">
          <StockCell product={product} />
        </div>
      </div>
      <div className="shrink-0">
        <RowActions product={product} onAction={onAction} />
      </div>
    </li>
  );
}

function SectionCard({
  group,
  wide,
  row,
  onAction,
}: {
  group: SectionGroup;
  wide: boolean;
  /** Il negozio e se è il più conveniente: si calcolano sull'elenco intero. */
  row: (product: DispensaProduct) => Omit<RowProps, 'product' | 'onAction'>;
  onAction: RowProps['onAction'];
}) {
  const headingId = `dispensa-section-${group.key}`;
  const count = group.products.length;
  return (
    <Card data-testid="dispensa-section" role="region" aria-labelledby={headingId}>
      <CardHeader className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} className="text-lg leading-tight font-semibold">
          {group.title}
        </h2>
        <p className="text-muted-foreground text-sm">
          {count === 1 ? '1 prodotto' : `${count} prodotti`}
        </p>
      </CardHeader>
      <CardContent>
        {count === 0 ? (
          <p className="text-muted-foreground text-sm">Nessun prodotto in questa sezione.</p>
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
            <TableBody>
              {group.products.map((p) => (
                <TableRowOf key={p.id} product={p} onAction={onAction} {...row(p)} />
              ))}
            </TableBody>
          </Table>
        ) : (
          <ul className="divide-y">
            {group.products.map((p) => (
              <CompactRow key={p.id} product={p} onAction={onAction} {...row(p)} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ProductTable({
  newButton,
}: {
  /** «Nuovo prodotto»: dopo un'eliminazione il fuoco va lì, la riga non c'è più. */
  newButton: RefObject<HTMLAnchorElement | null>;
}) {
  const { products, sections, stores, deleteProduct } = useDispensa();
  const wide = useWide('lg');
  const cheapest = cheapestIds(products);
  const needed = neededIds(products);
  const storeName = (id: string | null) => stores.find((s) => s.id === id)?.name ?? null;
  const row = (p: DispensaProduct) => ({
    store: storeName(p.storeId),
    cheapest: cheapest.has(p.id),
    needed: needed.has(p.id),
  });

  const [loading, setLoading] = useState<DispensaProduct | null>(null);
  const [deleting, setDeleting] = useState<DispensaProduct | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Memoria di sessione: l'ultimo negozio usato precompila i carichi.
  const [lastStoreId, setLastStoreId] = useState<string | undefined>(undefined);
  const opener = useRef<HTMLElement | null>(null);
  const navigate = useNavigate();
  const deleted = useRef(false);

  const onAction = (action: RowAction, product: DispensaProduct, from: HTMLElement | null) => {
    opener.current = from;
    if (action === 'edit')
      void navigate({
        to: '/dispensa/prodotto/$id',
        params: { id: product.id },
        state: FROM_DISPENSA,
      });
    else if (action === 'load') setLoading(product);
    else {
      deleted.current = false;
      setDeleting(product);
      setDeleteOpen(true);
    }
  };

  return (
    <div className="grid gap-6">
      {sectionGroups(products, sections).map((group) => (
        <SectionCard key={group.key} group={group} wide={wide} row={row} onAction={onAction} />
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
            <AlertDialogTitle>
              Eliminare «{deleting ? productLabel(deleting) : ''}»?
            </AlertDialogTitle>
            <AlertDialogDescription>Spariscono anche la scorta e la foto.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                deleted.current = true;
                setDeleteOpen(false);
                if (deleting) void deleteProduct(deleting.id);
              }}
            >
              Sì, elimina
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
