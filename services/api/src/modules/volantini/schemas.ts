import { z } from '@hono/zod-openapi';

export const VolantiniPlaceSchema = z
  .object({
    name: z.string(),
    zip: z.string().nullable(),
    lat: z.number(),
    lng: z.number(),
  })
  .openapi('VolantiniPlace');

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
