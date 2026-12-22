import { z } from '@hono/zod-openapi';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  MAX_CATEGORIES,
  MAX_CATEGORY_ASSIGNMENTS,
  MAX_CATEGORY_NAME,
  MAX_PAID_PRICE,
  MAX_QUANTITY,
  productKey,
} from '@rc/dc/model';

export const VolantiniPlaceSchema = z
  .object({
    name: z.string(),
    zip: z.string().nullable(),
    lat: z.number(),
    lng: z.number(),
  })
  .openapi('VolantiniPlace');

// Una località che può mancare. Non `.nullable()`: su uno schema registrato
// esce come `allOf` e il client tipizzato perderebbe il `null`.
const nullablePlace = () => z.union([VolantiniPlaceSchema, z.null()]);

export const VolantiniPlaceSuggestionSchema = VolantiniPlaceSchema.extend({
  label: z.string(),
}).openapi('VolantiniPlaceSuggestion');

export const VolantiniRetailerSchema = z
  .object({
    name: z.string(),
    slug: z.string(),
    imageUrl: z.string(),
    category: z.object({ name: z.string(), url: z.string() }),
    kind: z.enum(['store', 'brand']).optional(),
  })
  .openapi('VolantiniRetailer');

export const VolantiniCatalogStatusSchema = z
  .object({
    updatedAt: z.string().nullable(),
    count: z.number(),
    building: z.boolean(),
    progress: z
      .object({
        phase: z.enum(['sitemaps', 'pages', 'kinds']),
        done: z.number(),
        total: z.number(),
      })
      .nullable(),
    error: z.string().nullable(),
  })
  .openapi('VolantiniCatalogStatus');

export const VolantiniErrorSchema = z
  .object({ code: z.number(), message: z.string() })
  .openapi('VolantiniError');

export const VolantiniReverseQuerySchema = z.object({
  lat: z.string().optional(),
  lng: z.string().optional(),
});

export const VolantiniPlacesQuerySchema = z.object({ q: z.string().optional() });

/** Un prodotto del preset: nome, espressione da cercare (mancante = il nome), prezzo massimo. */
const productQuerySchema = z.object({
  name: z.string(),
  expression: z.string().optional(),
  maxPrice: z.number().finite().optional(),
});

/** Località e insegne scelte: il corpo di /scan e /flyers. */
export const VolantiniPlaceRetailersSchema = z.object({
  place: z.looseObject({ lat: z.number().finite(), lng: z.number().finite() }),
  retailers: z.array(z.looseObject({ name: z.string() })),
});

export const VolantiniSearchBodySchema = VolantiniPlaceRetailersSchema.extend({
  products: z.array(productQuerySchema),
});

export const VolantiniSavedFlyerSchema = z
  .object({
    id: z.string(),
    url: z.string(),
    retailerSlug: z.string().nullable(),
    retailerName: z.string(),
    title: z.string().nullable(),
    imageUrl: z.string(),
    validity: z.string().nullable(),
    expiresOn: z.string().nullable(),
    distance: z.string().nullable(),
    status: z.enum(['idle', 'queued', 'downloading', 'downloaded', 'error']),
    error: z.string().nullable(),
    pagesRead: z.number().int(),
    pagesTotal: z.number().int().nullable(),
    productCount: z.number().int().nonnegative(),
    expired: z.boolean(),
    skippedFromPage: z.number().int().nullable(),
    cancelled: z.boolean(),
  })
  .openapi('VolantiniSavedFlyer');

const downloadLevelSchema = z.enum(['low', 'medium', 'high']);

export const VolantiniQueueStateSchema = z
  .discriminatedUnion('state', [
    z.object({ state: z.literal('active') }),
    z.object({ state: z.literal('paused'), availableGb: z.number(), neededGb: z.number() }),
    z.object({ state: z.literal('stopped'), reason: z.string() }),
  ])
  .openapi('VolantiniQueueState');

export const VolantiniQueueActivitySchema = z
  .object({
    reading: z
      .object({
        retailerName: z.string(),
        title: z.string().nullable(),
        pagesRead: z.number().int(),
        pagesTotal: z.number().int().nullable(),
      })
      .nullable(),
    waiting: z.number().int(),
  })
  .openapi('VolantiniQueueActivity');

