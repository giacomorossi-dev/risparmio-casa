import { expect, test } from '@playwright/test';

// Smoke e2e della Dispensa contro l'API reale (utente locale unico).
// Opt-in: richiede API + Postgres con migrazioni. Vedi playwright.config.ts
// (DISPENSA_E2E=1); senza, si salta.
test.describe('dispensa', () => {
  test.skip(process.env.DISPENSA_E2E !== '1', 'Richiede API + DB (DISPENSA_E2E=1)');

  test('crea un prodotto con confezione e prezzo, carica e scarica la scorta', async ({ page }) => {
    const name = `E2E Caffè ${Date.now()}`;
    await page.goto('/dispensa');
    await expect(page.getByRole('heading', { name: 'La tua dispensa' })).toBeVisible();

    // Nuovo prodotto: 0,25 Kilo a 3,00 € → 12,00 €/Kilo
    await page.getByRole('button', { name: 'Nuovo prodotto' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nuovo prodotto' });
    await dialog.getByLabel('Nome').fill(name);
    await dialog.getByLabel('Quantità per confezione').fill('0,25');
    await dialog.getByLabel('Unità', { exact: true }).fill('Kilo');
    await dialog.getByLabel('Prezzo (€)').fill('3');
    await dialog.getByRole('button', { name: 'Salva' }).click();

    const row = page.locator(`[data-testid="product-row"][data-product-name="${name}"]`);
    await expect(row).toBeVisible();
    await expect(row).toContainText('12,00 €/Kilo');
    await expect(row.getByTestId('current-stock')).toHaveText('0');

    // Carico +3
    await row.getByRole('button', { name: `Azioni per ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Carico…' }).click();
    await page.getByLabel('Quantità (pezzi)').fill('3');
    await page.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(row.getByTestId('current-stock')).toHaveText('3');

    // Scarico -1 → 2
    await row.getByRole('button', { name: `Togli un pezzo di ${name}` }).click();
    await expect(row.getByTestId('current-stock')).toHaveText('2');

    // Pulizia: elimina il prodotto creato
    await row.getByRole('button', { name: `Azioni per ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    await page.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(row).toHaveCount(0);
  });
});
