import { z } from '@hono/zod-openapi';
import type {
  DispensaProduct,
  DispensaProductOption,
  DispensaStockMovement,
  DispensaStore,
  DispensaTag,
} from '@rc/db';

// ─── Tag ─────────────────────────────────────────────────────────────────────

export const TagInput = z
  .object({
    label: z.string().min(1).max(60),
    color: z
      .string()
      .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'Colore esadecimale non valido'),
  })
  .openapi('DispensaTagInput');

export const Tag = z
  .object({
    id: z.string().uuid(),
    label: z.string(),
    color: z.string(),
    createdAt: z.string(),
  })
  .openapi('DispensaTag');

export const toTag = (row: DispensaTag): z.infer<typeof Tag> => ({
  id: row.id,
  label: row.label,
  color: row.color,
  createdAt: row.createdAt.toISOString(),
});

// ─── Negozio ─────────────────────────────────────────────────────────────────

export const StoreInput = z
  .object({
    name: z.string().min(1).max(120),
    address: z.string().max(240).optional(),
  })
  .openapi('DispensaStoreInput');

export const Store = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    address: z.string().nullable(),
    createdAt: z.string(),
  })
  .openapi('DispensaStore');

export const toStore = (row: DispensaStore): z.infer<typeof Store> => ({
  id: row.id,
  name: row.name,
  address: row.address,
  createdAt: row.createdAt.toISOString(),
});

// ─── Opzione d'acquisto ──────────────────────────────────────────────────────

export const OptionInput = z
  .object({
    brand: z.string().max(120).optional(),
    storeId: z.string().uuid().optional(),
    packageQty: z.number().positive(),
    packagePrice: z.number().nonnegative().optional(),
    quality: z.number().int().min(1).max(3).optional(),
    note: z.string().max(240).optional(),
  })
  .openapi('DispensaOptionInput');

export const Option = z
  .object({
    id: z.string().uuid(),
    productId: z.string().uuid(),
    brand: z.string().nullable(),
    storeId: z.string().uuid().nullable(),
    packageQty: z.number(),
    packagePrice: z.number().nullable(),
    /** € per unità di misura del prodotto = packagePrice / packageQty */
    unitPrice: z.number().nullable(),
    quality: z.number().int().nullable(),
    note: z.string().nullable(),
  })
  .openapi('DispensaOption');

export const toOption = (row: DispensaProductOption): z.infer<typeof Option> => {
  const packageQty = Number(row.packageQty);
  const packagePrice = row.packagePrice === null ? null : Number(row.packagePrice);
  const unitPrice = packagePrice !== null && packageQty > 0 ? packagePrice / packageQty : null;
  return {
    id: row.id,
    productId: row.productId,
    brand: row.brand,
    storeId: row.storeId,
    packageQty,
    packagePrice,
    unitPrice,
    quality: row.quality,
    note: row.note,
  };
};

// ─── Prodotto ────────────────────────────────────────────────────────────────

export const ProductInput = z
  .object({
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    unit: z.string().min(1).max(40),
    tagIds: z.array(z.string().uuid()).optional(),
    /** a pezzi (i movimenti) o a occhio (un livello) */
    tracking: z.enum(['pieces', 'level']).optional(),
    /** a occhio: 0 finito, 1 poco, 2 medio, 3 tanto. Segna la data del controllo, anche se è lo stesso. */
    level: z.number().int().min(0).max(3).optional(),
  })
  .openapi('DispensaProductInput');

export const Product = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    description: z.string().nullable(),
    unit: z.string(),
    imageUrl: z.string().nullable(),
    tagIds: z.array(z.string().uuid()),
    options: z.array(Option),
    /** scorta corrente (pezzi) = Σ carichi − Σ scarichi */
    currentStock: z.number(),
    tracking: z.enum(['pieces', 'level']),
    level: z.number().int().nullable(),
    /** l'ultima volta che si è scelto o confermato il livello */
    levelCheckedAt: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('DispensaProduct');

