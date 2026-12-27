import { Button } from '@rc/ui/components/button';
import { Card, CardContent, CardHeader } from '@rc/ui/components/card';
import { Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { TiServe } from '../../../components/TiServe.tsx';
import { productPhotoSrc } from '../lib/photo.ts';
import {
  cheapestOption,
  type DispensaProduct,
  type DispensaStore,
  needsBuying,
  unitPrice,
} from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { LevelButtons } from './LevelButtons.tsx';
import { OptionDialog } from './OptionDialog.tsx';
import { ProductDialog } from './ProductDialog.tsx';
import { ProductPhoto } from './ProductPhoto.tsx';
import { StockMovementDialog } from './StockMovementDialog.tsx';

const storeName = (stores: DispensaStore[], id: string | null) =>
  id ? stores.find((s) => s.id === id)?.name : undefined;

/** Quando si è guardato il livello l'ultima volta: «controllato il 12/12». */
const checkedText = (at: string | null) =>
  at === null
    ? 'Livello mai controllato'
    : `Controllato il ${new Date(at).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })}`;

export function ProductCard({
  product,
  lastStoreId,
  onStoreUsed,
}: {
  product: DispensaProduct;
  lastStoreId?: string | undefined;
  onStoreUsed?: ((storeId: string) => void) | undefined;
}) {
  const { stores, tags, deleteProduct, deleteOption, updateProduct, addMovement } = useDispensa();
  const [carico, setCarico] = useState(false);
  const [editingProduct, setEditingProduct] = useState(false);
  const [optionDialog, setOptionDialog] = useState<{ id: string | null } | null>(null);

  // −1 e +1 uno alla volta: finché la scorta non è riletta, un secondo clic (o Invio
  // tenuto premuto) partirebbe dal numero vecchio.
  const moving = useRef(false);
  const move = async (type: 'add' | 'remove') => {
    if (moving.current) return;
    moving.current = true;
    await addMovement(product.id, { type, quantity: 1 });
    moving.current = false;
  };

  const best = cheapestOption(product.options);
  const pieces = Math.max(0, product.currentStock);
  const productTags = tags.filter((t) => product.tagIds.includes(t.id));

  return (
    <Card className="flex flex-col" data-testid="product-card" data-product-name={product.name}>
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-4">
            <ProductPhoto src={productPhotoSrc(product.imageUrl)} />
            <div className="grid gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg leading-tight font-semibold">{product.name}</h3>
                {needsBuying(product) && <TiServe />}
              </div>
              <p className="text-muted-foreground text-xs">
                {product.tracking === 'level' ? 'A occhio' : 'A pezzi'} · {product.unit}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Modifica prodotto"
              onClick={() => setEditingProduct(true)}
            >
              <Pencil className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Elimina prodotto"
              onClick={() => deleteProduct(product.id)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>

        {productTags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {productTags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs leading-none"
                style={{ backgroundColor: `${tag.color}22`, color: tag.color }}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: tag.color }}
                  aria-hidden="true"
                />
                {tag.label}
              </span>
            ))}
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4">
        {/* La scorta: a pezzi il numero con −1 e +1, a occhio il livello. */}
        {product.tracking === 'level' ? (
          <div className="grid gap-2">
            <LevelButtons
              name={product.name}
              level={product.level}
              onChoose={(level) => void updateProduct(product.id, { level })}
            />
            <p className="text-muted-foreground text-xs">{checkedText(product.levelCheckedAt)}</p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Cambia con −1 e +1 senza spostare il fuoco: lo si annuncia. */}
            <p aria-live="polite">
              <span className="text-2xl font-bold tabular-nums" data-testid="current-stock">
                {pieces}
              </span>{' '}
              <span className="text-muted-foreground text-sm">
                {pieces === 1 ? 'pezzo' : 'pezzi'}
              </span>
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                aria-label={`Togli un pezzo di ${product.name}`}
                disabled={pieces <= 0}
                focusableWhenDisabled
                className="aria-disabled:opacity-50"
                onClick={() => void move('remove')}
              >
                <Minus className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label={`Aggiungi un pezzo di ${product.name}`}
                onClick={() => void move('add')}
              >
                <Plus className="size-4" />
              </Button>
              {/* Il carico con quantità, negozio e opzione d'acquisto. */}
              <Button variant="ghost" size="sm" onClick={() => setCarico(true)}>
                Carico…
              </Button>
            </div>
          </div>
        )}

        {/* Opzioni d'acquisto */}
        <div className="flex flex-col gap-2">
          {product.options.map((opt) => {
            const price = unitPrice(opt);
            const isBest = best?.id === opt.id;
            return (
              <div
                key={opt.id}
                className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${
                  isBest ? 'bg-app-soft text-app-soft-foreground border-transparent' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{opt.brand ?? 'Senza marca'}</span>
                  {opt.quality ? <span className="ml-1">{'⭐'.repeat(opt.quality)}</span> : null}
                  {isBest && (
                    <span className="bg-primary text-primary-foreground ml-2 inline-block rounded-full px-2 py-1 align-middle text-xs leading-none whitespace-nowrap">
                      più conveniente
                    </span>
                  )}
                  <div className="text-muted-foreground text-xs">
                    {storeName(stores, opt.storeId) ?? 'Negozio n/d'}
                    {opt.packagePrice != null ? ` · ${opt.packagePrice.toFixed(2)} €` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="whitespace-nowrap tabular-nums">
                    {price !== null ? `${price.toFixed(2)} €/${product.unit}` : '—'}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Modifica opzione"
                    onClick={() => setOptionDialog({ id: opt.id })}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Elimina opzione"
                    onClick={() => deleteOption(product.id, opt.id)}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
          <Button
            variant="outline"
            size="sm"
            className="mt-1 self-start"
            onClick={() => setOptionDialog({ id: null })}
          >
            <Plus className="size-3.5" /> Aggiungi opzione
          </Button>
        </div>
      </CardContent>

      {carico && (
        <StockMovementDialog
          product={product}
          open
          onOpenChange={(o) => !o && setCarico(false)}
          lastStoreId={lastStoreId}
          onStoreUsed={onStoreUsed}
        />
      )}
      {editingProduct && (
        <ProductDialog
          product={product}
          open
          onOpenChange={(o) => !o && setEditingProduct(false)}
        />
      )}
      {optionDialog && (
        <OptionDialog
          product={product}
          option={
            optionDialog.id ? product.options.find((o) => o.id === optionDialog.id) : undefined
          }
          open
          onOpenChange={(o) => !o && setOptionDialog(null)}
        />
      )}
    </Card>
  );
}
