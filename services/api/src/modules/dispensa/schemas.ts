import { z } from '@hono/zod-openapi';
import {
  DISPENSA_COUNT_UNITS,
  type DispensaGroup,
  type DispensaPack,
  type DispensaProduct,
  type DispensaSection,
  type DispensaStockMovement,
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

/**
 * Dove si è comprato: un'insegna dei Volantini (lo slug e il suo nome) o un negozio scritto
 * a mano, che non è nell'elenco (Amazon, il mercato): allora solo il nome.
 */
export const StoreRef = z
  .object({
    name: z.string().trim().min(1).max(120),
    retailerSlug: z.string().trim().min(1).max(120).optional(),
  })
  .openapi('DispensaStoreRef');

export const StoreOut = z
  .object({ name: z.string(), retailerSlug: z.string().nullable() })
  .openapi('DispensaStore');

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

/** Una confezione da salvare: con l'id resta quella (e i collegamenti che la ricordano). */
export const PackInput = z
  .object({
    id: z.string().uuid().optional(),
    /** quanti pezzi: 1 la singola, 6 il pacco da 6 */
    pieces: z.number().int().min(1).max(999),
    /** prezzo della confezione in €; 0 va bene (un omaggio) */
    price: z.number().nonnegative().max(MAX_NUMBER).nullable().optional(),
  })
  .openapi('DispensaPackInput');

export const Pack = z
  .object({
    id: z.string().uuid(),
    pieces: z.number(),
    price: z.number().nullable(),
    /** € per unità di misura = prezzo / (quantità di un pezzo × pezzi); null se manca qualcosa */
    unitPrice: z.number().nullable(),
  })
  .openapi('DispensaPack');

/** Un prodotto è una variante di una voce, una riga del foglio: basta la voce. */
export const ProductInput = z
  .object({
    /** la voce di cui è una variante */
    groupId: z.string().uuid(),
    brand: optionalText(120),
    /** il nome che la distingue dalle altre della stessa marca: «Maxipacco», «Ricarica» */
    variantName: optionalText(80),
    /** quanto c'è in un pezzo (una bottiglia, un rotolo), nell'unità, es. 1 Litro */
    packageQty: z.number().positive().max(MAX_NUMBER).nullable().optional(),
    /** unità di misura, es. Litro / Kilo / Lavaggio / Unità */
    unit: optionalText(40),
    /**
     * le confezioni, tutte (sostituiscono quelle di prima): almeno una. Omesse alla creazione
     * vale la singola, senza prezzo; in modifica restano com'erano.
     */
    packs: z.array(PackInput).min(1).max(20).optional(),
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
    /** quanto c'è in un pezzo */
    packageQty: z.number().nullable(),
    unit: z.string().nullable(),
    /** le confezioni, dalla più piccola (a pari pezzi la meno cara) */
    packs: z.array(Pack),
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

export const toPack = (row: DispensaPack, packageQty: number | null): z.infer<typeof Pack> => {
  const price = numberOrNull(row.price);
  return {
    id: row.id,
    pieces: row.pieces,
    price,
    unitPrice:
      price !== null && packageQty !== null && packageQty > 0
        ? price / (packageQty * row.pieces)
        : null,
  };
};

/** L'indirizzo della foto: cambia a ogni foto nuova, così il browser la tiene in cache. */
export const photoUrl = (productId: string, updatedAt: Date): string =>
  `/api/dispensa/products/${productId}/image?v=${updatedAt.getTime()}`;

export const toProduct = (
  row: DispensaProduct,
  group: Pick<DispensaGroup, 'name' | 'sectionId' | 'tracking'>,
  opts: {
    packs: readonly DispensaPack[];
    currentStock: number;
    /** Quando è stata messa la foto; null senza foto. */
    imageUpdatedAt: Date | null;
  },
): z.infer<typeof Product> => {
  const packageQty = numberOrNull(row.packageQty);
  return {
    id: row.id,
    groupId: row.groupId,
    name: group.name,
    brand: row.brand,
    variantName: row.variantName,
    packageQty,
    unit: row.unit,
    packs: opts.packs.map((pack) => toPack(pack, packageQty)),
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
    /** pezzi; il tetto tiene il numero dentro la colonna (int4) e risponde 400, non 500 */
    quantity: z.number().int().positive().max(999_999),
    /** ISO date; default = oggi */
    occurredAt: z.string().datetime().optional(),
    /** dove: solo per un carico */
    store: StoreRef.optional(),
  })
  .openapi('DispensaMovementInput');

export const Movement = z
  .object({
    id: z.string().uuid(),
    productId: z.string().uuid(),
    type: z.enum(['add', 'remove']),
    quantity: z.number().int(),
    occurredAt: z.string(),
    store: StoreOut.nullable(),
    createdAt: z.string(),
  })
  .openapi('DispensaMovement');

export const toMovement = (row: DispensaStockMovement): z.infer<typeof Movement> => ({
  id: row.id,
  productId: row.productId,
  type: row.type,
  quantity: row.quantity,
  occurredAt: row.occurredAt.toISOString(),
  store: row.storeName ? { name: row.storeName, retailerSlug: row.retailerSlug } : null,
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
    /** la confezione scelta l'ultima volta; null = un pezzo */
    packId: z.string().uuid().nullable(),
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
    /** l'insegna dello scontrino: va su ogni carico */
    store: StoreRef.optional(),
    items: z
      .array(
        z.object({
          /** il prodotto del preset da cui viene l'acquisto: il collegamento resta per le volte dopo */
          productKey: ProductKeyText,
          /**
           * la marca della dispensa (con la confezione comprata: ogni acquisto ne aggiunge i
           * pezzi; senza, un pezzo), o un prodotto nuovo (a pezzi) con questo nome
           */
          target: z.union([
            z.object({ productId: z.string().uuid(), packId: z.string().uuid().optional() }),
            z.object({ newName: z.string().trim().min(1).max(120) }),
          ]),
          /** quante confezioni */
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
