import { sql } from 'drizzle-orm';
import {
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  clerkId: text('clerk_id').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Dispensa (sotto-app): tutto user-scoped (FK a users.id, cascade).
// Modello: un PRODOTTO raggruppa più OPZIONI d'acquisto (marca/negozio/confezione/
// prezzo) — riuso del concetto €/unità di quale-conviene. La scorta è un registro
// di MOVIMENTI datati (carico/scarico in pezzi); la scorta corrente è calcolata.
// ─────────────────────────────────────────────────────────────────────────────

export const dispensaMovementType = pgEnum('dispensa_movement_type', ['add', 'remove']);

export const dispensaTags = pgTable('dispensa_tags', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  label: text('label').notNull(),
  /** colore esadecimale, es. #2dd4bf */
  color: text('color').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dispensaStores = pgTable('dispensa_stores', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  address: text('address'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dispensaProducts = pgTable('dispensa_products', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description'),
  /** unità di misura del prodotto, es. Litro / Kilo / Lavaggio / Unità */
  unit: text('unit').notNull(),
  imageUrl: text('image_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dispensaProductTags = pgTable(
  'dispensa_product_tags',
  {
    productId: uuid('product_id')
      .notNull()
      .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => dispensaTags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.productId, t.tagId] })],
);

export const dispensaProductOptions = pgTable('dispensa_product_options', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  productId: uuid('product_id')
    .notNull()
    .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
  brand: text('brand'),
  storeId: uuid('store_id').references(() => dispensaStores.id, { onDelete: 'set null' }),
  /** quantità per confezione, nell'unità del prodotto (Qtà/Conf del CSV, es. 0.94) */
  packageQty: numeric('package_qty', { precision: 12, scale: 4 }).notNull(),
  /** prezzo della confezione in € */
  packagePrice: numeric('package_price', { precision: 12, scale: 4 }),
  /** qualità 1–3 stelle */
  quality: smallint('quality'),
  /** note libere (colonna "Extra" del CSV) */
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const dispensaStockMovements = pgTable('dispensa_stock_movements', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  productId: uuid('product_id')
    .notNull()
    .references(() => dispensaProducts.id, { onDelete: 'cascade' }),
  type: dispensaMovementType('type').notNull(),
  /** quantità in pezzi/confezioni (interi) */
  quantity: integer('quantity').notNull(),
  /** data effettiva del movimento (default oggi) */
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  storeId: uuid('store_id').references(() => dispensaStores.id, { onDelete: 'set null' }),
  /** opzione acquistata (per i carichi) */
  optionId: uuid('option_id').references(() => dispensaProductOptions.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type DispensaTag = typeof dispensaTags.$inferSelect;
export type NewDispensaTag = typeof dispensaTags.$inferInsert;
export type DispensaStore = typeof dispensaStores.$inferSelect;
export type NewDispensaStore = typeof dispensaStores.$inferInsert;
export type DispensaProduct = typeof dispensaProducts.$inferSelect;
export type NewDispensaProduct = typeof dispensaProducts.$inferInsert;
export type DispensaProductOption = typeof dispensaProductOptions.$inferSelect;
export type NewDispensaProductOption = typeof dispensaProductOptions.$inferInsert;
export type DispensaStockMovement = typeof dispensaStockMovements.$inferSelect;
export type NewDispensaStockMovement = typeof dispensaStockMovements.$inferInsert;
