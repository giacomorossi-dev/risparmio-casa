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

  test('crea un preset e lo rende attivo', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Nuovo preset' }).click();

    const dialog = page.getByRole('dialog', { name: 'Nuovo preset' });
    await dialog.getByLabel('Nome').fill('Frutta');
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByText('Conad').click();
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByPlaceholder(/es\. latte/).fill('mele');
    await dialog.getByPlaceholder(/es\. latte/).press('Enter');
    await dialog.getByRole('button', { name: 'Salva' }).click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/volantini\/preset$/);
    await expect.poll(() => mock.puts.map((p) => p.path)).toContain('/api/volantini/settings');
    const presets = mock.puts.find((p) => p.path === '/api/volantini/presets')?.body as {
      presets: { id: string; name: string; retailers: string[]; products: unknown[] }[];
    };
    const frutta = presets.presets.find((p) => p.name === 'Frutta');
    expect(frutta).toMatchObject({ retailers: ['conad'], products: [{ name: 'mele' }] });
    const settings = mock.puts.find((p) => p.path === '/api/volantini/settings')?.body;
    expect(settings).toMatchObject({ activePresetId: frutta?.id });
  });

  test('duplica un preset come "Copia di Spesa"', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Duplica Spesa' }).click();

    const dialog = page.getByRole('dialog', { name: 'Duplica preset' });
    await expect(dialog.getByLabel('Nome')).toHaveValue('Copia di Spesa');
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByRole('button', { name: 'Avanti' }).click();
    await dialog.getByRole('button', { name: 'Salva' }).click();

    await expect(dialog).toBeHidden();
    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const put = mock.puts.find((p) => p.path === '/api/volantini/presets');
    const { presets } = put?.body as { presets: { name: string; retailers: string[] }[] };
    expect(presets.map((p) => p.name).sort()).toEqual(['Copia di Spesa', 'Spesa']);
    expect(presets.find((p) => p.name === 'Copia di Spesa')?.retailers).toEqual(['conad', 'lidl']);
  });

  test('elimina un preset dopo la conferma', async ({ page }) => {
    const mock = await mockVolantiniApi(page);
    await page.goto('/volantini/preset');
    await page.getByRole('button', { name: 'Elimina Spesa' }).click();

    const dialog = page.getByRole('dialog', { name: /Eliminare il preset «Spesa»/ });
    await expect(dialog).toBeVisible();
    expect(mock.puts).toHaveLength(0);
    await dialog.getByRole('button', { name: 'Elimina' }).click();

    await expect.poll(() => mock.puts.some((p) => p.path === '/api/volantini/presets')).toBe(true);
    const put = mock.puts.find((p) => p.path === '/api/volantini/presets');
    expect(put?.body).toEqual({ presets: [] });
  });

  test('con elenco insegne in preparazione la ricerca dice perché non parte', async ({ page }) => {
    await mockVolantiniApi(page, {
      catalog: { status: { building: true, count: 0, updatedAt: null }, retailers: [] },
    });
    await page.goto('/volantini');
    await expect(page.getByText('Elenco delle insegne in preparazione')).toBeVisible();
  });
});
