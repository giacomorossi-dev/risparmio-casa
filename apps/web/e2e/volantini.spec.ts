import { expect, test } from '@playwright/test';

import { BOLOGNA, mockVolantiniApi } from './volantini-mock.ts';

// L'API di Volantini è tutta simulata nel browser (volantini-mock.ts): niente
// API, DB né dc, quindi questi e2e non sono opt-in e girano anche in CI.
test.describe('volantini', () => {
  test('apre Volantini senza salvare nulla', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await expect(page.getByRole('button', { name: 'Spesa' })).toBeVisible();
    await page.waitForTimeout(1000);
    expect(mock.puts).toHaveLength(0);
  });

  test('cerca e mostra i risultati per prodotto', async ({ page }) => {
    await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const summary = page.getByRole('region', { name: 'Riepilogo' });
    await expect(summary.getByRole('button', { name: /latte.*€ 1,19/ })).toBeVisible();
    await expect(summary.getByRole('button', { name: /pasta.*€ 0,89/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^latte/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^pasta/ })).toBeVisible();
    await expect(page.getByText('2 volantini letti.')).toBeVisible();
  });

  test('aggiunge un prodotto alla lista della spesa', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const row = page.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' });
    await row.getByRole('button', { name: 'Nella lista della spesa' }).click();

    await expect(page.getByRole('link', { name: /Lista della spesa\s*1/ })).toBeVisible();
    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    expect(put?.path).toBe('/api/volantini/shopping-list');
    const { items } = put?.body as { items: { productName: string }[] };
    expect(items).toHaveLength(1);
    expect(items[0]?.productName).toBe('Latte intero 1 l');
  });

  test('un salvataggio fallito si vede', async ({ page }) => {
    await mockVolantiniApi(page, { failPuts: true });
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();

    const row = page.getByRole('listitem').filter({ hasText: 'Latte intero 1 l' });
    await row.getByRole('button', { name: 'Nella lista della spesa' }).click();

    await expect(page.getByText(/^Non salvato/)).toBeVisible();
  });

  test('cambiare località azzera i risultati', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini');
    await page.getByRole('button', { name: 'Cerca' }).click();
    await expect(page.getByText('2 volantini letti.')).toBeVisible();

    await page.getByRole('button', { name: /Sei qui/ }).click();
    await page.getByRole('combobox', { name: 'Città o CAP' }).fill('bolo');
    await page.getByRole('option', { name: /Bologna/ }).click();

    await expect(page.getByText('2 volantini letti.')).toBeHidden();
    await expect(page.getByText(/Premi Cerca/)).toBeVisible();
    await expect.poll(() => mock.puts.length).toBe(1);
    const [put] = mock.puts;
    expect(put?.path).toBe('/api/volantini/settings');
    expect(put?.body).toMatchObject({ place: BOLOGNA });
  });
});