export const VolantiniPlaceFlyersSchema = z
  .object({
    scannedAt: z.string().nullable(),
    flyers: z.array(VolantiniSavedFlyerSchema),
    queue: VolantiniQueueStateSchema,
    level: downloadLevelSchema,
    searching: z.boolean(),
    activity: VolantiniQueueActivitySchema,
  })
  .openapi('VolantiniPlaceFlyers');

export const VolantiniScanResultSchema = z
  .object({
    scannedAt: z.string().nullable(),
    flyers: z.array(VolantiniSavedFlyerSchema),
    queue: VolantiniQueueStateSchema,
    level: downloadLevelSchema,
    searching: z.boolean(),
    activity: VolantiniQueueActivitySchema,
    errors: z.array(z.string()),
  })
  .openapi('VolantiniScanResult');

export const VolantiniAutoScanSchema = z
  .object({
    /** Spenta con VOLANTINI_JOBS=off. */
    enabled: z.boolean(),
    ranAt: z.string().nullable(),
    queued: z.number().int(),
    errors: z.array(z.string()),
    /** L'ultima ricerca dei negozi appena aggiunti a un preset, se più recente di un riavvio. */
    added: z
      .object({ ranAt: z.string(), queued: z.number().int(), errors: z.array(z.string()) })
      .nullable(),
  })
  .openapi('VolantiniAutoScan');

export const VolantiniSearchResultSchema = z
  .object({
    flyers: z.array(
      z.object({
        name: z.string(),
        imageUrl: z.string(),
        category: z.object({ name: z.string(), url: z.string() }),
        slug: z.string().optional(),
        url: z.string().optional(),
        validUntil: z.string().optional(),
        title: z.string().optional(),
        validity: z.string().optional(),
        distance: z.string().optional(),
        products: z
          .array(
            z.object({
              name: z.string(),
              imageUrl: z.string().nullable(),
              price: z.number().nullable(),
              query: z.string().optional(),
              page: z.number().int().optional(),
            }),
          )
          .optional(),
      }),
    ),
    notDownloaded: z.number().int(),
  })
  .openapi('VolantiniSearchResult');

export const VolantiniDownloadBodySchema = z.object({ ids: z.array(z.uuid()).min(1) });
export const VolantiniCancelBodySchema = z.object({ id: z.uuid() });
export const VolantiniLevelBodySchema = z
  .object({ level: downloadLevelSchema })
  .openapi('VolantiniLevel');
export const VolantiniGroceriesSchema = z
  .object({ onlyGroceries: z.boolean() })
  .openapi('VolantiniGroceries');
export const VolantiniReadAllBodySchema = z.object({ id: z.uuid() });

export const VolantiniPresetSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    retailers: z.array(z.string()),
    products: z.array(productQuerySchema),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
  })
  .openapi('VolantiniPreset');

// Gli stessi limiti che il sito controlla prima di mandare.
const quantitySchema = z.number().finite().positive().max(MAX_QUANTITY);

export const VolantiniShoppingItemSchema = z
  .object({
    productName: z.string(),
    productImage: z.string().nullable(),
    price: z.number().finite().nullable(),
    flyerName: z.string(),
    flyerUrl: z.string(),
    validUntil: z.string().nullable(),
    retailerSlug: z.string().optional(),
    flyerTitle: z.string().optional(),
    flyerImage: z.string().optional(),
    query: z.string().optional(),
    page: z.number().int().positive().optional(),
    addedAt: z.number().finite(),
    purchased: z.boolean(),
    // Si può omettere (una scheda con la versione vecchia): vale 1.
    quantity: quantitySchema.default(1),
  })
  .openapi('VolantiniShoppingItem');

export const VolantiniSettingsSchema = z
  .object({
    activePresetId: z.string().nullable(),
    place: nullablePlace(),
  })
  .openapi('VolantiniSettings');

export const VolantiniProductCategorySchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(MAX_CATEGORY_NAME),
    icon: z.enum(CATEGORY_ICONS),
    color: z.enum(CATEGORY_COLORS),
  })
  .openapi('VolantiniProductCategory');

