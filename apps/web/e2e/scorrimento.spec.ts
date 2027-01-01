// Chi scorre mentre la pagina si sta ancora attivando resta dov'è.
import { expect, test } from '@playwright/test';

test('la pagina non torna in cima quando si attiva', async ({ page }) => {
  // Gli script aspettano: la pagina del server si vede, ma non è ancora attiva.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/*.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/utilita', { waitUntil: 'commit' });
  await expect(page.locator('a[href="/utilita/confronta-prezzi"]')).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 400));
  expect(await page.evaluate(() => window.scrollY)).toBe(400);

  release();
  // La ricerca filtra solo quando la pagina è attiva.
  const search = page.getByRole('searchbox', { name: "Cerca un'utilità" });
  await expect
    .poll(() => search.evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))))
    .toBe(true);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(400);
});

test('andando su un’altra pagina si riparte dall’alto, tornando indietro si ritrova il punto', async ({
  page,
}) => {
  await page.goto('/utilita');
  const link = page.locator('a[href="/utilita/confronta-prezzi"]');
  await link.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  await link.click();
  await expect(page).toHaveURL(/confronta-prezzi$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/utilita$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
});
