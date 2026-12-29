// La pagina della marca della Dispensa, con l'API finta nel browser (dispensa-mock.ts).
// Le righe delle marche ci sono solo col prodotto aperto (`openGroup`).
import { expect, type Page, test } from '@playwright/test';

import { mockDispensaApi, openGroup } from './dispensa-mock.ts';

const SVELTO = '00000000-0000-4000-8000-000000000001';
const LATTE = '00000000-0000-4000-8000-000000000002';
/** Il prodotto (nel codice «voce») di Svelto: il primo creato dal mock. */
const DETERGENTE = '00000000-0000-4000-8000-000000000700';

const SVELTO_START = {
  name: 'Detergente piatti',
  brand: 'Svelto',
  packageQty: 3,
  unit: 'Litro',
  packagePrice: 2.97,
};

const PRODUCTS = [
  SVELTO_START,
  {
    name: 'Latte',
    packageQty: 0.94,
    unit: 'Litro',
    imageUrl: `/api/dispensa/products/${LATTE}/image?v=1`,
  },
];

const open = (page: Page) => mockDispensaApi(page, PRODUCTS);

const row = (page: Page, title: string) =>
  page.locator(`[data-testid="product-row"][data-product-name="${title}"]`);

const productUrl = (id: string) => new RegExp(`/dispensa/marca/${id}$`);

/** Le breadcrumb in cima alla pagina (Dispensa › il prodotto › la marca). */
const crumbs = (page: Page) => page.getByRole('navigation', { name: 'Sei qui' });
const crumb = (page: Page, name: string) => crumbs(page).getByRole('link', { name, exact: true });

/** Dalla Dispensa, aperto il suo prodotto, il link della marca. */
async function openFromList(page: Page, group: string, title: string) {
  await page.goto('/dispensa');
  await openGroup(page, group);
  await row(page, title).getByRole('link', { name: title }).click();
  return page.getByRole('region', { name: title });
}