/** Categorie e assegnazioni (nome del prodotto normalizzato → id), salvate intere. */
export const VolantiniProductCategoriesSchema = z
  .object({
    list: z
      .array(VolantiniProductCategorySchema)
      .max(MAX_CATEGORIES)
      .refine((l) => new Set(l.map((c) => c.id)).size === l.length, {
        message: 'id delle categorie duplicati',
      })
      .refine((l) => new Set(l.map((c) => productKey(c.name))).size === l.length, {
        message: 'nomi delle categorie duplicati',
      }),
    byProduct: z
      .record(z.string(), z.string())
      .refine((m) => Object.keys(m).length <= MAX_CATEGORY_ASSIGNMENTS, {
        message: `al più ${MAX_CATEGORY_ASSIGNMENTS} assegnazioni`,
      }),
  })
  .refine((c) => Object.values(c.byProduct).every((id) => c.list.some((x) => x.id === id)), {
    message: 'assegnazione a una categoria che non c’è',
    path: ['byProduct'],
  })
  .openapi('VolantiniProductCategories');

export const VolantiniStateSchema = z
  .object({
    presets: z.array(VolantiniPresetSchema),
    activePresetId: z.string().nullable(),
    place: nullablePlace(),
    shoppingList: z.array(VolantiniShoppingItemSchema),
    categories: VolantiniProductCategoriesSchema,
  })
  .openapi('VolantiniState');

export const VolantiniPresetsBodySchema = z.object({
  presets: z
    .array(VolantiniPresetSchema)
    .refine((list) => new Set(list.map((p) => p.id)).size === list.length, {
      message: 'id dei preset duplicati',
    }),
});

export const VolantiniShoppingListBodySchema = z.object({
  items: z.array(VolantiniShoppingItemSchema),
});

/** Un giorno vero, YYYY-MM-DD: niente 30 febbraio. */
const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'giorno come YYYY-MM-DD')
  .refine(
    (d) => {
      const date = new Date(`${d}T12:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === d;
    },
    { message: 'giorno inesistente' },
  );
// Gli stessi limiti che il sito controlla prima di mandare.
const paidPriceSchema = z.number().finite().min(0).max(MAX_PAID_PRICE);

const newPurchaseFields = {
  id: z.string().min(1).max(64),
  day: daySchema,
  retailerSlug: z.string().nullable(),
  retailerName: z.string(),
  flyerTitle: z.string().nullable(),
  flyerUrl: z.string(),
  flyerImage: z.string().nullable(),
  page: z.number().int().positive().nullable(),
  productName: z.string(),
  productImage: z.string().nullable(),
  query: z.string().nullable(),
  flyerPrice: z.number().finite().nullable(),
  paidPrice: paidPriceSchema,
  quantity: quantitySchema,
  validUntil: z.string().nullable(),
};

export const VolantiniNewPurchaseSchema = z
  .object(newPurchaseFields)
  .openapi('VolantiniNewPurchase');

export const VolantiniPurchaseSchema = z
  .object({ ...newPurchaseFields, recordedAt: z.string() })
  .openapi('VolantiniPurchase');

export const VolantiniPurchasesSchema = z
  .object({ purchases: z.array(VolantiniPurchaseSchema) })
  .openapi('VolantiniPurchases');

export const VolantiniCloseBodySchema = z.object({
  purchases: z.array(VolantiniNewPurchaseSchema).max(500),
  shoppingList: z.array(VolantiniShoppingItemSchema),
});

export const VolantiniPurchasePatchSchema = z
  .object({
    day: daySchema.optional(),
    paidPrice: paidPriceSchema.optional(),
    quantity: quantitySchema.optional(),
  })
  .refine((p) => Object.values(p).some((v) => v !== undefined), {
    message: 'almeno un campo da correggere',
  })
  .openapi('VolantiniPurchasePatch');

export const VolantiniPurchaseIdSchema = z.object({ id: z.string().min(1).max(64) });

export const VolantiniImportBodySchema = z.object({ text: z.string() });

export const VolantiniImportSummarySchema = z
  .object({
    presets: z.array(
      z.object({ name: z.string(), retailers: z.number().int(), products: z.number().int() }),
    ),
    activePreset: z.string().nullable(),
    shoppingItems: z.number().int(),
    place: z.string().nullable(),
    unresolved: z.array(z.object({ preset: z.string(), names: z.array(z.string()) })),
    canImport: z.boolean(),
    reason: z.string().nullable(),
  })
  .openapi('VolantiniImportSummary');