/** L'indirizzo della foto: cambia a ogni foto nuova, così il browser la tiene in cache. */
export const photoUrl = (productId: string, updatedAt: Date): string =>
  `/api/dispensa/products/${productId}/image?v=${updatedAt.getTime()}`;

export const toProduct = (
  row: DispensaProduct,
  opts: {
    tagIds: string[];
    options: z.infer<typeof Option>[];
    currentStock: number;
    /** Quando è stata messa la foto; null senza foto. */
    imageUpdatedAt: Date | null;
  },
): z.infer<typeof Product> => ({
  id: row.id,
  name: row.name,
  description: row.description,
  unit: row.unit,
  imageUrl: opts.imageUpdatedAt ? photoUrl(row.id, opts.imageUpdatedAt) : null,
  tagIds: opts.tagIds,
  options: opts.options,
  currentStock: opts.currentStock,
  tracking: row.tracking,
  level: row.level,
  levelCheckedAt: row.levelCheckedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

// ─── Movimento di scorta ─────────────────────────────────────────────────────

export const MovementInput = z
  .object({
    type: z.enum(['add', 'remove']),
    quantity: z.number().int().positive(),
    /** ISO date; default = oggi */
    occurredAt: z.string().datetime().optional(),
    storeId: z.string().uuid().optional(),
    optionId: z.string().uuid().optional(),
  })
  .openapi('DispensaMovementInput');

export const Movement = z
  .object({
    id: z.string().uuid(),
    productId: z.string().uuid(),
    type: z.enum(['add', 'remove']),
    quantity: z.number().int(),
    occurredAt: z.string(),
    storeId: z.string().uuid().nullable(),
    optionId: z.string().uuid().nullable(),
    createdAt: z.string(),
  })
  .openapi('DispensaMovement');

export const toMovement = (row: DispensaStockMovement): z.infer<typeof Movement> => ({
  id: row.id,
  productId: row.productId,
  type: row.type,
  quantity: row.quantity,
  occurredAt: row.occurredAt.toISOString(),
  storeId: row.storeId,
  optionId: row.optionId,
  createdAt: row.createdAt.toISOString(),
});

export const IdParam = z.object({ id: z.string().uuid() });
export const ProductIdParam = z.object({ productId: z.string().uuid() });
export const ProductOptionParam = z.object({
  productId: z.string().uuid(),
  optionId: z.string().uuid(),
});

// ─── Dalla spesa alla dispensa ───────────────────────────────────────────────

export const Link = z
  .object({
    /** il prodotto del preset di Volantini, per nome (`productKey`) */
    productKey: z.string(),
    productId: z.string().uuid(),
  })
  .openapi('DispensaLink');

/** Il nome di un prodotto del preset: deve avere almeno una lettera o una cifra. */
const ProductKeyText = z
  .string()
  .max(200)
  .refine((s) => /[\p{L}\p{N}]/u.test(s), 'Nome del prodotto senza lettere né cifre');

export const StockInInput = z
  .object({
    /** scelto dal browser, lo stesso a ogni tentativo: riprovare non raddoppia */
    id: z.string().uuid(),
    items: z
      .array(
        z.object({
          /** il prodotto del preset da cui viene l'acquisto: il collegamento resta per le volte dopo */
          productKey: ProductKeyText,
          /** la voce della dispensa, o una nuova (a pezzi) con questo nome */
          target: z.union([
            z.object({ productId: z.string().uuid() }),
            z.object({ newName: z.string().trim().min(1).max(120) }),
          ]),
          quantity: z.number().int().positive().max(999),
        }),
      )
      .min(1)
      .max(200),
  })
  .openapi('DispensaStockInInput');

export const StockInResult = z
  .object({
    /** quante voci sono cambiate (0 se il carico era già stato fatto) */
    updated: z.number().int(),
  })
  .openapi('DispensaStockInResult');