test.describe('Dispensa: la pagina della marca', () => {
  test('il nome nella riga apre la pagina della marca', async ({ page }) => {
    await open(page);
    const form = await openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await expect(page).toHaveURL(productUrl(SVELTO));
    await expect(
      page.getByRole('heading', { level: 1, name: 'Svelto Detergente piatti' }),
    ).toBeVisible();
    for (const name of ['La marca', 'Un pezzo', 'Confezioni', 'Qualità e note']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    await expect(page).toHaveTitle('Modifica marca · Dispensa · Risparmio Casa');
    await expect(crumb(page, 'Dispensa')).toBeVisible();
    await expect(form.getByLabel('Prezzo (€)')).toHaveValue('2,97');
  });

  test('Modifica nel menu apre la stessa pagina', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Detergente piatti');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('button', { name: 'Azioni per Svelto Detergente piatti · 3 Litro' })
      .click();
    await page.getByRole('menuitem', { name: 'Modifica' }).click();
    await expect(page).toHaveURL(productUrl(SVELTO));
  });

  test('aperta direttamente, Salva e Annulla portano alla Dispensa', async ({ page }) => {
    const mock = await open(page);
    await page.goto(`/dispensa/marca/${LATTE}`);
    const form = page.getByRole('region', { name: 'Latte' });
    await expect(form.getByLabel('Quantità', { exact: true })).toHaveValue('0,94');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toHaveLength(1);
    await page.goto(`/dispensa/marca/${LATTE}`);
    await form.getByRole('button', { name: 'Annulla' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toHaveLength(1);
  });

  test('dopo Salva la pagina della marca non resta dietro nella cronologia', async ({ page }) => {
    await open(page);
    const form = await openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await form.getByLabel('Marca', { exact: true }).fill('Svelto Gel');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await page.goBack();
    await expect(page).not.toHaveURL(/\/dispensa\/marca\//);
  });

  test('una marca che non c’è', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa/marca/00000000-0000-4000-8000-00000000dead');
    await expect(page.getByText('Questa marca non c’è più.')).toBeVisible();
    await page.getByRole('link', { name: 'Torna alla Dispensa' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
  });

  test('Aggiungi una marca apre la pagina vuota, col prodotto già scelto', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Azioni per il prodotto Latte' }).click();
    await page.getByRole('menuitem', { name: 'Aggiungi una marca' }).click();
    await expect(page).toHaveURL(/\/dispensa\/marca\/nuova\?prodotto=/);
    await expect(page.getByRole('heading', { level: 1, name: 'Nuova marca' })).toBeVisible();
    await expect(page).toHaveTitle('Nuova marca · Dispensa · Risparmio Casa');
    await expect(crumbs(page).getByRole('listitem')).toHaveText([
      'Dispensa',
      'Latte',
      'Nuova marca',
    ]);
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await expect(form.getByText(/^Una marca di un prodotto: quanto c.è in un pezzo/)).toBeVisible();
    await expect(form.getByRole('combobox', { name: 'Prodotto' })).toContainText('Latte');
    await expect(form.getByLabel('Marca', { exact: true })).toHaveValue('');
    await expect(form.getByLabel('Nome', { exact: true })).toHaveValue('');
    // Parte con la singola, senza prezzo.
    await expect(form.locator('fieldset')).toHaveCount(1);
    const single = form.getByRole('group', { name: 'Singola' });
    await expect(single.getByLabel('Pezzi')).toHaveValue('1');
    await expect(single.getByLabel('Prezzo (€)')).toHaveValue('');
    await expect(form.getByRole('button', { name: 'Salva' })).not.toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('una marca senza prodotto non si salva', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa/marca/nuova');
    await expect(crumbs(page).getByRole('listitem')).toHaveText(['Dispensa', 'Nuova marca']);
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await expect(form.getByRole('combobox', { name: 'Prodotto' })).toContainText(
      'Scegli il prodotto',
    );
    const save = form.getByRole('button', { name: 'Salva' });
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await form.getByLabel('Marca', { exact: true }).fill('Granarolo');
    await save.click({ force: true });
    await expect(page).toHaveURL(/\/dispensa\/marca\/nuova$/);
    expect(mock.created).toEqual([]);
  });
});

test.describe('Dispensa: il nome della marca', () => {
  test('scritto «Maxipacco», Salva lo manda e la riga lo mostra', async ({ page }) => {
    const mock = await open(page);
    const form = await openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await form.getByLabel('Nome', { exact: true }).fill('Maxipacco');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toHaveLength(1);
    expect(mock.patches[0]?.body).toMatchObject({ brand: 'Svelto', variantName: 'Maxipacco' });
    await expect(
      page.getByText('Salvata «Svelto Maxipacco Detergente piatti · 3 Litro».'),
    ).toBeVisible();
    const saved = row(page, 'Svelto Maxipacco Detergente piatti');
    await expect(saved.locator(`[data-product-link="${SVELTO}"]`)).toHaveText('Svelto Maxipacco');
  });

  test('svuotato in modifica, Salva lo manda vuoto (null)', async ({ page }) => {
    const mock = await mockDispensaApi(page, [{ ...SVELTO_START, variantName: 'Maxipacco' }]);
    await page.goto(`/dispensa/marca/${SVELTO}`);
    const form = page.getByRole('region', { name: 'Svelto Maxipacco Detergente piatti' });
    await expect(form.getByLabel('Nome', { exact: true })).toHaveValue('Maxipacco');
    await form.getByLabel('Nome', { exact: true }).fill('');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches[0]?.body).toMatchObject({ variantName: null });
  });

  test('una marca nuova senza nome non lo manda', async ({ page }) => {
    const mock = await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Latte');
    await page.getByRole('link', { name: 'Aggiungi una marca a Latte' }).click();
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await form.getByLabel('Marca', { exact: true }).fill('Granarolo');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page.getByText('Aggiunta «Granarolo Latte».')).toBeVisible();
    expect(mock.created).toHaveLength(1);
    expect(mock.created[0]).toMatchObject({ brand: 'Granarolo' });
    expect(mock.created[0]).not.toHaveProperty('variantName');
    // La singola senza prezzo, come parte la pagina.
    expect(mock.created[0]?.packs).toEqual([{ pieces: 1, price: null }]);
  });
});

test.describe('Dispensa: un pezzo e le confezioni della marca', () => {
  test('la confezione ha solo Pezzi, Prezzo e Togli; l’ultima non si toglie', async ({ page }) => {
    await open(page);
    await page.goto(`/dispensa/marca/${SVELTO}`);
    const form = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    // «Un pezzo»: quanto c'è in una bottiglia.
    await expect(form.getByLabel('Quantità', { exact: true })).toHaveValue('3');
    await expect(form.getByLabel('Unità', { exact: true })).toHaveValue('Litro');
    await expect(form.locator('fieldset')).toHaveCount(1);
    const single = form.getByRole('group', { name: 'Singola' });
    await expect(single.getByLabel('Pezzi')).toHaveValue('1');
    await expect(single.getByLabel('Prezzo (€)')).toHaveValue('2,97');
    // Niente negozio: si sceglie nel carico.
    await expect(single.getByRole('textbox')).toHaveCount(2);
    await expect(single.getByRole('combobox')).toHaveCount(0);
    await expect(single.getByRole('button')).toHaveCount(1);
    await expect(single.getByText(/negozio/i)).toHaveCount(0);
    // L'ultima: «Togli» spento ma raggiungibile con la tastiera, e non toglie.
    const remove = single.getByRole('button', { name: 'Togli la confezione Singola' });
    await expect(remove).toHaveAttribute('aria-disabled', 'true');
    await single.getByLabel('Pezzi').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(remove).toBeFocused();
    await remove.click({ force: true });
    await expect(form.locator('fieldset')).toHaveCount(1);
    await expect(remove).toBeFocused();
  });

  test('Aggiungi una confezione: fuoco sui pezzi della nuova, che prende il suo nome', async ({
    page,
  }) => {
    await open(page);
    await page.goto(`/dispensa/marca/${SVELTO}`);
    const form = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    await form.getByRole('button', { name: 'Aggiungi una confezione' }).click();
    const packs = form.locator('fieldset');
    await expect(packs).toHaveCount(2);
    const added = packs.nth(1);
    await expect(added.getByLabel('Pezzi')).toBeFocused();
    await expect(added.getByLabel('Pezzi')).toHaveValue('');
    await page.keyboard.type('6');
    await expect(added).toHaveAccessibleName('Pacco da 6');
    await expect(form.getByRole('group', { name: 'Pacco da 6' }).getByLabel('Pezzi')).toBeFocused();
    // Con due, anche la prima si toglie.
    await expect(
      form.getByRole('button', { name: 'Togli la confezione Singola' }),
    ).not.toHaveAttribute('aria-disabled', 'true');
  });

  test('Togli porta il fuoco su Aggiungi; il PATCH manda le confezioni con gli id', async ({
    page,
  }) => {
    const mock = await mockDispensaApi(page, [
      {
        name: 'Detergente piatti',
        brand: 'Svelto',
        packageQty: 1,
        unit: 'Litro',
        packs: [
          { pieces: 1, price: 1 },
          { pieces: 3, price: 2.97 },
        ],
      },
    ]);
    const singleId = mock.products[0]?.packs[0]?.id;
    expect(singleId).toBeTruthy();
    await page.goto('/dispensa');
    await openGroup(page, 'Detergente piatti');
    await row(page, 'Svelto Detergente piatti')
      .getByRole('link', { name: 'Svelto Detergente piatti' })
      .click();
    const form = page.getByRole('region', { name: 'Svelto Detergente piatti' });
    await expect(form.locator('fieldset')).toHaveCount(2);

    await form.getByRole('button', { name: 'Togli la confezione Pacco da 3' }).click();
    await expect(form.locator('fieldset')).toHaveCount(1);
    const add = form.getByRole('button', { name: 'Aggiungi una confezione' });
    await expect(add).toBeFocused();

    await add.click();
    await page.keyboard.type('6');
    await form.getByRole('group', { name: 'Pacco da 6' }).getByLabel('Prezzo (€)').fill('4,80');
    await form.getByRole('group', { name: 'Singola' }).getByLabel('Prezzo (€)').fill('1,10');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);

    expect(mock.patches).toHaveLength(1);
    // Quella che resta col suo id, la nuova senza, quella tolta non c'è.
    expect(mock.patches[0]?.body.packs).toEqual([
      { id: singleId, pieces: 1, price: 1.1 },
      { pieces: 6, price: 4.8 },
    ]);
    const packLines = row(page, 'Svelto Detergente piatti').getByRole('list', {
      name: 'Confezioni di Svelto Detergente piatti',
    });
    await expect(packLines).toContainText('Pacco da 6');
    await expect(packLines).not.toContainText('Pacco da 3');
  });
});

test.describe('Dispensa: le breadcrumb della marca', () => {
  test('Dispensa › il prodotto › la marca; il prodotto apre la sua pagina', async ({ page }) => {
    await open(page);
    await openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await expect(crumbs(page).getByRole('listitem')).toHaveText([
      'Dispensa',
      'Detergente piatti',
      'Svelto',
    ]);
    await crumb(page, 'Detergente piatti').click();
    await expect(page).toHaveURL(new RegExp(`/dispensa/prodotto/${DETERGENTE}$`));
    await expect(page.getByRole('heading', { level: 1, name: 'Detergente piatti' })).toBeVisible();
  });

  test('solo la marca è la pagina di adesso (aria-current)', async ({ page }) => {
    await open(page);
    await page.goto(`/dispensa/marca/${SVELTO}`);
    const current = crumbs(page).locator('[aria-current="page"]');
    await expect(current).toHaveText(['Svelto']);
    await expect(crumb(page, 'Dispensa')).not.toHaveAttribute('aria-current', 'page');
  });

  test('«Dispensa» porta alla Dispensa', async ({ page }) => {
    await open(page);
    await page.goto(`/dispensa/marca/${SVELTO}`);
    await crumb(page, 'Dispensa').click();
    await expect(page).toHaveURL(/\/dispensa$/);
  });
});

test.describe('Dispensa: tornando dalla pagina della marca', () => {
  /** Abbastanza prodotti da far scorrere la pagina: l'ultimo sta in fondo. */
  const MANY = Array.from({ length: 30 }, (_, i) => ({
    name: `Prodotto ${String(i + 1).padStart(2, '0')}`,
  }));
  const LAST = '00000000-0000-4000-8000-000000000030';
  const link = (page: Page, id: string) => page.locator(`[data-product-link="${id}"]`);

  test('dopo Salva il fuoco torna sulla marca, aperta e in vista, con l’avviso', async ({
    page,
  }) => {
    await mockDispensaApi(page, MANY);
    await page.goto('/dispensa');
    await openGroup(page, 'Prodotto 30');
    await link(page, LAST).click();
    const form = page.getByRole('region', { name: 'Prodotto 30' });
    await form.getByLabel('Marca', { exact: true }).fill('Nuova');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(page.getByText('Salvata «Nuova Prodotto 30».')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Mostra marche e prezzi di Prodotto 30' }),
    ).toHaveAttribute('aria-expanded', 'true');
    await expect(link(page, LAST)).toBeFocused();
    await expect(link(page, LAST)).toBeInViewport();
  });

  test('una marca nuova: Aggiunta e fuoco sulla sua riga', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await page.getByRole('button', { name: 'Azioni per il prodotto Latte' }).click();
    await page.getByRole('menuitem', { name: 'Aggiungi una marca' }).click();
    const form = page.getByRole('region', { name: 'Nuova marca' });
    await form.getByLabel('Marca', { exact: true }).fill('Granarolo');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page.getByText('Aggiunta «Granarolo Latte».')).toBeVisible();
    await expect(row(page, 'Granarolo Latte').locator('[data-product-link]')).toBeFocused();
  });

  test('Annulla torna col fuoco sulla marca, o su Nuovo prodotto', async ({ page }) => {
    await open(page);
    await page.goto('/dispensa');
    await openGroup(page, 'Detergente piatti');
    await link(page, SVELTO).click();
    await page
      .getByRole('region', { name: 'Svelto Detergente piatti' })
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect(link(page, SVELTO)).toBeFocused();
    await expect(page.getByText(/^Salvat/)).toHaveCount(0);
    await page.getByRole('link', { name: 'Nuovo prodotto' }).click();
    await page
      .getByRole('region', { name: 'Nuovo prodotto' })
      .getByRole('button', { name: 'Annulla' })
      .click();
    await expect(page.getByRole('link', { name: 'Nuovo prodotto' })).toBeFocused();
  });

  test('aperta direttamente, dopo Salva il fuoco va sulla marca', async ({ page }) => {
    await mockDispensaApi(page, MANY);
    await page.goto(`/dispensa/marca/${LAST}`);
    await page
      .getByRole('region', { name: 'Prodotto 30' })
      .getByRole('button', { name: 'Salva' })
      .click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(link(page, LAST)).toBeFocused();
    await expect(link(page, LAST)).toBeInViewport();
  });
});

