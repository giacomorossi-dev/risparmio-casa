// Le categorie della Dispensa (Cucina, Lavatrice…): la finestra «Categorie» le mette in
// ordine con le frecce e le cambia (nome, icona, colore). API finta nel browser.
import { expect, type Page, test } from '@playwright/test';

import { mockDispensaApi } from './dispensa-mock.ts';

const CUCINA = '00000000-0000-4000-8000-000000000501';
const LAVATRICE = '00000000-0000-4000-8000-000000000502';
const BAGNO = '00000000-0000-4000-8000-000000000503';
const SECTIONS = [
  { id: CUCINA, name: 'Cucina', icon: 'utensils', color: 'albicocca' },
  { id: LAVATRICE, name: 'Lavatrice', icon: 'washing-machine', color: 'pervinca' },
  { id: BAGNO, name: 'Bagno', icon: 'bath', color: 'cielo' },
];
const PRODUCTS = [
  { name: 'Detergente piatti', sectionId: CUCINA, brand: 'Svelto', currentStock: 2 },
  { name: 'Scottex', sectionId: CUCINA, currentStock: 0 },
  { name: 'Detersivo', sectionId: LAVATRICE, brand: 'Omino Bianco', currentStock: 3 },
];

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Categorie' });
const rowNames = (page: Page) =>
  dialog(page)
    .getByTestId('category-row')
    .evaluateAll((rows) => rows.map((r) => r.getAttribute('data-category-name')));
const pageOrder = (page: Page) =>
  page.getByTestId('dispensa-section').locator('h2').allTextContents();

async function openCategories(page: Page, opts: Parameters<typeof mockDispensaApi>[3] = {}) {
  const mock = await mockDispensaApi(page, PRODUCTS, [], { sections: SECTIONS, ...opts });
  await page.goto('/dispensa');
  // Il pulsante c'è già nella pagina del server: un clic prima che si attivi va perso.
  await expect(page.getByTestId('dispensa-section').first()).toBeVisible();
  await page.getByRole('button', { name: 'Categorie' }).click();
  await expect(dialog(page)).toBeVisible();
  return mock;
}

