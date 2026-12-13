import { schema } from '@rc/db';
import { eq } from 'drizzle-orm';
import { afterAll, expect, it } from 'vitest';

import { describeWithTestDb, newTestUser, testDb } from '../../test/db.ts';

describeWithTestDb('volantini: schema', () => {
  const createdUsers: string[] = [];
  const createdFlyers: string[] = [];

  afterAll(async () => {
    const db = testDb();
    for (const id of createdFlyers) {
      await db.delete(schema.volantiniFlyers).where(eq(schema.volantiniFlyers.id, id));
    }
    for (const id of createdUsers) await db.delete(schema.users).where(eq(schema.users.id, id));
  });

  const newFlyer = async (url: string) => {
    const [flyer] = await testDb()
      .insert(schema.volantiniFlyers)
      .values({
        dcFlyerId: crypto.randomUUID(),
        url,
        retailerName: 'Coop',
        imageUrl: 'https://example.test/a.jpg',
        categorySlug: 'supermercati',
      })
      .returning();
    if (!flyer) throw new Error('volantino non creato');
    createdFlyers.push(flyer.id);
    return flyer;
  };

  it('cancellare un volantino cancella i suoi prodotti', async () => {
    const db = testDb();
    const flyer = await newFlyer(`https://example.test/${crypto.randomUUID()}`);
    await db.insert(schema.volantiniFlyerProducts).values([
      { flyerId: flyer.id, page: 1, position: 0, name: 'Latte', price: 1.2 },
      { flyerId: flyer.id, page: 1, position: 1, name: 'Pane' },
    ]);

    await db.delete(schema.volantiniFlyers).where(eq(schema.volantiniFlyers.id, flyer.id));

    const left = await db
      .select()
      .from(schema.volantiniFlyerProducts)
      .where(eq(schema.volantiniFlyerProducts.flyerId, flyer.id));
    expect(left).toHaveLength(0);
  });

  it('cancellare un volantino cancella i collegamenti alle località', async () => {
    const db = testDb();
    const flyer = await newFlyer(`https://example.test/${crypto.randomUUID()}`);
    await db
      .insert(schema.volantiniPlaceFlyers)
      .values({ placeKey: '45.000,9.000', flyerId: flyer.id });

    await db.delete(schema.volantiniFlyers).where(eq(schema.volantiniFlyers.id, flyer.id));

    const left = await db
      .select()
      .from(schema.volantiniPlaceFlyers)
      .where(eq(schema.volantiniPlaceFlyers.flyerId, flyer.id));
    expect(left).toHaveLength(0);
  });

  it('cancellare un utente cancella preset, lista e impostazioni', async () => {
    const db = testDb();
    const userId = await newTestUser(db);
    createdUsers.push(userId);
    await db.insert(schema.volantiniPresets).values({
      userId,
      id: 'p1',
      name: 'Spesa',
      retailers: ['coop'],
      products: [{ name: 'latte' }],
    });
    await db.insert(schema.volantiniShoppingItems).values({
      userId,
      position: 0,
      productName: 'Latte',
      flyerName: 'Coop',
      flyerUrl: 'https://x.test',
    });
    await db.insert(schema.volantiniSettings).values({ userId, activePresetId: 'p1' });

    await db.delete(schema.users).where(eq(schema.users.id, userId));

    expect(
      await db
        .select()
        .from(schema.volantiniPresets)
        .where(eq(schema.volantiniPresets.userId, userId)),
    ).toHaveLength(0);
    expect(
      await db
        .select()
        .from(schema.volantiniShoppingItems)
        .where(eq(schema.volantiniShoppingItems.userId, userId)),
    ).toHaveLength(0);
    expect(
      await db
        .select()
        .from(schema.volantiniSettings)
        .where(eq(schema.volantiniSettings.userId, userId)),
    ).toHaveLength(0);
  });

  it('dc_flyer_id di un volantino è unico', async () => {
    const dcFlyerId = crypto.randomUUID();
    const values = {
      dcFlyerId,
      url: 'https://example.test/a',
      retailerName: 'Coop',
      imageUrl: 'https://example.test/a.jpg',
      categorySlug: 'supermercati',
    };
    const [first] = await testDb().insert(schema.volantiniFlyers).values(values).returning();
    if (first) createdFlyers.push(first.id);
    await expect(testDb().insert(schema.volantiniFlyers).values(values)).rejects.toThrow();
  });
});
