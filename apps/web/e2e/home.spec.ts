import { expect, test } from '@playwright/test';

// La home: le card delle sotto-app aprono la loro pagina con un link vero, senza
// etichette da abbonamento (è un progetto di studio, non ci sono piani a pagamento).

test.describe('home', () => {
  test('ogni app si apre con un link che dice quale, senza Gratis o Premium', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 2, name: 'Le app' })).toBeVisible();
    await expect(page.getByText(/^(Gratis|Premium)$/)).toHaveCount(0);
    for (const [name, href] of [
      ['Apri Quale conviene', '/quale-conviene'],
      ['Apri Dispensa', '/dispensa'],
      ['Apri Utilità', '/utilita'],
      ['Apri Volantini', '/volantini'],
    ]) {
      await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
    }
    await expect(page.getByRole('link', { name: 'Scopri le app' })).toHaveAttribute(
      'href',
      '#subapps',
    );
  });
});
