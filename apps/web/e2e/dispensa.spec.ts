import { expect, test } from '@playwright/test';

// Smoke e2e della Dispensa contro l'API reale in modalità offline (OFFLINE_AUTH).
// Opt-in: richiede API + Postgres con migrazioni e un build key-less. Vedi
// playwright.config.ts (DISPENSA_E2E=1). Salta in CI pubblica (senza DB).
test.describe('dispensa', () => {
  test.skip(process.env.DISPENSA_E2E !== '1', 'Richiede API + DB (DISPENSA_E2E=1)');

  test('crea prodotto + opzione, carica/scarica scorta', async ({ page }) => {
    const name = `E2E Caffè ${Date.now()}`;
    await page.goto('/dispensa');
    await expect(page.getByRole('heading', { name: 'La tua dispensa' })).toBeVisible();

    // Nuovo prodotto
    await page.getByRole('button', { name: 'Nuovo prodotto' }).click();
    await page.getByLabel('Nome').fill(name);
    await page.getByLabel('Unità di misura').fill('Kilo');
    await page.getByRole('button', { name: 'Salva' }).click();

    const card = page.locator(`[data-testid="product-card"][data-product-name="${name}"]`);
    await expect(card).toBeVisible();
    await expect(card.getByTestId('current-stock')).toHaveText('0');

    // Aggiunge un'opzione d'acquisto: 0.25 Kilo a 3.00 € → 12.00 €/Kilo
    await card.getByRole('button', { name: 'Aggiungi opzione' }).click();
    await page.getByLabel(/Qtà\/conf/).fill('0.25');
    await page.getByLabel(/Prezzo conf/).fill('3');
    await page.getByRole('button', { name: 'Salva' }).click();
    await expect(card.getByText('12.00 €/Kilo')).toBeVisible();

    // Carico +3
    await card.getByRole('button', { name: 'Aggiungi scorta' }).click();
    await page.getByLabel('Quantità (pezzi)').fill('3');
    await page.getByRole('button', { name: 'Aggiungi' }).click();
    await expect(card.getByTestId('current-stock')).toHaveText('3');

    // Scarico -1 → 2
    await card.getByRole('button', { name: 'Rimuovi scorta' }).click();
    await page.getByLabel('Quantità (pezzi)').fill('1');
    await page.getByRole('button', { name: 'Rimuovi' }).click();
    await expect(card.getByTestId('current-stock')).toHaveText('2');

    // Pulizia: elimina il prodotto creato
    await card.getByRole('button', { name: 'Elimina prodotto' }).click();
    await expect(card).toHaveCount(0);
  });
});
