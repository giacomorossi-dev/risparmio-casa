import { z } from '@hono/zod-openapi';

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

/** Corpo di POST /search (validato a mano: la route sta fuori da OpenAPI). */
export const VolantiniSearchBodySchema = z.object({
  place: z.looseObject({ lat: z.number().finite(), lng: z.number().finite() }),
  flyers: z.array(z.looseObject({ name: z.string() })),
  products: z.array(z.object({ name: z.string(), maxPrice: z.number().finite().optional() })),
  searchId: z.string().optional(),
});

export const VolantiniPresetSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    retailers: z.array(z.string()),
    products: z.array(z.object({ name: z.string(), maxPrice: z.number().finite().optional() })),
    createdAt: z.number().finite(),
    updatedAt: z.number().finite(),
  })
  .openapi('VolantiniPreset');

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
    addedAt: z.number().finite(),
    purchased: z.boolean(),
  })
  .openapi('VolantiniShoppingItem');

export const VolantiniSettingsSchema = z
  .object({
    activePresetId: z.string().nullable(),
    place: nullablePlace(),
  })
  .openapi('VolantiniSettings');

export const VolantiniStateSchema = z
  .object({
    presets: z.array(VolantiniPresetSchema),
    activePresetId: z.string().nullable(),
    place: nullablePlace(),
    shoppingList: z.array(VolantiniShoppingItemSchema),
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
