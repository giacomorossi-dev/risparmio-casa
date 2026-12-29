import { z } from '@hono/zod-openapi';
import {
  DISPENSA_COUNT_UNITS,
  type DispensaGroup,
  type DispensaProduct,
  type DispensaSection,
  type DispensaStockMovement,
  type DispensaStore,
} from '@rc/db';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  type CategoryColor,
  type CategoryIcon,
} from '@rc/dc/model';

// ─── Categoria (nel codice «sezione») ────────────────────────────────────────

const CategoryIconSchema = z.enum(CATEGORY_ICONS);
const CategoryColorSchema = z.enum(CATEGORY_COLORS);
const SectionName = z.string().trim().min(1).max(60);

export const SectionInput = z
  .object({
    name: SectionName,
    icon: CategoryIconSchema.optional(),
    color: CategoryColorSchema.optional(),
  })
  .openapi('DispensaSectionInput');

export const SectionPatch = z
  .object({
    name: SectionName.optional(),
    icon: CategoryIconSchema.optional(),
    color: CategoryColorSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'Niente da cambiare',
  })
  .openapi('DispensaSectionPatch');

export const SectionOrder = z
  .object({ ids: z.array(z.string().uuid()).max(500) })
  .openapi('DispensaSectionOrder');

export const Section = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    icon: CategoryIconSchema,
    color: CategoryColorSchema,
    position: z.number().int(),
    createdAt: z.string(),
  })
  .openapi('DispensaSection');

const iconOf = (v: string): CategoryIcon =>
  (CATEGORY_ICONS as readonly string[]).includes(v) ? (v as CategoryIcon) : 'package';
const colorOf = (v: string): CategoryColor =>
  (CATEGORY_COLORS as readonly string[]).includes(v) ? (v as CategoryColor) : 'grigio';

