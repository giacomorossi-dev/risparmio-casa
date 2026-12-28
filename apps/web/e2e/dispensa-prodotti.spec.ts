import { expect, type Page, test } from '@playwright/test';

import { daysAgo, mockDispensaApi } from './dispensa-mock.ts';

// La Dispensa come il foglio «Prodotti casa»: un prodotto per riga, divisi per sezione.
const CUCINA = '00000000-0000-4000-8000-0000000000c1';
const LAVATRICE = '00000000-0000-4000-8000-0000000000c2';
const BAGNO = '00000000-0000-4000-8000-0000000000c3';
const RISPARMIO = '00000000-0000-4000-8000-0000000000d1';
const EUROSPIN = '00000000-0000-4000-8000-0000000000d2';

const SECTIONS = [
  { id: LAVATRICE, name: 'Lavatrice' },
  { id: CUCINA, name: 'Cucina' },
  { id: BAGNO, name: 'Bagno' },
];
const STORES = [
  { id: RISPARMIO, name: 'Risparmio Casa' },
  { id: EUROSPIN, name: 'Eurospin' },
];

const SHEET = [
  {
    name: 'Detergente piatti',
    brand: 'Svelto',
    choice: 'quality' as const,
    currentStock: 6,
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 2.97,
    note: 'Pacco da 3',
    storeId: RISPARMIO,
    sectionId: CUCINA,
  },
  {
    name: 'Detergente piatti',
    brand: 'Dexal',
    choice: 'saving' as const,
    packageQty: 3,
    unit: 'Litro',
    packagePrice: 1.79,
    storeId: EUROSPIN,
    sectionId: CUCINA,
  },
  { name: 'Scottex', sectionId: CUCINA },
  { name: 'Sapone mani', brand: 'Felce Azzurra' },
];

const open = (page: Page) =>
  mockDispensaApi(page, SHEET, [], { sections: SECTIONS, stores: STORES });

/** La riga di un prodotto, per titolo (marca e nome). */
const row = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);

const section = (page: Page, name: string) =>
  page.locator('[data-testid="dispensa-section"]').filter({
    has: page.getByRole('heading', { name, exact: true }),
  });

test.describe('Dispensa: un prodotto per riga, come il foglio', () => {
  test('la tabella divide i prodotti per sezione, come il foglio', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await expect(page.locator('[data-testid="dispensa-section"] h2')).toHaveText([
      'Bagno',
      'Cucina',
      'Lavatrice',
      'Senza sezione',
    ]);
    await expect(section(page, 'Bagno')).toContainText('Nessun prodotto in questa sezione.');
    const cucina = section(page, 'Cucina').getByTestId('product-row');
    await expect(cucina).toHaveCount(3);
    expect(
      await cucina.evaluateAll((rows) => rows.map((r) => r.getAttribute('data-product-name'))),
    ).toEqual(['Svelto Detergente piatti', 'Dexal Detergente piatti', 'Scottex']);
    await expect(section(page, 'Senza sezione')).toContainText('Felce Azzurra Sapone mani');
  });

  test('una riga dice marca, confezione, prezzo, prezzo unitario e negozio', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    const table = section(page, 'Cucina').getByRole('table');
    for (const name of ['Foto', 'Prodotto', 'Qualità', 'Confezione', 'Prezzo', 'Negozio', 'Scorta'])
      await expect(table.getByRole('columnheader', { name, exact: true })).toBeVisible();

    const svelto = row(page, 'Svelto Detergente piatti');
    for (const text of ['3 Litro', '2,97 €', '0,99 €/Litro', 'Risparmio Casa', 'Pacco da 3'])
      await expect(svelto).toContainText(text);
    await expect(svelto.getByRole('img', { name: 'Qualità' })).toBeVisible();
    await expect(svelto.getByText('più conveniente')).toHaveCount(0);
    await expect(svelto.getByTestId('current-stock')).toHaveText('6');

    const dexal = row(page, 'Dexal Detergente piatti');
    await expect(dexal.getByRole('img', { name: 'Risparmio' })).toBeVisible();
    await expect(dexal.getByText('più conveniente')).toBeVisible();
    await expect(dexal).toContainText('0,60 €/Litro');
  });

  test('sul telefono le righe compatte', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.goto('/dispensa');
    const svelto = row(page, 'Svelto Detergente piatti');
    await expect(svelto).toContainText('3 Litro · Risparmio Casa');
    await expect(svelto).toContainText('2,97 € · 0,99 €/Litro');
    await expect(page.locator('table')).toHaveCount(0);
  });

  test('Elimina chiede conferma', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    const actions = page.getByRole('button', { name: 'Azioni per Scottex' });
    await actions.click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Eliminare «Scottex»?' });
    await expect(confirm).toContainText('Spariscono anche la scorta e la foto.');
    await confirm.getByRole('button', { name: 'No' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(actions).toBeFocused();
    expect(mock.deleted).toEqual([]);

    await actions.click();
    await page.getByRole('menuitem', { name: 'Elimina' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(row(page, 'Scottex')).toHaveCount(0);
    expect(mock.deleted).toHaveLength(1);
    await expect(page.getByRole('button', { name: 'Nuovo prodotto' })).toBeFocused();
  });

  test('Sezioni: aggiungi, rinomina, elimina', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Sezioni' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sezioni' });
    await dialog.getByRole('textbox', { name: 'Nuova sezione' }).fill('Igiene corpo');
    await dialog.getByRole('button', { name: 'Aggiungi' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Nome di «Igiene corpo»' })).toBeVisible();

    const bagno = dialog.getByRole('textbox', { name: 'Nome di «Bagno»' });
    await bagno.fill('Bagno e sanitari');
    await bagno.press('Enter');
    await expect(dialog.getByRole('textbox', { name: 'Nome di «Bagno e sanitari»' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Elimina «Lavatrice»' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Nome di «Lavatrice»' })).toHaveCount(0);
    expect(mock.sectionWrites).toEqual([
      { method: 'POST', body: { name: 'Igiene corpo' } },
      { method: 'PATCH', id: BAGNO, body: { name: 'Bagno e sanitari' } },
      { method: 'DELETE', id: LAVATRICE },
    ]);

    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="dispensa-section"] h2')).toHaveText([
      'Bagno e sanitari',
      'Cucina',
      'Igiene corpo',
      'Senza sezione',
    ]);
  });

  test('a occhio: il livello si sceglie dal menu della riga', async ({ page }) => {
    const mock = await mockDispensaApi(page, [
      { name: 'Detersivo', tracking: 'level', level: 2, levelCheckedAt: daysAgo(1) },
    ]);
    await page.goto('/dispensa');
    const detersivo = row(page, 'Detersivo');
    const level = detersivo.getByRole('combobox', { name: 'Quanto Detersivo c’è' });
    await expect(level).toContainText('Medio');
    await expect(detersivo.getByTestId('current-stock')).toHaveCount(0);
    await level.click();
    await page.getByRole('option', { name: 'Poco' }).click();
    await expect(level).toContainText('Poco');
    await expect(detersivo.getByText('ti serve!', { exact: true })).toBeVisible();
    await expect(level).toBeFocused();
    expect(mock.patches.map((p) => p.body)).toEqual([{ level: 1 }]);
  });
});
