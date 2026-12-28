// Le voci della Dispensa («Detergente piatti») con le loro varianti (Svelto 1 l, Dexal 1 l):
// il totale, le soglie, la pagina della voce. API finta nel browser (dispensa-mock.ts).
import { expect, type Page, test } from '@playwright/test';

import { daysAgo, mockDispensaApi } from './dispensa-mock.ts';

const CUCINA = '00000000-0000-4000-8000-000000000501';
const LAVATRICE = '00000000-0000-4000-8000-000000000502';
const SECTIONS = [
  { id: CUCINA, name: 'Cucina' },
  { id: LAVATRICE, name: 'Lavatrice' },
];

const piatti = { name: 'Detergente piatti', sectionId: CUCINA };
const PRODUCTS = [
  { ...piatti, brand: 'Svelto', packageQty: 1, unit: 'Litro', currentStock: 3 },
  { ...piatti, brand: 'Dexal', packageQty: 1, unit: 'Litro', currentStock: 1 },
  { ...piatti, brand: 'Svelto', packageQty: 500, unit: 'ml', currentStock: 1 },
];
const THRESHOLDS = [{ ...piatti, lowBelow: 4, fullFrom: 5, countUnit: 'l' }];

const groupRow = (page: Page, name: string) =>
  page.locator(`[data-testid="group-row"][data-group-name="${name}"]`);
const row = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);
const groupLink = (page: Page, name: string) =>
  groupRow(page, name).getByRole('link', { name, exact: true });
const groupMenu = (page: Page, name: string) =>
  groupRow(page, name).getByRole('button', { name: `Azioni per il prodotto ${name}` });