test.describe('Dispensa: categorie', () => {
  test('le frecce cambiano l’ordine, anche della pagina, e il fuoco resta sulla freccia', async ({
    page,
  }) => {
    const mock = await openCategories(page);
    expect(await rowNames(page)).toEqual(['Cucina', 'Lavatrice', 'Bagno']);

    const down = dialog(page).getByRole('button', { name: 'Sposta giù Cucina' });
    await down.click();
    await expect.poll(() => rowNames(page)).toEqual(['Lavatrice', 'Cucina', 'Bagno']);
    await expect(down).toBeFocused();
    await expect
      .poll(() => mock.sectionWrites.filter((w) => w.method === 'PUT').map((w) => w.body?.ids))
      .toEqual([[LAVATRICE, CUCINA, BAGNO]]);

    // La prima non sale più: spenta ma col fuoco, e non manda niente.
    const up = dialog(page).getByRole('button', { name: 'Sposta su Lavatrice' });
    await expect(up).toHaveAttribute('aria-disabled', 'true');
    await up.focus();
    await page.keyboard.press('Enter');
    await expect(up).toBeFocused();
    await expect.poll(() => rowNames(page)).toEqual(['Lavatrice', 'Cucina', 'Bagno']);

    await dialog(page).getByRole('button', { name: 'Fatto' }).click();
    expect(await pageOrder(page)).toEqual(['Lavatrice', 'Cucina', 'Bagno']);
  });

  test('un riordino rifiutato rimette l’ordine vero e lo dice', async ({ page }) => {
    await openCategories(page, { failOrder: true });
    await dialog(page).getByRole('button', { name: 'Sposta giù Cucina' }).click();
    await expect(page.getByText('L’ordine non si è salvato')).toBeVisible();
    await expect.poll(() => rowNames(page)).toEqual(['Cucina', 'Lavatrice', 'Bagno']);
  });

  test('Nuova categoria: nome, icona e colore, e va in fondo', async ({ page }) => {
    const mock = await openCategories(page);
    await dialog(page).getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    await editor.getByLabel('Nome').fill('Garage');
    await editor.getByRole('button', { name: /^Icona:/ }).click();
    await page.getByRole('radio', { name: 'lampadina' }).click();
    await editor.getByRole('radio', { name: 'Menta' }).check();
    await editor.getByRole('button', { name: 'Salva' }).click();

    await expect
      .poll(() => mock.sectionWrites.filter((w) => w.method === 'POST').map((w) => w.body))
      .toEqual([{ name: 'Garage', icon: 'lightbulb', color: 'menta' }]);
    await expect.poll(() => rowNames(page)).toEqual(['Cucina', 'Lavatrice', 'Bagno', 'Garage']);
    await expect(dialog(page).getByRole('button', { name: 'Nuova categoria' })).toBeFocused();
  });

  test('Modifica manda solo quello che cambia', async ({ page }) => {
    const mock = await openCategories(page);
    await dialog(page).getByRole('button', { name: 'Modifica Cucina' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica categoria' });
    await expect(editor.getByLabel('Nome')).toHaveValue('Cucina');
    await editor.getByRole('radio', { name: 'Limone' }).check();
    await editor.getByRole('button', { name: 'Salva' }).click();

    await expect
      .poll(() => mock.sectionWrites.filter((w) => w.method === 'PATCH').map((w) => w.body))
      .toEqual([{ color: 'limone' }]);
    await expect(dialog(page).getByRole('button', { name: 'Modifica Cucina' })).toBeFocused();
  });

  test('Modifica e Salva senza cambiare niente: niente richiesta, niente errore', async ({
    page,
  }) => {
    const mock = await openCategories(page);
    await dialog(page).getByRole('button', { name: 'Modifica Cucina' }).click();
    const editor = page.getByRole('dialog', { name: 'Modifica categoria' });
    // Uno spazio in fondo non è una modifica: il nome si salva senza.
    await editor.getByLabel('Nome').fill('Cucina ');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(editor).toBeHidden();
    await expect(dialog(page).getByRole('button', { name: 'Modifica Cucina' })).toBeFocused();
    await page.waitForTimeout(300);
    expect(mock.sectionWrites.filter((w) => w.method === 'PATCH')).toEqual([]);
    await expect(page.getByText(/non si è salvata/)).toHaveCount(0);
  });

  test('un nome già usato non si salva', async ({ page }) => {
    const mock = await openCategories(page);
    await dialog(page).getByRole('button', { name: 'Nuova categoria' }).click();
    const editor = page.getByRole('dialog', { name: 'Nuova categoria' });
    await editor.getByLabel('Nome').fill('cucina');
    await editor.getByRole('button', { name: 'Salva' }).click();
    await expect(editor.getByText('C’è già una categoria con questo nome.')).toBeVisible();
    expect(mock.sectionWrites).toEqual([]);
  });

  test('Elimina chiede conferma; i prodotti restano, senza categoria', async ({ page }) => {
    const mock = await openCategories(page);
    const drop = dialog(page).getByRole('button', { name: 'Elimina Cucina' });
    await drop.click();
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Cucina»?' });
    await expect(confirm).toContainText('I suoi 2 prodotti restano, senza categoria.');
    // No: niente cambia e il fuoco torna sul cestino.
    await confirm.getByRole('button', { name: 'No' }).click();
    await expect(drop).toBeFocused();
    await drop.click();
    await confirm.getByRole('button', { name: 'Sì, elimina' }).click();

    await expect.poll(() => rowNames(page)).toEqual(['Lavatrice', 'Bagno']);
    expect(mock.sectionWrites.map((w) => w.method)).toEqual(['DELETE']);
    await expect(dialog(page).getByRole('button', { name: 'Nuova categoria' })).toBeFocused();
  });
});