export const toSection = (row: DispensaSection): z.infer<typeof Section> => ({
  id: row.id,
  name: row.name,
  icon: iconOf(row.icon),
  color: colorOf(row.color),
  position: row.position,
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

// ─── Prodotto ────────────────────────────────────────────────────────────────

/** Un testo facoltativo: `null` lo svuota (in modifica), assente lo lascia com'è. */
const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable().optional();
/** I numeri stanno in numeric(12,4): oltre il milione non ha senso per una confezione. */
const MAX_NUMBER = 1_000_000;

const numberOrNull = (value: string | null) => (value === null ? null : Number(value));

/**
 * Una voce: quello che serve in casa («Detergente piatti»). Basta il nome; le varianti (i
 * prodotti) si sommano, il modo e le soglie stanno qui.
 */
export const GroupInput = z
  .object({
    name: z.string().trim().min(1).max(120),
    sectionId: z.string().uuid().nullable().optional(),
    /** a pezzi (i movimenti delle varianti) o a occhio (un livello) */
    tracking: z.enum(['pieces', 'level']).optional(),
    /** a occhio: 0 finito, 1 poco, 2 medio, 3 tanto. Segna la data del controllo, anche se è lo stesso. */
    level: z.number().int().min(0).max(3).optional(),
    /** a pezzi: sotto questa quantità è poco (ti serve); null = 1 pezzo o meno */
    lowBelow: z.number().positive().max(MAX_NUMBER).nullable().optional(),
    /** a pezzi: da questa quantità è tanto, sotto medio */
    fullFrom: z.number().positive().max(MAX_NUMBER).nullable().optional(),
    /** l'unità delle soglie; null = pezzi */
    countUnit: z.enum(DISPENSA_COUNT_UNITS).nullable().optional(),
  })
  .openapi('DispensaGroupInput');

export const Group = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    sectionId: z.string().uuid().nullable(),
    tracking: z.enum(['pieces', 'level']),
    level: z.number().int().nullable(),
    /** l'ultima volta che si è scelto o confermato il livello */
    levelCheckedAt: z.string().nullable(),
    lowBelow: z.number().nullable(),
    fullFrom: z.number().nullable(),
    countUnit: z.enum(DISPENSA_COUNT_UNITS).nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('DispensaGroup');

const countUnitOf = (value: string | null) => DISPENSA_COUNT_UNITS.find((u) => u === value) ?? null;

export const toGroup = (row: DispensaGroup): z.infer<typeof Group> => ({
  id: row.id,
  name: row.name,
  sectionId: row.sectionId,
  tracking: row.tracking,
  level: row.level,
  levelCheckedAt: row.levelCheckedAt?.toISOString() ?? null,
  lowBelow: numberOrNull(row.lowBelow),
  fullFrom: numberOrNull(row.fullFrom),
  countUnit: countUnitOf(row.countUnit),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

/** Un prodotto è una variante di una voce, una riga del foglio: basta la voce. */
export const ProductInput = z
  .object({
    /** la voce di cui è una variante */
    groupId: z.string().uuid(),
    brand: optionalText(120),
    /** il nome che la distingue dalle altre della stessa marca: «Maxipacco», «Ricarica» */
    variantName: optionalText(80),
    /** quantità per confezione, nell'unità del prodotto (Qtà/Conf del foglio, es. 0.94) */
    packageQty: z.number().positive().max(MAX_NUMBER).nullable().optional(),
    /** unità di misura, es. Litro / Kilo / Lavaggio / Unità */
    unit: optionalText(40),
    /** quanti pezzi in una confezione (il pacco da 3: 3); la scorta conta i pezzi */
    piecesPerPack: z.number().int().min(1).max(999).optional(),
    /** prezzo della confezione in €; 0 va bene (un omaggio) */
    packagePrice: z.number().nonnegative().max(MAX_NUMBER).nullable().optional(),
    storeId: z.string().uuid().nullable().optional(),
    /** ⭐ la marca buona o 💸 quella che costa meno */
    choice: z.enum(['quality', 'saving']).nullable().optional(),
    /** note libere (colonna "Extra" del foglio) */
    note: optionalText(240),
  })
  .openapi('DispensaProductInput');

export const Product = z
  .object({
    id: z.string().uuid(),
    groupId: z.string().uuid(),
    /** della voce: il nome, la sezione, il modo */
    name: z.string(),
    brand: z.string().nullable(),
    variantName: z.string().nullable(),
    packageQty: z.number().nullable(),
    unit: z.string().nullable(),
    /** pezzi in una confezione: la scorta li conta uno a uno, un carico li aggiunge tutti */
    piecesPerPack: z.number(),
    packagePrice: z.number().nullable(),
    /** € per unità di misura = packagePrice / packageQty; null se manca uno dei due */
    unitPrice: z.number().nullable(),
    storeId: z.string().uuid().nullable(),
    choice: z.enum(['quality', 'saving']).nullable(),
    note: z.string().nullable(),
    sectionId: z.string().uuid().nullable(),
    imageUrl: z.string().nullable(),
    /** scorta corrente (pezzi) = Σ carichi − Σ scarichi */
    currentStock: z.number(),
    tracking: z.enum(['pieces', 'level']),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi('DispensaProduct');

/** L'indirizzo della foto: cambia a ogni foto nuova, così il browser la tiene in cache. */
export const photoUrl = (productId: string, updatedAt: Date): string =>
  `/api/dispensa/products/${productId}/image?v=${updatedAt.getTime()}`;

export const toProduct = (
  row: DispensaProduct,
  group: Pick<DispensaGroup, 'name' | 'sectionId' | 'tracking'>,
  opts: {
    currentStock: number;
    /** Quando è stata messa la foto; null senza foto. */
    imageUpdatedAt: Date | null;
  },
): z.infer<typeof Product> => {
  const packageQty = numberOrNull(row.packageQty);
  const packagePrice = numberOrNull(row.packagePrice);
  return {
    id: row.id,
    groupId: row.groupId,
    name: group.name,
    brand: row.brand,
    variantName: row.variantName,
    packageQty,
    unit: row.unit,
    piecesPerPack: row.piecesPerPack,
    packagePrice,
    unitPrice:
      packagePrice !== null && packageQty !== null && packageQty > 0
        ? packagePrice / packageQty
        : null,
    storeId: row.storeId,
    choice: row.choice,
    note: row.note,
    sectionId: group.sectionId,
    imageUrl: opts.imageUpdatedAt ? photoUrl(row.id, opts.imageUpdatedAt) : null,
    currentStock: opts.currentStock,
    tracking: group.tracking,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
};

// ─── Movimento di scorta ─────────────────────────────────────────────────────

export const MovementInput = z
  .object({
    type: z.enum(['add', 'remove']),
    quantity: z.number().int().positive(),
    /** ISO date; default = oggi */
    occurredAt: z.string().datetime().optional(),
    storeId: z.string().uuid().optional(),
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
  createdAt: row.createdAt.toISOString(),
});

export const IdParam = z.object({ id: z.string().uuid() });
export const ProductIdParam = z.object({ productId: z.string().uuid() });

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