test.describe('Dispensa: uscire dalla pagina della marca senza salvare', () => {
  const leaveDialog = (page: Page) =>
    page.getByRole('alertdialog', { name: 'Uscire senza salvare?' });
  const openSvelto = (page: Page) =>
    openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');

  test('con modifiche, «Dispensa» nelle breadcrumb chiede', async ({ page }) => {
    const mock = await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Marca', { exact: true }).fill('Svelto Gel');
    await crumb(page, 'Dispensa').click();
    await expect(leaveDialog(page)).toBeVisible();
    await expect(leaveDialog(page)).toContainText('Le modifiche a questa marca si perdono.');
    await leaveDialog(page).getByRole('button', { name: 'Resta' }).click();
    await expect(leaveDialog(page)).toBeHidden();
    await expect(page).toHaveURL(productUrl(SVELTO));
    await expect(form.getByLabel('Marca', { exact: true })).toHaveValue('Svelto Gel');
    await crumb(page, 'Dispensa').click();
    await leaveDialog(page).getByRole('button', { name: 'Esci senza salvare' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    expect(mock.patches).toEqual([]);
  });

  test('con modifiche, anche il prodotto nelle breadcrumb chiede', async ({ page }) => {
    await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Prezzo (€)').fill('3,50');
    await crumb(page, 'Detergente piatti').click();
    await expect(leaveDialog(page)).toBeVisible();
    await leaveDialog(page).getByRole('button', { name: 'Esci senza salvare' }).click();
    await expect(page).toHaveURL(new RegExp(`/dispensa/prodotto/${DETERGENTE}$`));
  });

  test('indietro del browser con modifiche chiede, e Resta lascia tutto com’era', async ({
    page,
  }) => {
    await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Extra').fill('in offerta');
    await page.goBack();
    await expect(leaveDialog(page)).toBeVisible();
    await leaveDialog(page).getByRole('button', { name: 'Resta' }).click();
    await expect(page).toHaveURL(productUrl(SVELTO));
    await expect(form.getByLabel('Extra')).toHaveValue('in offerta');
  });

  test('senza modifiche si esce senza chiedere', async ({ page }) => {
    await open(page);
    const form = await openFromList(page, 'Latte', 'Latte');
    await expect(form.getByLabel('Quantità', { exact: true })).toHaveValue('0,94');
    await expect(form.getByRole('img', { name: 'Anteprima della foto' })).toBeVisible();
    await crumb(page, 'Dispensa').click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(leaveDialog(page)).toHaveCount(0);
  });

  test('Salva e Annulla non chiedono', async ({ page }) => {
    await open(page);
    let form = await openSvelto(page);
    await form.getByLabel('Marca', { exact: true }).fill('Svelto Gel');
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(leaveDialog(page)).toHaveCount(0);
    // Tornando, la marca salvata è aperta.
    await row(page, 'Svelto Gel Detergente piatti')
      .getByRole('link', { name: 'Svelto Gel Detergente piatti' })
      .click();
    form = page.getByRole('region', { name: 'Svelto Gel Detergente piatti' });
    await form.getByLabel('Marca', { exact: true }).fill('Svelto');
    await form.getByRole('button', { name: 'Annulla' }).click();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect(leaveDialog(page)).toHaveCount(0);
  });

  test('anche cambiare solo la foto conta come modifica', async ({ page }) => {
    await open(page);
    const form = await openFromList(page, 'Latte', 'Latte');
    await form.getByRole('button', { name: 'Togli foto' }).click();
    await crumb(page, 'Dispensa').click();
    await expect(leaveDialog(page)).toBeVisible();
  });

  test('anche aggiungere una confezione conta come modifica', async ({ page }) => {
    await open(page);
    const form = await openSvelto(page);
    await form.getByRole('button', { name: 'Aggiungi una confezione' }).click();
    await crumb(page, 'Dispensa').click();
    await expect(leaveDialog(page)).toBeVisible();
  });

  test('chiudendo la scheda con modifiche avvisa il browser', async ({ page }) => {
    await open(page);
    const form = await openSvelto(page);
    await form.getByLabel('Marca', { exact: true }).fill('Svelto Gel');
    const asked = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const dialog = await asked;
    expect(dialog.type()).toBe('beforeunload');
    await dialog.dismiss();
  });
});

test.describe('Dispensa: lasciare la pagina mentre si salva', () => {
  /** Il salvataggio di una marca risponde dopo 800 ms. */
  const slowPatch = (page: Page) =>
    page.route('**/api/dispensa/products/*', async (route) => {
      if (route.request().method() === 'PATCH') await new Promise((r) => setTimeout(r, 800));
      await route.fallback();
    });

  test('tornare indietro mentre si salva non fa uscire dall’app', async ({ page }) => {
    const mock = await open(page);
    await slowPatch(page);
    const form = await openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await form.getByRole('button', { name: 'Salva' }).click();
    await page.goBack();
    await expect(page).toHaveURL(/\/dispensa$/);
    await expect.poll(() => mock.patches.length).toBe(1);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/dispensa$/);
  });

  test('un link dell’intestazione mentre si salva: si resta dove si è andati', async ({ page }) => {
    const mock = await open(page);
    await slowPatch(page);
    const form = await openFromList(page, 'Detergente piatti', 'Svelto Detergente piatti');
    await form.getByRole('button', { name: 'Salva' }).click();
    await page.locator('header a[href="/impostazioni"]').click();
    await expect(page).toHaveURL(/\/impostazioni$/);
    await expect.poll(() => mock.patches.length).toBe(1);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/impostazioni$/);
  });
});

test('due marche con lo stesso titolo hanno link diversi anche a parole', async ({ page }) => {
  await mockDispensaApi(page, [
    { name: 'Latte', brand: 'Granarolo', packageQty: 1, unit: 'Litro' },
    { name: 'Latte', brand: 'Granarolo', packageQty: 0.5, unit: 'Litro' },
  ]);
  await page.goto('/dispensa');
  await openGroup(page, 'Latte');
  for (const name of ['Granarolo Latte · 1 Litro', 'Granarolo Latte · 0,5 Litro']) {
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(1);
  }
});
