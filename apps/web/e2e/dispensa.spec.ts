import { expect, test } from '@playwright/test';

// Smoke e2e della Dispensa contro l'API reale (utente locale unico).
// Opt-in: richiede API + Postgres con migrazioni. Vedi playwright.config.ts
// (DISPENSA_E2E=1); senza, si salta.
test.describe('dispensa', () => {
  test.skip(process.env.DISPENSA_E2E !== '1', 'Richiede API + DB (DISPENSA_E2E=1)');

  test('crea un prodotto e una marca, carica e scarica la scorta', async ({ page }) => {
    const name = `E2E Caffè ${Date.now()}`;
    await page.goto('/dispensa');
    await expect(page.getByRole('heading', { name: 'La tua dispensa' })).toBeVisible();

    // La voce, poi una variante: 0,25 Kilo a 3,00 € → 12,00 €/Kilo
    await page.getByRole('link', { name: 'Nuovo prodotto' }).click();
    const voce = page.getByRole('region', { name: 'Nuovo prodotto' });
    await voce.getByLabel('Nome').fill(name);
    await voce.getByRole('button', { name: 'Salva' }).click();
    // Le marche sono chiuse finché non si aprono: il link è in fondo a loro.
    await page.getByRole('button', { name: `Mostra marche e prezzi di ${name}` }).click();
    await page.getByRole('link', { name: `Aggiungi una marca a ${name}` }).click();
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await form.getByLabel('Quantità', { exact: true }).fill('0,25');
    await form.getByLabel('Unità', { exact: true }).fill('Kilo');
    await form.getByLabel('Prezzo (€)').fill('3');
    await form.getByRole('button', { name: 'Salva' }).click();

    const row = page.locator(`[data-testid="product-row"][data-product-name="${name}"]`);
    const label = `${name} · 0,25 Kilo`;
    await expect(row).toBeVisible();
    await expect(row).toContainText('12,00 €/Kilo');
    await expect(row.getByTestId('current-stock')).toHaveText('0');

    // Carico +3
    await row.getByRole('button', { name: `Azioni per ${label}` }).click();
    await page.getByRole('menuitem', { name: 'Carico…' }).click();
    await page.getByRole('dialog').getByLabel('Quante').fill('3');
    await page.getByRole('button', { name: 'Registra il carico' }).click();
    await expect(row.getByTestId('current-stock')).toHaveText('3');

    // Scarico -1 → 2
    await row.getByRole('button', { name: `Togli un pezzo di ${label}` }).click();
    await expect(row.getByTestId('current-stock')).toHaveText('2');

    // Pulizia: elimina la voce creata, e con lei la variante
    await page.getByRole('button', { name: `Azioni per il prodotto ${name}` }).click();
    await page.getByRole('menuitem', { name: 'Elimina prodotto' }).click();
    await page.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(page.locator(`[data-testid="group-row"][data-group-name="${name}"]`)).toHaveCount(
      0,
    );
  });
});