test.describe('Dispensa: prodotti e marche', () => {
  test('il prodotto somma le sue marche, in pezzi e in litri, e le mostra sotto', async ({
    page,
  }) => {
    await mockDispensaApi(page, PRODUCTS, [], { sections: SECTIONS, groups: THRESHOLDS });
    await page.goto('/dispensa');
    const group = groupRow(page, 'Detergente piatti');
    await expect(group).toContainText('5 pezzi · 4,5 litri · medio');
    await expect(group).not.toContainText('ti serve');
    const cucina = page.getByRole('region', { name: 'Cucina' });
    await expect(cucina.getByTestId('product-row')).toHaveCount(3);
    await expect(cucina).toContainText('1 prodotto');
  });

  test('sotto «poco sotto» il prodotto ti serve', async ({ page }) => {
    await mockDispensaApi(page, PRODUCTS, [], { sections: SECTIONS, groups: THRESHOLDS });
    await page.goto('/dispensa');
    const remove = row(page, 'Svelto Detergente piatti')
      .first()
      .getByRole('button', { name: 'Togli un pezzo di Svelto Detergente piatti · 1 Litro' });
    await remove.click();
    await expect(groupRow(page, 'Detergente piatti')).toContainText('3,5 litri · poco');
    await expect(groupRow(page, 'Detergente piatti')).toContainText('ti serve!');
  });

  test('Nuovo prodotto: nome, categoria e soglie; poi la sua prima marca', async ({ page }) => {
    const mock = await mockDispensaApi(page, [], [], { sections: SECTIONS });
    await page.goto('/dispensa');
    await page.getByRole('link', { name: 'Nuovo prodotto' }).click();
    await expect(page).toHaveTitle('Nuovo prodotto · Dispensa · Risparmio Casa');
    const form = page.getByRole('region', { name: 'Nuovo prodotto' });
    await form.getByLabel('Nome').fill('Sale');
    await form.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: 'Cucina' }).click();
    await form.getByRole('combobox', { name: 'Conta in' }).click();
    await page.getByRole('option', { name: 'kg' }).click();
    await form.getByLabel('Poco sotto').fill('1,5');
    await form.getByRole('button', { name: 'Salva' }).click();

    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(page.getByText('Aggiunto «Sale».')).toBeVisible();
    expect(mock.groupWrites).toEqual([
      {
        method: 'POST',
        body: {
          name: 'Sale',
          sectionId: CUCINA,
          tracking: 'pieces',
          countUnit: 'kg',
          lowBelow: 1.5,
        },
      },
    ]);
    await expect(groupLink(page, 'Sale')).toBeFocused();
    const group = groupRow(page, 'Sale');
    await expect(page.getByRole('region', { name: 'Cucina' })).toContainText('Nessuna marca.');

    await page.getByRole('link', { name: 'Aggiungi una marca a Sale' }).click();
    const variant = page.getByRole('region', { name: 'Nuova marca' });
    await expect(variant.getByRole('combobox', { name: 'Prodotto' })).toContainText('Sale');
    await variant.getByLabel('Marca').fill('Finish');
    await variant.getByLabel('Quantità per confezione').fill('1');
    await variant.getByLabel('Unità').fill('Kilo');
    await variant.getByRole('button', { name: 'Salva' }).click();

    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.created).toEqual([
      { groupId: mock.groups[0]?.id, brand: 'Finish', packageQty: 1, unit: 'Kilo' },
    ]);
    await expect(row(page, 'Finish Sale')).toBeVisible();
    await expect(group).toContainText('0 pezzi · 0 kg · finito');
  });

  test('a occhio il livello sta sulla riga del prodotto', async ({ page }) => {
    const mock = await mockDispensaApi(
      page,
      [
        {
          name: 'Detersivo',
          brand: 'Omino Bianco',
          tracking: 'level',
          level: 2,
          levelCheckedAt: daysAgo(1),
        },
      ],
      [],
      { sections: SECTIONS },
    );
    await page.goto('/dispensa');
    const level = groupRow(page, 'Detersivo').getByRole('combobox', {
      name: 'Quanto Detersivo c’è',
    });
    await expect(level).toContainText('Medio');
    await level.click();
    await page.getByRole('option', { name: 'Poco' }).click();
    await expect(level).toContainText('Poco');
    expect(mock.groupWrites.map((w) => w.body)).toEqual([{ level: 1 }]);
    // La variante non ha −1 e +1: a occhio non si contano i pezzi.
    await expect(
      row(page, 'Omino Bianco Detersivo').getByRole('button', { name: /pezzo/ }),
    ).toHaveCount(0);
  });

  test('soglie sbagliate lo dicono sempre, e a occhio non bloccano Salva', async ({ page }) => {
    const mock = await mockDispensaApi(page, PRODUCTS, [], {
      sections: SECTIONS,
      groups: [{ ...piatti, lowBelow: 2, fullFrom: 5, countUnit: 'l' }],
    });
    await page.goto('/dispensa');
    await groupMenu(page, 'Detergente piatti').click();
    await page.getByRole('menuitem', { name: 'Modifica prodotto' }).click();
    const form = page.getByRole('region', { name: 'Detergente piatti' });
    const low = form.getByLabel('Poco sotto (litri)');
    const full = form.getByLabel('Tanto da (litri)');
    const save = form.getByRole('button', { name: 'Salva' });
    // «Tanto da» non toccato: l'errore dell'ordine si vede lo stesso, accanto a lui.
    await low.fill('6');
    await expect(full).toHaveAttribute('aria-invalid', 'true');
    await expect(full).toHaveAccessibleDescription(
      'Scrivi un numero non più piccolo di «Poco sotto»',
    );
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await low.fill('0');
    await low.blur();
    await expect(low).toHaveAttribute('aria-invalid', 'true');
    // A occhio le soglie non contano: Salva va, e quelle salvate restano.
    const tracking = form.getByRole('group', { name: 'Come la conti' });
    await tracking.getByRole('button', { name: 'A occhio' }).click();
    await expect(save).not.toHaveAttribute('aria-disabled', 'true');
    // Tornando a pezzi l'errore è ancora lì.
    await tracking.getByRole('button', { name: 'A pezzi' }).click();
    await expect(low).toHaveAttribute('aria-invalid', 'true');
    await tracking.getByRole('button', { name: 'A occhio' }).click();
    await save.click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.groupWrites[0]?.body).toMatchObject({
      tracking: 'level',
      lowBelow: 2,
      fullFrom: 5,
    });
  });

  test('Modifica prodotto cambia nome e categoria per tutte le marche', async ({ page }) => {
    const mock = await mockDispensaApi(page, PRODUCTS.slice(0, 2), [], { sections: SECTIONS });
    await page.goto('/dispensa');
    await groupMenu(page, 'Detergente piatti').click();
    await page.getByRole('menuitem', { name: 'Modifica prodotto' }).click();
    await expect(page).toHaveTitle('Modifica prodotto · Dispensa · Risparmio Casa');
    const form = page.getByRole('region', { name: 'Detergente piatti' });
    await form.getByLabel('Nome').fill('Piatti');
    await form.getByRole('combobox', { name: 'Categoria' }).click();
    await page.getByRole('option', { name: 'Lavatrice' }).click();
    await form.getByRole('button', { name: 'Salva' }).click();

    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(page.getByText('Salvato «Piatti».')).toBeVisible();
    expect(mock.groupWrites[0]?.body).toMatchObject({ name: 'Piatti', sectionId: LAVATRICE });
    const lavatrice = page.getByRole('region', { name: 'Lavatrice' });
    await expect(lavatrice.getByTestId('product-row')).toHaveCount(2);
    await expect(row(page, 'Dexal Piatti')).toBeVisible();
    await expect(groupLink(page, 'Piatti')).toBeFocused();
  });

  test('Elimina prodotto chiede conferma e toglie anche le marche', async ({ page }) => {
    const mock = await mockDispensaApi(page, PRODUCTS.slice(0, 2), [], { sections: SECTIONS });
    await page.goto('/dispensa');
    await groupMenu(page, 'Detergente piatti').click();
    await page.getByRole('menuitem', { name: 'Elimina prodotto' }).click();
    const dialog = page.getByRole('alertdialog', {
      name: 'Eliminare il prodotto «Detergente piatti»?',
    });
    await expect(dialog).toContainText('2 marche');
    await dialog.getByRole('button', { name: 'Sì, elimina' }).click();
    await expect(groupRow(page, 'Detergente piatti')).toHaveCount(0);
    await expect(page.getByTestId('product-row')).toHaveCount(0);
    expect(mock.groupWrites.map((w) => w.method)).toEqual(['DELETE']);
    await expect(page.getByRole('link', { name: 'Nuovo prodotto' })).toBeFocused();
  });

  test('una marca passa a un altro prodotto dal menu Prodotto', async ({ page }) => {
    const mock = await mockDispensaApi(
      page,
      [
        { name: 'Balsamo 200ml', brand: 'Fructis', currentStock: 1 },
        { name: 'Balsamo', brand: 'Head & Shoulders', currentStock: 1 },
      ],
      [],
    );
    await page.goto('/dispensa');
    await row(page, 'Fructis Balsamo 200ml').getByRole('link').click();
    const form = page.getByRole('region', { name: 'Fructis Balsamo 200ml' });
    await form.getByRole('combobox', { name: 'Prodotto' }).click();
    await page.getByRole('option', { name: 'Balsamo', exact: true }).click();
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    const balsamo = mock.groups.find((g) => g.name === 'Balsamo');
    expect(mock.patches[0]?.body).toMatchObject({ groupId: balsamo?.id });
    await expect(groupRow(page, 'Balsamo')).toContainText('2 pezzi');
  });
});
